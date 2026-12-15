#!/usr/bin/env python3
"""Reconcile recorded model runs against provider billing receipts, offline.

Reads two local JSON files and prints one review document to standard output.
It never calls a provider, a gateway or a network endpoint, never reads an
environment variable, never signs in, and never writes to the files it is
given. A pass means the two supplied documents agree; it does not prove that a
provider charged an account.

Exit status
    0   every succeeded run reconciled exactly and no double-counting was found
    1   at least one succeeded run mismatched, or a double-count/orphan receipt
    2   invalid arguments or unreadable/malformed input
"""

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

MAX_JSON = 4 * 1024 * 1024
# Absolute tolerance in USD. A thousandth of a cent absorbs float formatting
# in exports while still catching a real pricing error.
COST_EPSILON = 0.000001
COUNT_KEYS = ("tokens_in", "tokens_out", "cost_usd")
STATUSES = ("succeeded", "failed")
UTC = timezone.utc


class Invalid(ValueError):
    """Input violates the documented contract."""


def utc(value, where):
    if type(value) is not str or not value.strip():
        raise Invalid("%s must be a non-empty ISO 8601 string" % where)
    text = value.strip()
    if text.endswith(("Z", "z")):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        raise Invalid("%s is not an ISO 8601 timestamp: %r" % (where, value))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


def count(value, where):
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise Invalid("%s must be a non-negative integer" % where)
    return value


def money(value, where):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise Invalid("%s must be a number" % where)
    if value < 0:
        raise Invalid("%s must not be negative" % where)
    return float(value)


def text(value, where, limit=200):
    if type(value) is not str or not value.strip():
        raise Invalid("%s must be a non-empty string" % where)
    if len(value) > limit:
        raise Invalid("%s exceeds %d characters" % (where, limit))
    return value


def optional_text(value, where, limit=200):
    if value is None:
        return ""
    if type(value) is not str:
        raise Invalid("%s must be a string" % where)
    if len(value) > limit:
        raise Invalid("%s exceeds %d characters" % (where, limit))
    return value


def load(path, what):
    target = Path(path)
    try:
        if target.is_symlink():
            raise Invalid("%s must not be a symbolic link" % what)
        size = target.stat().st_size
        if size > MAX_JSON:
            raise Invalid("%s exceeds %d bytes" % (what, MAX_JSON))
        with target.open("r", encoding="utf-8") as handle:
            return json.load(handle)
    except Invalid:
        raise
    except OSError as error:
        raise Invalid("cannot read %s: %s" % (what, error))
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise Invalid("%s is not valid UTF-8 JSON: %s" % (what, error))


def unique_pairs(pairs):
    seen = {}
    for key, value in pairs:
        if key in seen:
            raise Invalid("duplicate JSON key %r" % key)
        seen[key] = value
    return seen


def parse_evidence(document):
    if not isinstance(document, dict):
        raise Invalid("evidence must be a JSON object")
    runs = document.get("runs")
    if not isinstance(runs, list):
        raise Invalid("evidence.runs must be a list")
    if len(runs) > 10000:
        raise Invalid("evidence.runs exceeds 10000 entries")
    seen = set()
    parsed = []
    for index, run in enumerate(runs):
        where = "evidence.runs[%d]" % index
        if not isinstance(run, dict):
            raise Invalid("%s must be an object" % where)
        identifier = text(run.get("id"), where + ".id", 128)
        if identifier in seen:
            raise Invalid("%s.id %r is duplicated" % (where, identifier))
        seen.add(identifier)
        status = run.get("status")
        if status not in STATUSES:
            raise Invalid("%s.status must be one of %s" % (where, ", ".join(STATUSES)))
        record = {
            "id": identifier,
            "status": status,
            "provider": text(run.get("provider"), where + ".provider", 64),
            "model": text(run.get("model"), where + ".model", 128),
            "started_at": utc(run.get("started_at"), where + ".started_at"),
            "ended_at": utc(run.get("ended_at"), where + ".ended_at"),
            "retries": count(run.get("retries", 0), where + ".retries"),
            "parallel_key": optional_text(run.get("parallel_key"), where + ".parallel_key", 128),
        }
        if record["ended_at"] < record["started_at"]:
            raise Invalid("%s ended before it started" % where)
        for key in COUNT_KEYS:
            record[key] = money(run.get(key, 0), "%s.%s" % (where, key))
        record["total_tokens"] = record["tokens_in"] + record["tokens_out"]
        parsed.append(record)
    return parsed


