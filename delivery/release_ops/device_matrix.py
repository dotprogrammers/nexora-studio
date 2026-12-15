#!/usr/bin/env python3
"""Decide whether each declared release target has usable runtime evidence.

Reads one JSON document with artifacts, target requirements and receipts, then
reports per target whether it is ready or blocked and exactly which evidence
slot is missing. A receipt only counts when it carries a digest that matches an
artifact actually listed for that target, so a written claim ("we tested it")
without a digest stays blocked.

It runs nothing: no install, no device, no notarization request, no store call.

Exit status
    0   every target is ready
    1   at least one target is blocked
    2   invalid arguments or malformed input
"""

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

MAX_JSON = 2 * 1024 * 1024
DIGEST = re.compile(r"\A[a-f0-9]{64}\Z")
IDENTIFIER = re.compile(r"\A[a-z0-9][a-z0-9._-]{1,63}\Z")
UTC = timezone.utc

# Platforms this tool understands, with the evidence slots that distribution
# requires. `notarization` exists only where the vendor requires it.
PLATFORMS = {
    "android": {
        "default_slots": ("runtime", "signing"),
        "kinds": ("apk", "aab"),
        "signing_label": "Android signing key (upload or app signing)",
    },
    "ios": {
        "default_slots": ("runtime", "signing"),
        "kinds": ("ipa", "xcarchive"),
        "signing_label": "Apple distribution signing identity and provisioning profile",
    },
    "macos": {
        "default_slots": ("runtime", "signing", "notarization"),
        "kinds": ("dmg", "pkg", "app", "zip"),
        "signing_label": "Developer ID signing identity",
    },
    "windows": {
        "default_slots": ("runtime", "signing"),
        "kinds": ("exe", "msi", "msix"),
        "signing_label": "Authenticode signing certificate",
    },
    "linux": {
        "default_slots": ("runtime", "signing"),
        "kinds": ("appimage", "deb", "rpm", "tar"),
        "signing_label": "package signing key or published checksum",
    },
}

SLOT_TITLES = {
    "runtime": "installed and exercised on real hardware",
    "signing": "platform-verified artifact signature",
    "notarization": "vendor notarization acceptance",
}

# Receipt kinds that can satisfy a slot. An assertion record is never enough.
RECEIPT_KINDS = {
    "runtime": ("runtime_session",),
    "signing": ("signature_report",),
    "notarization": ("notarization_outcome",),
}


class Invalid(ValueError):
    pass


def load(path):
    target = Path(path)
    try:
        if target.is_symlink():
            raise Invalid("input must not be a symbolic link")
        if target.stat().st_size > MAX_JSON:
            raise Invalid("input exceeds %d bytes" % MAX_JSON)
        with target.open("r", encoding="utf-8") as handle:
            return json.load(handle)
    except Invalid:
        raise
    except OSError as error:
        raise Invalid("cannot read input: %s" % error)
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise Invalid("input is not valid UTF-8 JSON: %s" % error)


def utc(value, where):
    if type(value) is not str or not value.strip():
        raise Invalid("%s must be a non-empty ISO 8601 timestamp" % where)
    text = value.strip()
    if text.endswith(("Z", "z")):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        raise Invalid("%s is not an ISO 8601 timestamp" % where)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


def text(value, where, limit=120):
    if type(value) is not str or not value.strip():
        raise Invalid("%s must be a non-empty string" % where)
    if len(value) > limit:
        raise Invalid("%s exceeds %d characters" % (where, limit))
    return value.strip()


def digest(value, where):
    if type(value) is not str or not DIGEST.match(value.strip().lower()):
        raise Invalid("%s must be a lowercase SHA256 digest" % where)
    return value.strip().lower()


