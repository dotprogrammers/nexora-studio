#!/usr/bin/env python3
"""Review local release evidence. Never sign, connect to a store, or publish."""
import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import stat
import struct
import sys
from datetime import datetime, timedelta, timezone
import zipfile
import zlib


DESTINATIONS = {
    "google_play": {"internal", "closed", "open", "production"},
    "apple": {"testflight", "app_store"},
}
ACTIONS = {
    "upload": {"internal", "closed", "open", "production", "testflight", "app_store"},
    "internal_testing": {"internal", "testflight"},
    "submission": {"production", "app_store"},
    "production": {"production", "app_store"},
}
PREVIOUS = {"internal_testing": "uploaded", "submission": "uploaded", "production": "review_approved"}
SCOPE = {"store", "destination", "action", "product_id", "version", "build", "binary_sha256"}
DIGEST = r"[a-f0-9]{64}"
LABEL = r"[A-Za-z0-9][A-Za-z0-9_.-]{1,63}"
MAX_JSON = 256 * 1024
MAX_BINARY = 2 * 1024 ** 3
MAX_SCREEN = 12 * 1024 ** 2
UTC = timezone.utc


class Invalid(ValueError):
    pass


def unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise Invalid()
        result[key] = value
    return result


def reject_number(_):
    raise Invalid()


def matches(value, pattern):
    return type(value) is str and re.fullmatch(pattern, value, re.ASCII) is not None


def timestamp(value):
    if not matches(value, r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z"):
        raise Invalid()
    return datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=UTC)


def iso(value):
    return value.strftime("%Y-%m-%dT%H:%M:%SZ")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def canonical_digest(value):
    return sha(json.dumps(value, sort_keys=True, separators=(",", ":"),
                          ensure_ascii=True, allow_nan=False).encode("ascii"))


@contextmanager
def local_file(root, name, limit):
    # Names are constants or generated from a bounded integer. No arbitrary paths
    # from a document can be passed to the OS.
    path = root / name
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or not 0 < info.st_size <= limit:
        raise Invalid()
    fd = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) |
                 getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0))
    with os.fdopen(fd, "rb") as stream:
        opened = os.fstat(fd)
        if not os.path.samestat(info, opened) or opened.st_size != info.st_size:
            raise Invalid()
        yield stream
        final = os.fstat(fd)
        if (final.st_size, final.st_mtime_ns) != (info.st_size, info.st_mtime_ns):
            raise Invalid()


def document(root, name):
    with local_file(root, name, MAX_JSON) as stream:
        data = stream.read(MAX_JSON + 1)
    if len(data) > MAX_JSON:
        raise Invalid()
    value = json.loads(data.decode("utf-8"), object_pairs_hook=unique,
                       parse_constant=reject_number, parse_float=reject_number)
    if type(value) is not dict:
        raise Invalid()
    return value


def png_size(data):
    """Check bounded, non-interlaced RGB/RGBA PNG structure and scanline data."""
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise Invalid()
    pos, width, height, stride = 8, 0, 0, 0
    pixels = bytearray()
    while pos + 12 <= len(data):
        length, code = struct.unpack_from(">I4s", data, pos)
        end = pos + 12 + length
        if end > len(data) or (pos == 8 and code != b"IHDR"):
            raise Invalid()
        chunk = data[pos + 8:end - 4]
        if zlib.crc32(code + chunk) != struct.unpack_from(">I", data, end - 4)[0]:
            raise Invalid()
        if code == b"IHDR":
            if pos != 8 or length != 13:
                raise Invalid()
            width, height, depth, mode, compression, filtering, interlace = struct.unpack(">IIBBBBB", chunk)
            if not (1 <= width <= 8192 and 1 <= height <= 8192 and width * height <= 16000000
                    and depth == 8 and mode in (2, 6) and not (compression or filtering or interlace)):
                raise Invalid()
            stride = 1 + width * (3 if mode == 2 else 4)
        elif code == b"IDAT":
            pixels.extend(chunk)
        elif code == b"IEND":
            if length or end != len(data) or not pixels:
                raise Invalid()
            decoder = zlib.decompressobj()
            raw = decoder.decompress(pixels, stride * height + 1)
            if (len(raw) != stride * height or not decoder.eof or decoder.unused_data
                    or any(raw[row * stride] > 4 for row in range(height))):
                raise Invalid()
            return width, height
        elif not code[0] & 32:
            raise Invalid()
        pos = end
    raise Invalid()