def parse_receipts(document):
    if not isinstance(document, dict):
        raise Invalid("receipts must be a JSON object")
    lines = document.get("lines")
    if not isinstance(lines, list):
        raise Invalid("receipts.lines must be a list")
    if len(lines) > 50000:
        raise Invalid("receipts.lines exceeds 50000 entries")
    parsed = []
    for index, line in enumerate(lines):
        where = "receipts.lines[%d]" % index
        if not isinstance(line, dict):
            raise Invalid("%s must be an object" % where)
        parsed.append(
            {
                "index": index,
                "run_id": text(line.get("run_id"), where + ".run_id", 128),
                "tokens_in": money(line.get("tokens_in", 0), where + ".tokens_in"),
                "tokens_out": money(line.get("tokens_out", 0), where + ".tokens_out"),
                "cost_usd": money(line.get("cost_usd", 0), where + ".cost_usd"),
            }
        )
    return parsed


def group(lines):
    grouped = {}
    for line in lines:
        grouped.setdefault(line["run_id"], []).append(line)
    return grouped


def summarise(lines):
    total = {"lines": len(lines), "tokens_in": 0.0, "tokens_out": 0.0, "cost_usd": 0.0}
    for line in lines:
        total["tokens_in"] += line["tokens_in"]
        total["tokens_out"] += line["tokens_out"]
        total["cost_usd"] += line["cost_usd"]
    total["tokens"] = total["tokens_in"] + total["tokens_out"]
    for key in ("tokens_in", "tokens_out", "tokens", "cost_usd"):
        total[key] = round(total[key], 9)
    return total


def signature(line):
    return (line["tokens_in"], line["tokens_out"], line["cost_usd"])


def duplicate_lines(lines):
    """Indices of receipt lines that repeat an earlier line for the same run."""
    seen = {}
    repeats = []
    for line in lines:
        key = signature(line)
        if key in seen:
            repeats.append({"kept": seen[key], "repeat": line["index"]})
        else:
            seen[key] = line["index"]
    return repeats