def parse(document):
    if not isinstance(document, dict):
        raise Invalid("input must be a JSON object")
    artifacts = []
    raw_artifacts = document.get("artifacts")
    if not isinstance(raw_artifacts, list) or not raw_artifacts:
        raise Invalid("artifacts must be a non-empty list")
    seen = set()
    for index, item in enumerate(raw_artifacts):
        where = "artifacts[%d]" % index
        if not isinstance(item, dict):
            raise Invalid("%s must be an object" % where)
        platform = text(item.get("platform"), where + ".platform", 16)
        if platform not in PLATFORMS:
            raise Invalid("%s.platform must be one of %s" % (where, ", ".join(sorted(PLATFORMS))))
        kind = text(item.get("kind"), where + ".kind", 16)
        if kind not in PLATFORMS[platform]["kinds"]:
            raise Invalid(
                "%s.kind %r is not a %s artifact kind (%s)"
                % (where, kind, platform, ", ".join(PLATFORMS[platform]["kinds"]))
            )
        record = {
            "platform": platform,
            "os": text(item.get("os"), where + ".os", 40),
            "arch": text(item.get("arch"), where + ".arch", 24),
            "kind": kind,
            "sha256": digest(item.get("sha256"), where + ".sha256"),
        }
        key = (record["platform"], record["os"], record["arch"], record["sha256"])
        if key in seen:
            raise Invalid("%s duplicates an earlier artifact digest" % where)
        seen.add(key)
        artifacts.append(record)

    requirements = []
    raw_requirements = document.get("requirements")
    if not isinstance(raw_requirements, list) or not raw_requirements:
        raise Invalid("requirements must be a non-empty list")
    names = set()
    for index, item in enumerate(raw_requirements):
        where = "requirements[%d]" % index
        if not isinstance(item, dict):
            raise Invalid("%s must be an object" % where)
        name = text(item.get("target"), where + ".target", 64)
        if not IDENTIFIER.match(name):
            raise Invalid("%s.target must be a kebab-case identifier" % where)
        if name in names:
            raise Invalid("%s.target %r is declared twice" % (where, name))
        names.add(name)
        platform = text(item.get("platform"), where + ".platform", 16)
        if platform not in PLATFORMS:
            raise Invalid("%s.platform must be one of %s" % (where, ", ".join(sorted(PLATFORMS))))
        slots = item.get("slots", list(PLATFORMS[platform]["default_slots"]))
        if not isinstance(slots, list) or not slots:
            raise Invalid("%s.slots must be a non-empty list" % where)
        for slot in slots:
            if slot not in SLOT_TITLES:
                raise Invalid("%s.slots contains unknown slot %r" % (where, slot))
            if slot == "notarization" and platform != "macos":
                raise Invalid("%s requests notarization for %s" % (where, platform))
        if len(set(slots)) != len(slots):
            raise Invalid("%s.slots repeats a slot" % where)
        requirements.append(
            {
                "target": name,
                "platform": platform,
                "os": text(item.get("os"), where + ".os", 40),
                "arch": text(item.get("arch"), where + ".arch", 24),
                "slots": list(slots),
            }
        )

    receipts = []
    raw_receipts = document.get("receipts", [])
    if not isinstance(raw_receipts, list):
        raise Invalid("receipts must be a list when present")
    for index, item in enumerate(raw_receipts):
        where = "receipts[%d]" % index
        if not isinstance(item, dict):
            raise Invalid("%s must be an object" % where)
        slot = item.get("slot")
        if slot not in SLOT_TITLES:
            raise Invalid("%s.slot must be runtime, signing or notarization" % where)
        kind = text(item.get("kind"), where + ".kind", 32)
        evidence = item.get("evidence_sha256")
        receipts.append(
            {
                "index": index,
                "slot": slot,
                "kind": kind,
                "target": text(item.get("target"), where + ".target", 64),
                "artifact_sha256": digest(item.get("artifact_sha256"), where + ".artifact_sha256")
                if item.get("artifact_sha256") is not None
                else None,
                "evidence_sha256": digest(evidence, where + ".evidence_sha256")
                if evidence is not None
                else None,
                "at": utc(item["at"], where + ".at") if item.get("at") is not None else None,
                "issuer": item.get("issuer") if isinstance(item.get("issuer"), str) else "",
            }
        )
    return artifacts, requirements, receipts