def archive_matches(stream, scope):
    """Minimal archive sanity, never extraction, execution, or signature verification."""
    with zipfile.ZipFile(stream) as archive:
        names = archive.namelist()
        if not 1 <= len(names) <= 50000 or len(set(names)) != len(names):
            return False
        if any(name.startswith("/") or ".." in name.split("/") or "\\" in name for name in names):
            return False
        if scope["store"] == "google_play":
            return all(name in names and archive.getinfo(name).file_size > 0
                       for name in ("BundleConfig.pb", "base/manifest/AndroidManifest.xml"))
        plists = [name for name in names if re.fullmatch(r"Payload/[^/]+\.app/Info\.plist", name)]
        if len(plists) != 1:
            return False
        entry = archive.getinfo(plists[0])
        if not 0 < entry.file_size <= MAX_JSON or entry.compress_type not in (0, 8):
            return False
        with archive.open(entry) as part:
            raw = part.read(MAX_JSON + 1)
        if len(raw) != entry.file_size:
            return False
        info = plistlib.loads(raw)
        return (type(info) is dict and info.get("CFBundleIdentifier") == scope["product_id"]
                and info.get("CFBundleShortVersionString") == scope["version"]
                and info.get("CFBundleVersion") == scope["build"])


class Review:
    def __init__(self, root, store, destination, action, now):
        self.root = root
        self.expected = {"store": store, "destination": destination, "action": action}
        self.now = now
        self.issues = []
        self.inventory = []
        self.latest_evidence = None
        self.scope = {}
        self.synthetic = None
        self.snapshot = None

    def issue(self, field, reason):
        self.issues.append({"field": field, "reason": reason})

    def fields(self, obj, path, keys):
        if type(obj) is not dict:
            self.issue(path, "missing" if obj is None else "invalid")
            return {}
        for key in sorted(keys - obj.keys()):
            self.issue(path + "." + key, "missing")
        if obj.keys() - keys:
            self.issue(path, "unexpected_fields")
        return obj

    def time(self, value, field, evidence=True):
        try:
            moment = timestamp(value)
        except ValueError:
            self.issue(field, "missing" if value is None else "invalid")
            return None
        if moment > self.now:
            self.issue(field, "future")
        elif evidence and self.now - moment > timedelta(days=30):
            self.issue(field, "stale")
        if evidence and (self.latest_evidence is None or moment > self.latest_evidence):
            self.latest_evidence = moment
        return moment

    def release(self, data):
        scope = self.fields(data.get("release"), "release", SCOPE)
        for field, expected in self.expected.items():
            if scope.get(field) != expected:
                self.issue("release." + field, "mismatched_selection")
        android = self.expected["store"] == "google_play"
        identifier = (r"[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+"
                      if android else r"[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*(?:\.[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)+")
        patterns = {"product_id": identifier, "version": r"[0-9]{1,8}(?:\.[0-9]{1,8}){1,2}",
                    "build": r"[1-9][0-9]{0,9}" if android else r"[1-9][0-9]{0,7}(?:\.[0-9]{1,4}){0,2}",
                    "binary_sha256": DIGEST}
        for field, pattern in patterns.items():
            value = scope.get(field)
            if (not matches(value, pattern) or len(value) > 255
                    or (android and field == "build" and int(value) > 2100000000)):
                self.issue("release." + field, "invalid")
            else:
                self.scope[field] = value
        self.scope.update(self.expected)
        if len(self.scope) != len(SCOPE):
            return
        name = "fixture.bin" if self.synthetic else ("release.aab" if android else "release.ipa")
        try:
            digest = hashlib.sha256()
            with local_file(self.root, name, MAX_BINARY) as stream:
                for block in iter(lambda: stream.read(1024 ** 2), b""):
                    digest.update(block)
                size = stream.tell()
                stream.seek(0)
                if digest.hexdigest() != self.scope["binary_sha256"]:
                    self.issue("binary.sha256", "mismatched_digest")
                if self.synthetic:
                    if stream.read(128) != b"STUDIO SYNTHETIC FIXTURE - NOT AN APP\n":
                        self.issue("binary", "invalid_fixture")
                elif not archive_matches(stream, self.scope):
                    self.issue("binary", "archive_or_identity_mismatch")
            self.inventory.append({"file": name, "sha256": digest.hexdigest(), "bytes": size})
        except FileNotFoundError:
            self.issue("binary", "missing")
        except (OSError, ValueError, RuntimeError, zipfile.BadZipFile, EOFError,
                plistlib.InvalidFileException, zlib.error, struct.error, OverflowError):
            self.issue("binary", "invalid_or_unsafe")

    def evidence(self, data):
        receipts = data.get("tests")
        if type(receipts) is not list or not 1 <= len(receipts) <= 20:
            self.issue("tests", "missing" if receipts is None or receipts == [] else "invalid")
        else:
            ids = set()
            for i, value in enumerate(receipts):
                path = "tests[%s]" % i
                item = self.fields(value, path, {"receipt_id", "suite", "result", "binary_sha256", "tested_at"})
                for key in ("receipt_id", "suite"):
                    if not matches(item.get(key), LABEL):
                        self.issue(path + "." + key, "invalid")
                if matches(item.get("receipt_id"), LABEL):
                    if item["receipt_id"] in ids:
                        self.issue(path + ".receipt_id", "duplicate")
                    ids.add(item["receipt_id"])
                if item.get("result") != "passed":
                    self.issue(path + ".result", "not_passed")
                if item.get("binary_sha256") != self.scope.get("binary_sha256"):
                    self.issue(path + ".binary_sha256", "mismatched_digest")
                self.time(item.get("tested_at"), path + ".tested_at")
        meta = self.fields(data.get("metadata"), "metadata",
                           {"title", "description", "release_notes", "locale", "approved", "approved_at", "review_id"})
        for field in ("title", "description", "release_notes"):
            value = meta.get(field)
            if type(value) is not str or not value.strip() or len(value) > 5000:
                self.issue("metadata." + field, "empty_or_invalid")
        if not matches(meta.get("locale"), r"[a-z]{2,3}(?:-[A-Z]{2})?"):
            self.issue("metadata.locale", "invalid")
        self.approval(meta, "metadata")
        privacy = self.fields(data.get("privacy"), "privacy",
                              {"form", "collects_data", "shares_data", "approved", "approved_at", "review_id"})
        form = "data_safety" if self.expected["store"] == "google_play" else "app_privacy"
        if privacy.get("form") != form:
            self.issue("privacy.form", "mismatched_store")
        for key in ("collects_data", "shares_data"):
            if type(privacy.get(key)) is not bool:
                self.issue("privacy." + key, "undeclared")
        self.approval(privacy, "privacy")
        self.screens(data.get("screenshots"))
        if self.expected["action"] in PREVIOUS:
            prior = self.fields(data.get("prior"), "prior",
                                {"event", "receipt_id", "recorded_at", "binary_sha256", "destination"})
            if prior.get("event") != PREVIOUS[self.expected["action"]]:
                self.issue("prior.event", "wrong_stage")
            if prior.get("destination") != self.expected["destination"]:
                self.issue("prior.destination", "mismatched_selection")
            if prior.get("binary_sha256") != self.scope.get("binary_sha256"):
                self.issue("prior.binary_sha256", "mismatched_digest")
            if not matches(prior.get("receipt_id"), LABEL):
                self.issue("prior.receipt_id", "invalid")
            self.time(prior.get("recorded_at"), "prior.recorded_at")

    def approval(self, obj, path):
        if obj.get("approved") is not True:
            self.issue(path + ".approved", "unapproved")
        if not matches(obj.get("review_id"), LABEL):
            self.issue(path + ".review_id", "invalid")
        self.time(obj.get("approved_at"), path + ".approved_at")

    def screens(self, items):
        if type(items) is not list or not 1 <= len(items) <= 12:
            self.issue("screenshots", "missing" if items is None or items == [] else "invalid")
            return
        seen = set()
        for i, value in enumerate(items):
            path = "screenshots[%d]" % i
            item = self.fields(value, path, {"sha256", "approved", "approved_at", "review_id"})
            self.approval(item, path)
            name = "screenshot-%02d.png" % (i + 1)
            try:
                with local_file(self.root, name, MAX_SCREEN) as stream:
                    data = stream.read(MAX_SCREEN + 1)
                if len(data) > MAX_SCREEN:
                    raise Invalid()
                digest = sha(data)
                if digest != item.get("sha256"):
                    self.issue(path + ".sha256", "mismatched_digest")
                if digest in seen:
                    self.issue(path, "duplicate")
                seen.add(digest)
                width, height = png_size(data)
                self.inventory.append({"file": name, "sha256": digest, "width": width, "height": height})
            except FileNotFoundError:
                self.issue(path, "missing_file")
            except (OSError, ValueError, zlib.error, struct.error):
                self.issue(path, "invalid_or_unsafe")

    def authorization(self):
        try:
            auth = document(self.root, "authorization.json")
        except FileNotFoundError:
            self.issue("authorization", "missing")
            return
        except (OSError, ValueError, RecursionError):
            self.issue("authorization", "invalid_or_unsafe")
            return
        self.fields(auth, "authorization", {"release", "evidence_sha256", "approved", "actor_type",
                                            "decision_id", "approved_at", "expires_at", "synthetic"})
        scope = self.fields(auth.get("release"), "authorization.release", SCOPE)
        for key in sorted(SCOPE):
            if scope.get(key) != self.scope.get(key):
                self.issue("authorization.release." + key, "mismatched_release")
        if auth.get("evidence_sha256") != self.snapshot:
            self.issue("authorization.evidence_sha256", "stale_or_mismatched")
        if auth.get("approved") is not True or auth.get("actor_type") != "human":
            self.issue("authorization", "human_permission_required")
        if auth.get("synthetic") is not self.synthetic:
            self.issue("authorization.synthetic", "mismatched_mode")
        if not matches(auth.get("decision_id"), LABEL):
            self.issue("authorization.decision_id", "invalid")
        approved = self.time(auth.get("approved_at"), "authorization.approved_at", False)
        if approved and self.latest_evidence and approved < self.latest_evidence:
            self.issue("authorization.approved_at", "predates_evidence")
        try:
            expires = timestamp(auth.get("expires_at"))
            if expires <= self.now:
                self.issue("authorization.expires_at", "expired")
            if approved and not approved < expires <= approved + timedelta(hours=24):
                self.issue("authorization.expires_at", "invalid_window")
        except (ValueError, OverflowError):
            self.issue("authorization.expires_at", "invalid")

    def run(self, as_of=None):
        store, destination, action = (self.expected[k] for k in ("store", "destination", "action"))
        if destination not in DESTINATIONS[store] or destination not in ACTIONS[action]:
            self.issue("selection", "unsupported_store_destination_or_action")
        if self.root.is_symlink() or not self.root.is_dir():
            self.issue("bundle", "missing_or_unsafe")
            return self.result()
        try:
            data = document(self.root, "release.json")
            self.snapshot = canonical_digest(data)
        except FileNotFoundError:
            self.issue("release.json", "missing")
            return self.result()
        except (ValueError, OSError, RecursionError):
            self.issue("release.json", "invalid_or_unsafe")
            return self.result()
        self.synthetic = data.get("synthetic")
        if type(self.synthetic) is not bool:
            self.synthetic = None
            self.issue("synthetic", "explicit_boolean_required")
            return self.result()
        if as_of is not None:
            if not self.synthetic:
                self.issue("clock", "override_forbidden_for_real_evidence")
                return self.result()
            self.now = timestamp(as_of)
        keys = {"schema", "synthetic", "release", "tests", "metadata", "screenshots", "privacy"}
        self.fields(data, "bundle", keys | ({"prior"} if action in PREVIOUS else set()))
        if type(data.get("schema")) is not int or data.get("schema") != 1:
            self.issue("schema", "unsupported")
        self.release(data)
        self.evidence(data)
        self.authorization()
        return self.result()

    def result(self):
        passed = not self.issues
        state = ("synthetic_pass" if self.synthetic else "local_review_pass") if passed else "blocked"
        return {
            "schema": 1, "status": state, "offline_only": True, "synthetic": self.synthetic,
            "checked_at": iso(self.now), "selection": self.expected,
            "evidence_sha256": self.snapshot, "issues": self.issues,
            "upload_manifest": {
                "purpose": "review_only", "executable": False,
                "release": self.scope if passed else None,
                "artifacts": self.inventory if passed else [],
                "evidence_file": "release.json" if passed else None,
                "authorization_file": "authorization.json" if passed else None,
            },
            "external_checks": {"signing": "unverified", "store_status": "unverified",
                                "human_identity": "unverified", "test_execution": "unverified"},
            "performed": {key: False for key in ACTIONS},
        }


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("--store", required=True, choices=sorted(DESTINATIONS))
    parser.add_argument("--destination", required=True, choices=sorted(ACTIONS["upload"]))
    parser.add_argument("--action", required=True, choices=sorted(ACTIONS))
    parser.add_argument("--as-of", help="UTC fixture clock, permitted only for synthetic bundles")
    args = parser.parse_args(argv)
    review = Review(args.bundle, args.store, args.destination, args.action, datetime.now(UTC).replace(microsecond=0))
    try:
        result = review.run(args.as_of)
    except Exception:
        # A malformed archive, date or document must never produce a partial pass
        # or expose a local path, input contents or parser detail.
        review.issue("bundle", "unreadable_or_invalid")
        result = review.result()
        print(json.dumps(result, indent=2))
        return 2
    print(json.dumps(result, indent=2))
    return 1 if result["issues"] else 0


if __name__ == "__main__":
    sys.exit(main())