def reconcile(runs, lines):
    by_run = group(lines)
    known = {run["id"] for run in runs}
    orphans = sorted({line["run_id"] for line in lines} - known)
    double_count = []
    advisories = []
    reports = []

    for run in runs:
        receipt_lines = by_run.get(run["id"], [])
        totals = summarise(receipt_lines)
        differences = []
        if run["status"] == "succeeded":
            for key, label in (
                ("tokens_in", "tokens_in"),
                ("tokens_out", "tokens_out"),
                ("cost_usd", "cost_usd"),
            ):
                if abs(run[key] - totals[key]) > (COST_EPSILON if key == "cost_usd" else 0):
                    differences.append(
                        {
                            "field": label,
                            "evidence": round(run[key], 9),
                            "receipt": round(totals[key], 9),
                            "delta": round(totals[key] - run[key], 9),
                        }
                    )
            if not receipt_lines:
                verdict = "missing_receipt"
            elif differences:
                verdict = "mismatch"
            else:
                verdict = "matched"
        else:
            verdict = "not_required_failed"
            if receipt_lines:
                # The exit rule counts succeeded runs only, so a billed failure is an
                # advisory rather than a blocker. It still has to reach the reviewer.
                advisories.append(
                    {
                        "kind": "failed_run_billed",
                        "run_id": run["id"],
                        "detail": (
                            "run is recorded as failed but %d receipt line(s) total "
                            "%.6f USD" % (len(receipt_lines), totals["cost_usd"])
                        ),
                    }
                )

        reports.append(
            {
                "run_id": run["id"],
                "status": run["status"],
                "provider": run["provider"],
                "model": run["model"],
                "verdict": verdict,
                "evidence": {
                    "tokens_in": run["tokens_in"],
                    "tokens_out": run["tokens_out"],
                    "total_tokens": run["total_tokens"],
                    "cost_usd": run["cost_usd"],
                    "retries": run["retries"],
                    "parallel_key": run["parallel_key"],
                },
                "receipt": totals,
                "differences": differences,
            }
        )

        repeats = duplicate_lines(receipt_lines)
        if repeats:
            double_count.append(
                {
                    "kind": "retry",
                    "run_id": run["id"],
                    "retries": run["retries"],
                    "duplicate_lines": repeats,
                    "detail": "identical receipt lines for one run count the same usage twice",
                }
            )
        elif run["retries"] and run["total_tokens"]:
            expected = run["total_tokens"] * (run["retries"] + 1)
            if totals["tokens"] and abs(totals["tokens"] - expected) < 1e-9:
                double_count.append(
                    {
                        "kind": "retry",
                        "run_id": run["id"],
                        "retries": run["retries"],
                        "expected_single": run["total_tokens"],
                        "receipt_total": totals["tokens"],
                        "detail": (
                            "receipts equal %d x the single-attempt usage; a retry was "
                            "re-billed rather than a distinct attempt recorded"
                            % (run["retries"] + 1)
                        ),
                    }
                )
            elif totals["tokens"] > run["total_tokens"]:
                advisories.append(
                    {
                        "kind": "retry_billing",
                        "run_id": run["id"],
                        "detail": (
                            "receipts exceed the recorded attempt by %.0f tokens across "
                            "%d retries; distinct attempts may legitimately be billed"
                            % (totals["tokens"] - run["total_tokens"], run["retries"])
                        ),
                    }
                )

    # Parallel duplication: same declared parallelism, identical billed usage.
    buckets = {}
    for run in runs:
        if run["parallel_key"] and run["status"] == "succeeded":
            buckets.setdefault(run["parallel_key"], []).append(run)
    for key, members in sorted(buckets.items()):
        if len(members) < 2:
            continue
        fingerprints = {}
        for member in members:
            lines_for = by_run.get(member["id"], [])
            if not lines_for:
                continue
            fingerprints.setdefault(tuple(sorted(signature(l) for l in lines_for)), []).append(
                member["id"]
            )
        for _, ids in sorted(fingerprints.items()):
            if len(ids) > 1:
                double_count.append(
                    {
                        "kind": "parallel",
                        "parallel_key": key,
                        "runs": sorted(ids),
                        "detail": (
                            "parallel runs share identical receipt lines; one billed "
                            "result was attributed to every member of the group"
                        ),
                    }
                )

    for run_id in orphans:
        double_count.append(
            {
                "kind": "orphan_receipt",
                "run_id": run_id,
                "detail": "receipt lines reference a run that the evidence does not declare",
            }
        )

    succeeded = [run for run in runs if run["status"] == "succeeded"]
    evidence_succeeded = {
        "runs": len(succeeded),
        "tokens_in": round(sum(r["tokens_in"] for r in succeeded), 9),
        "tokens_out": round(sum(r["tokens_out"] for r in succeeded), 9),
        "cost_usd": round(sum(r["cost_usd"] for r in succeeded), 9),
    }
    evidence_succeeded["total_tokens"] = round(
        evidence_succeeded["tokens_in"] + evidence_succeeded["tokens_out"], 9
    )
    succeeded_ids = {run["id"] for run in succeeded}
    receipts_succeeded = summarise(
        [line for line in lines if line["run_id"] in succeeded_ids]
    )
    failed_receipts = summarise([line for line in lines if line["run_id"] not in succeeded_ids])

    totals = {
        "evidence_all_runs": {
            "runs": len(runs),
            "total_tokens": round(sum(r["total_tokens"] for r in runs), 9),
            "cost_usd": round(sum(r["cost_usd"] for r in runs), 9),
        },
        "evidence_succeeded_only": evidence_succeeded,
        "receipts_succeeded_only": receipts_succeeded,
        "receipts_failed_or_orphan": failed_receipts,
        "receipts_all": summarise(lines),
    }

    counts = {}
    for report in reports:
        counts[report["verdict"]] = counts.get(report["verdict"], 0) + 1

    blocking = [
        {"kind": "double_count", "detail": entry}
        for entry in double_count
    ] + [
        {
            "kind": "run",
            "detail": {"run_id": report["run_id"], "verdict": report["verdict"], "differences": report["differences"]},
        }
        for report in reports
        if report["verdict"] in ("mismatch", "missing_receipt")
    ]

    return {
        "tool": "release_ops.reconcile",
        "version": 1,
        "mode": "offline_review",
        "connected": False,
        "totals": totals,
        "runs": reports,
        "double_count": double_count,
        "advisories": advisories,
        "discrepancies": blocking,
        "summary": {
            "runs": len(runs),
            "receipt_lines": len(lines),
            "verdicts": counts,
            "succeeded_runs": len(succeeded),
            "matched_succeeded_runs": counts.get("matched", 0),
            "double_count_findings": len(double_count),
            "advisories": len(advisories),
            "reconciled": not blocking and not double_count,
        },
    }


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Reconcile model-run evidence with provider receipts (offline, read-only)."
    )
    parser.add_argument("--evidence", required=True, help="path to the runs evidence JSON")
    parser.add_argument("--receipts", required=True, help="path to the provider receipts JSON")
    parser.add_argument("--pretty", action="store_true", help="indent the JSON output")
    try:
        args = parser.parse_args(argv)
    except SystemExit as exit_signal:
        return 2 if exit_signal.code else 0

    try:
        runs = parse_evidence(load(args.evidence, "evidence"))
        lines = parse_receipts(load(args.receipts, "receipts"))
    except Invalid as error:
        sys.stderr.write("invalid input: %s\n" % error)
        return 2

    report = reconcile(runs, lines)
    json.dump(
        report,
        sys.stdout,
        indent=2 if args.pretty else None,
        sort_keys=args.pretty,
        ensure_ascii=True,
    )
    sys.stdout.write("\n")
    return 0 if report["summary"]["reconciled"] else 1


if __name__ == "__main__":
    sys.exit(main())