def evaluate(artifacts, requirements, receipts):
    results = []
    for requirement in requirements:
        platform = requirement["platform"]
        matching = [
            artifact
            for artifact in artifacts
            if artifact["platform"] == platform
            and artifact["os"] == requirement["os"]
            and artifact["arch"] == requirement["arch"]
        ]
        digests = {artifact["sha256"] for artifact in matching}
        satisfied = []
        missing = []

        for slot in requirement["slots"]:
            usable = []
            for receipt in receipts:
                if receipt["slot"] != slot:
                    continue
                if receipt["target"] != requirement["target"]:
                    continue
                if receipt["kind"] not in RECEIPT_KINDS[slot]:
                    continue
                if receipt["evidence_sha256"] is None:
                    continue
                if receipt["artifact_sha256"] not in digests:
                    continue
                usable.append(receipt)

            if usable:
                chosen = usable[0]
                satisfied.append(
                    {
                        "slot": slot,
                        "receipt_index": chosen["index"],
                        "issuer": chosen["issuer"] or "unspecified",
                        "artifact_sha256": chosen["artifact_sha256"],
                        "evidence_sha256": chosen["evidence_sha256"],
                    }
                )
                continue

            reasons = []
            if not matching:
                reasons.append("no artifact is listed for %s %s %s" % (platform, requirement["os"], requirement["arch"]))
            else:
                candidates = [r for r in receipts if r["slot"] == slot and r["target"] == requirement["target"]]
                if not candidates:
                    reasons.append("no %s receipt names this target" % slot)
                elif not any(r["kind"] in RECEIPT_KINDS[slot] for r in candidates):
                    reasons.append(
                        "%s needs a %s record, not %s"
                        % (slot, RECEIPT_KINDS[slot][0], ", ".join(sorted({r['kind'] for r in candidates})))
                    )
                elif not any(r["evidence_sha256"] for r in candidates):
                    reasons.append(
                        "%s claim has no evidence digest; a written claim cannot be checked" % slot
                    )
                elif not any(r["artifact_sha256"] in digests for r in candidates):
                    reasons.append(
                        "%s receipt references a digest that is not an artifact of this target"
                        % slot
                    )
                else:
                    reasons.append("%s evidence is insufficient" % slot)
            missing.append(
                {
                    "slot": slot,
                    "title": SLOT_TITLES[slot],
                    "reason": "; ".join(reasons),
                    "self_certifiable": False,
                    "required_record": RECEIPT_KINDS[slot][0],
                }
            )

        artifact_digests = sorted({artifact["sha256"] for artifact in matching})
        verdict = {
            "target": requirement["target"],
            "platform": platform,
            "os": requirement["os"],
            "arch": requirement["arch"],
            "status": "blocked" if missing else "ready",
            "slots": list(requirement["slots"]),
            "satisfied": satisfied,
            "missing": missing,
            "artifacts": [
                {
                    "kind": artifact["kind"],
                    "sha256": artifact["sha256"],
                    "bytes_known": False,
                }
                for artifact in matching
            ],
            "artifact_digests": artifact_digests,
            "signing_requirement": PLATFORMS[platform]["signing_label"]
            if "signing" in requirement["slots"]
            else None,
        }
        results.append(verdict)

    results.sort(key=lambda item: item["target"])
    ready = [item["target"] for item in results if item["status"] == "ready"]
    blocked = [item["target"] for item in results if item["status"] == "blocked"]
    return {
        "tool": "release_ops.device_matrix",
        "version": 1,
        "mode": "offline_review",
        "connected": False,
        "targets": results,
        "summary": {
            "targets": len(results),
            "ready": len(ready),
            "blocked": len(blocked),
            "ready_targets": ready,
            "blocked_targets": blocked,
            "missing_slots": sum(len(item["missing"]) for item in results),
            "receipts_supplied": len(receipts),
            "note": (
                "A claim without a matching digest and a typed receipt record stays blocked. "
                "No target is ready on declaration alone."
            ),
        },
    }


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Check per-target runtime, signing and notarization evidence (offline)."
    )
    parser.add_argument("input", nargs="?", default="-", help="path to the JSON document, or - for stdin")
    parser.add_argument("--pretty", action="store_true", help="indent the JSON output")
    try:
        args = parser.parse_args(argv)
    except SystemExit as exit_signal:
        return 2 if exit_signal.code else 0

    if args.input == "-":
        raw = sys.stdin.read(MAX_JSON + 1)
        if len(raw) > MAX_JSON:
            sys.stderr.write("invalid input: input exceeds %d bytes\n" % MAX_JSON)
            return 2
        try:
            document = json.loads(raw)
        except (json.JSONDecodeError, UnicodeDecodeError) as error:
            sys.stderr.write("invalid input: not valid UTF-8 JSON: %s\n" % error)
            return 2
        try:
            artifacts, requirements, receipts = parse(document)
        except Invalid as error:
            sys.stderr.write("invalid input: %s\n" % error)
            return 2
    else:
        try:
            artifacts, requirements, receipts = parse(load(args.input))
        except Invalid as error:
            sys.stderr.write("invalid input: %s\n" % error)
            return 2

    report = evaluate(artifacts, requirements, receipts)
    json.dump(report, sys.stdout, indent=2 if args.pretty else None, sort_keys=args.pretty,
              ensure_ascii=True)
    sys.stdout.write("\n")
    return 0 if not report["summary"]["blocked"] else 1


if __name__ == "__main__":
    sys.exit(main())
