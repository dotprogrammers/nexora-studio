#!/usr/bin/env python3
"""Evaluate one lesson proposal for promotion, offline.

A lesson is a proposal packet. This tool computes its fingerprint, applies
content limits, and reads a separate review record. It never edits another
project, never writes to the filesystem, and never decides on its own that a
lesson is good: promotion needs a named reviewer whose decision is recorded
against the exact fingerprint that was reviewed.

Exit status
    0   promotable (reviewed, approved, unchanged content)
    1   not promotable (rejected, unreviewed, stale review, unsafe content)
    2   invalid arguments or malformed input
"""

import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

MAX_JSON = 128 * 1024
MAX_TITLE = 120
MAX_CONTENT = 4000
MIN_CONTENT = 40
MIN_REVIEWER = 2
LOOKBACK_DAYS = 365
UTC = timezone.utc

# Deliberately narrow, explainable patterns. Each finding names the category so
# a reviewer can inspect the real text instead of trusting a silent filter.
SECRET_PATTERNS = (
    ("private_key_block", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("aws_access_key", re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b")),
    ("github_token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}\b")),
    ("slack_token", re.compile(r"\bxox[abprs]-[A-Za-z0-9-]{10,}\b")),
    ("openai_style_key", re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b")),
    ("google_api_key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("jwt", re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b")),
    ("assigned_secret", re.compile(
        r"(?i)\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|client[_-]?secret)"
        r"\s*[:=]\s*\S{6,}")),
    ("authorization_header", re.compile(r"(?i)\bauthorization\s*:\s*(?:bearer|basic)\s+\S{8,}")),
    ("connection_string", re.compile(
        r"(?i)\b[a-z][a-z0-9+.-]*://[^\s/:@]+:[^\s/@]{3,}@")),
)

PROJECT = re.compile(r"\A[a-z0-9][a-z0-9._-]{1,63}\Z")
REVIEWER = re.compile(r"\A[\w.@+-][\w.@+ -]{1,63}\Z")


class Invalid(ValueError):
    pass


def load(path, what):
    target = Path(path)
    try:
        if target.is_symlink():
            raise Invalid("%s must not be a symbolic link" % what)
        if target.stat().st_size > MAX_JSON:
            raise Invalid("%s exceeds %d bytes" % (what, MAX_JSON))
        with target.open("r", encoding="utf-8") as handle:
            return json.load(handle)
    except Invalid:
        raise
    except OSError as error:
        raise Invalid("cannot read %s: %s" % (what, error))
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise Invalid("%s is not valid UTF-8 JSON: %s" % (what, error))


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


def fingerprint(title, content, source_project):
    """SHA256 over the normalised lesson. Stable across whitespace edits."""
    def norm(value):
        return " ".join(value.split())

    material = "\x1f".join((norm(title), norm(content), source_project.strip().lower()))
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def scan(content):
    findings = []
    for category, pattern in SECRET_PATTERNS:
        for match in pattern.finditer(content):
            findings.append(
                {
                    "category": category,
                    "offset": match.start(),
                    "excerpt": redact(match.group(0)),
                }
            )
    return findings


def redact(value):
    if len(value) <= 8:
        return value[:2] + "*" * max(0, len(value) - 2)
    return value[:6] + "*" * (len(value) - 6)


def parse_proposal(document):
    if not isinstance(document, dict):
        raise Invalid("proposal must be a JSON object")
    title = document.get("title")
    content = document.get("content")
    source = document.get("source_project")
    if type(title) is not str or not title.strip():
        raise Invalid("proposal.title must be a non-empty string")
    if type(content) is not str or not content.strip():
        raise Invalid("proposal.content must be a non-empty string")
    if type(source) is not str or not PROJECT.match(source.strip()):
        raise Invalid("proposal.source_project must be a lowercase project identifier")
    return {
        "title": title.strip(),
        "content": content.strip(),
        "source_project": source.strip(),
    }


def parse_review(document):
    if document is None:
        return None
    if not isinstance(document, dict):
        raise Invalid("review must be a JSON object or omitted")
    reviewer = document.get("reviewer")
    decision = document.get("decision")
    at = document.get("at")
    if type(reviewer) is not str or not REVIEWER.match(reviewer.strip()):
        raise Invalid("review.reviewer must be a named reviewer identifier")
    if decision not in ("approve", "reject"):
        raise Invalid("review.decision must be approve or reject")
    fingerprint_value = document.get("fingerprint")
    if fingerprint_value is not None:
        if type(fingerprint_value) is not str or not re.fullmatch(r"[a-f0-9]{64}", fingerprint_value):
            raise Invalid("review.fingerprint must be a SHA256 hex digest when present")
    return {
        "reviewer": reviewer.strip(),
        "decision": decision,
        "at": utc(at, "review.at"),
        "fingerprint": fingerprint_value,
        "note": document.get("note") if isinstance(document.get("note"), str) else "",
    }


def evaluate(proposal, review, now=None):
    reasons = []
    blockers = []

    lesson_fingerprint = fingerprint(
        proposal["title"], proposal["content"], proposal["source_project"]
    )

    if len(proposal["title"]) > MAX_TITLE:
        blockers.append("title_exceeds_%d_characters" % MAX_TITLE)
    if len(proposal["content"]) > MAX_CONTENT:
        blockers.append("content_exceeds_%d_characters" % MAX_CONTENT)
    if len(proposal["content"]) < MIN_CONTENT:
        blockers.append("content_below_%d_characters" % MIN_CONTENT)

    findings = scan(proposal["title"] + "\n" + proposal["content"])
    if findings:
        blockers.append("credential_like_content")
        reasons.append(
            "%d credential-like match(es) found; the packet must be redacted before review"
            % len(findings)
        )

    review_required = True
    stale = False
    if review is None:
        blockers.append("review_missing")
        reasons.append("no independent review record accompanies this lesson")
    else:
        if review["fingerprint"] is None:
            stale = True
            blockers.append("review_fingerprint_missing")
            reasons.append(
                "the review does not name the fingerprint it examined, so it cannot be tied to this text"
            )
        elif review["fingerprint"] != lesson_fingerprint:
            stale = True
            blockers.append("review_stale")
            reasons.append(
                "the reviewed fingerprint differs from the current lesson text; re-review is required"
            )
        if review["reviewer"].strip().lower() == proposal["source_project"].strip().lower():
            blockers.append("review_not_independent")
            reasons.append(
                "the reviewer matches the source project, so the review is not independent"
            )
        if review["decision"] == "reject":
            blockers.append("review_rejected")
            reasons.append("the recorded review decision was reject")
        reference = now or datetime.now(tz=UTC)
        if (reference - review["at"]).days > LOOKBACK_DAYS:
            blockers.append("review_expired")
            reasons.append(
                "the review is older than %d days and no longer reflects current guidance"
                % LOOKBACK_DAYS
            )
        if review["at"] > reference:
            blockers.append("review_from_future")
            reasons.append("the review timestamp is in the future")

    promotable = not blockers
    if promotable:
        reasons.append(
            "independently reviewed, non-stale, within size limits and free of credential-like content"
        )

    packet = {
        "kind": "lesson_proposal_packet",
        "applied": False,
        "applies_to": [],
        "requires_project_owner_action": True,
        "note": (
            "This packet is a proposal only. It changes no project. Another project "
            "must opt in and review it on its own terms."
        ),
        "lesson": {
            "title": proposal["title"],
            "source_project": proposal["source_project"],
            "fingerprint": lesson_fingerprint,
            "bytes": len(proposal["content"].encode("utf-8")),
        },
    }
    if promotable:
        packet["content"] = proposal["content"]
        packet["applies_to"] = []  # never auto-populated
    else:
        packet["withheld_content"] = True

    return {
        "tool": "release_ops.lesson",
        "version": 1,
        "mode": "offline_review",
        "connected": False,
        "promotable": promotable,
        "reasons": reasons or ["meets the offline promotion gates"],
        "blockers": sorted(set(blockers)),
        "fingerprint": lesson_fingerprint,
        "review": None
        if review is None
        else {
            "reviewer": review["reviewer"],
            "decision": review["decision"],
            "at": review["at"].isoformat().replace("+00:00", "Z"),
            "matches_fingerprint": review["fingerprint"] == lesson_fingerprint,
            "stale": stale,
        },
        "findings": findings,
        "limits": {
            "max_title": MAX_TITLE,
            "max_content": MAX_CONTENT,
            "min_content": MIN_CONTENT,
            "review_lookback_days": LOOKBACK_DAYS,
        },
        "review_required": review_required,
        "packet": packet,
    }


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Evaluate a lesson proposal for promotion (offline, read-only, never applies)."
    )
    parser.add_argument("--proposal", required=True, help="path to the proposal JSON")
    parser.add_argument("--review", help="path to the review JSON (omit when unreviewed)")
    parser.add_argument("--pretty", action="store_true", help="indent the JSON output")
    try:
        args = parser.parse_args(argv)
    except SystemExit as exit_signal:
        return 2 if exit_signal.code else 0

    try:
        proposal = parse_proposal(load(args.proposal, "proposal"))
        review = parse_review(load(args.review, "review") if args.review else None)
    except Invalid as error:
        sys.stderr.write("invalid input: %s\n" % error)
        return 2

    result = evaluate(proposal, review)
    json.dump(result, sys.stdout, indent=2 if args.pretty else None, sort_keys=args.pretty,
              ensure_ascii=True)
    sys.stdout.write("\n")
    return 0 if result["promotable"] else 1


if __name__ == "__main__":
    sys.exit(main())
