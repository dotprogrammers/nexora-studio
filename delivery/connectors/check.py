#!/usr/bin/env python3
"""Offline approval gate for Riseup Labs Studio connectors.

This tool never calls a connector, never reads a real credential and never
touches the network. It validates, for one intended action, that:

  * the connector id and capability are declared in connectors.json,
  * the scope descriptor covers every scope the connector requires,
  * a human approval is bound to this connector, project, capability and
    the SHA-256 of the canonical request digest, and is still valid
    (issued not in the future, expires within 24 hours, not past expiry),
  * the credential descriptor supplied by Admin says the credential is
    configured (``{"configured": true}``) -- the value itself never
    reaches this layer.

It always emits a receipt JSON (stdout, plus ``--out`` file if requested)
and exits 0 on ALLOW, 1 on DENY. Deny-by-default: any problem, including
malformed input files, produces a DENY receipt with machine-readable
``reasons``. Set ``--receipt-dir DIR`` to also archive every receipt
(allowed and denied) as ``DIR/<connector>--<project>--<digest12>.json``.

Canonical digest: SHA-256 over a canonical JSON encoding of
``{connector, action, project, scopes (sorted unique)}`` where canonical
means keys sorted, no whitespace (``,``/``:`` separators), UTF-8. The same
function is exposed as ``check.canonical_digest(...)`` for tests/tools.
"""
import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
REGISTRY_PATH = HERE / "connectors.json"
SCHEMA = "riseuplabs-studio/connector-receipt@1"
MAX_APPROVAL_WINDOW = timedelta(hours=24)
MAX_FILE_BYTES = 256 * 1024
SAFE_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")
# Server-issued ids/lookups only; values must never look credential-bearing.
CREDENTIAL_VALUE = re.compile(
    r"(?i)(bearer\s|api[_ -]?key|password|passwd|secret|token)\s*[:=]"
    r"|sk-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9_]{8,}|github_pat_"
    r"|AKIA[A-Z0-9]{16}|BEGIN [A-Z ]*PRIVATE KEY"
    r"|\b[A-Fa-f0-9]{40,}\b"
    r"|\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b")


class GateError(Exception):
    """Malformed descriptor/approval input (becomes a DENY reason)."""


def canonical_digest(connector, action, project, scopes):
    payload = {"connector": connector, "action": action, "project": project,
               "scopes": sorted(set(scopes))}
    text = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _now_iso(now):
    return now.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse_ts(value, what):
    if not isinstance(value, str) or not value.strip():
        raise GateError("%s must be an ISO-8601 timestamp string" % what)
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        raise GateError("%s is not a valid ISO-8601 timestamp" % what)
    if parsed.tzinfo is None:
        raise GateError("%s must carry a timezone" % what)
    return parsed.astimezone(timezone.utc)


def _load_json(path, what):
    try:
        raw = Path(path).read_bytes()
    except OSError:
        raise GateError("%s file cannot be read" % what)
    if len(raw) > MAX_FILE_BYTES:
        raise GateError("%s file exceeds %d bytes" % (what, MAX_FILE_BYTES))
    try:
        data = json.loads(raw.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        raise GateError("%s file is not valid UTF-8 JSON" % what)
    if not isinstance(data, dict):
        raise GateError("%s file must contain a JSON object" % what)
    return data


def _safe_text(value, what):
    if not isinstance(value, str) or not value.strip() or CREDENTIAL_VALUE.search(value):
        raise GateError("%s is missing or looks credential-bearing; supply ids and scopes only" % what)
    return value.strip()


def _check_registry(registry, connector, action, reasons):
    """Return the connector entry or None, appending deny reasons."""
    entry = None
    if not isinstance(connector, str) or not SAFE_ID.match(connector or ""):
        reasons.append("invalid_connector_id")
    if not isinstance(action, str) or not SAFE_ID.match(action or ""):
        reasons.append("invalid_action")
    connectors = registry.get("connectors") if isinstance(registry, dict) else None
    if not isinstance(connectors, dict):
        reasons.append("registry_unavailable")
        return None
    if connector not in connectors:
        reasons.append("unknown_connector")
        return None
    entry = connectors[connector]
    capabilities = entry.get("capabilities") if isinstance(entry, dict) else None
    if not isinstance(capabilities, list) or action not in capabilities:
        reasons.append("undeclared_capability")
    return entry


def _check_scopes(scope_doc, required, reasons):
    if not isinstance(scope_doc, dict):
        reasons.append("scope_descriptor_malformed")
        return []
    granted = scope_doc.get("scopes")
    if not isinstance(granted, list) or not all(isinstance(s, str) and s.strip() for s in granted):
        reasons.append("scope_descriptor_malformed")
        return []
    granted = sorted(set(s.strip() for s in granted))
    for scope in required:
        if scope not in granted:
            reasons.append("scope_not_granted:" + scope)
    return granted


def _check_credentials(scope_doc, entry, reasons):
    if not isinstance(scope_doc, dict):
        reasons.append("credential_descriptor_missing")
        return
    cred = scope_doc.get("credentials")
    if not isinstance(cred, dict):
        reasons.append("credential_descriptor_missing")
        return
    if cred.get("configured") is True:
        return
    reasons.append("credential_not_configured")


def _check_approval(approval, connector, action, project, digest, now, reasons):
    if not isinstance(approval, dict):
        reasons.append("approval_malformed")
        return
    try:
        if _safe_text(approval.get("connector"), "approval.connector") != connector:
            reasons.append("approval_connector_mismatch")
        if _safe_text(approval.get("capability"), "approval.capability") != action:
            reasons.append("approval_capability_mismatch")
        if _safe_text(approval.get("project"), "approval.project") != project:
            reasons.append("approval_project_mismatch")
        bound = approval.get("digest")
        if not isinstance(bound, str) or not re.fullmatch(r"[0-9a-f]{64}", bound or ""):
            reasons.append("approval_digest_malformed")
        elif bound.lower() != digest:
            reasons.append("approval_digest_mismatch")
        issued = _parse_ts(approval.get("issued_at"), "approval.issued_at")
        expires = _parse_ts(approval.get("expires_at"), "approval.expires_at")
    except GateError as exc:
        reasons.append("approval_malformed:" + str(exc))
        return
    if expires <= issued:
        reasons.append("approval_window_invalid")
        return
    if expires - issued > MAX_APPROVAL_WINDOW:
        reasons.append("approval_window_too_long")
    if issued > now:
        reasons.append("approval_not_yet_valid")
    if expires <= now:
        reasons.append("approval_expired")
    approver = approval.get("approved_by")
    if not isinstance(approver, str) or not approver.strip() or CREDENTIAL_VALUE.search(approver):
        reasons.append("approval_approver_missing")


def evaluate(connector, action, project, scope_doc, approval_doc, as_of=None, registry=None):
    """Pure gate evaluation. Returns (receipt_dict, allowed_bool)."""
    now = as_of.astimezone(timezone.utc) if as_of is not None else datetime.now(timezone.utc)
    reasons = []
    digest = ""
    granted = []
    try:
        if registry is None:
            registry = _load_json(REGISTRY_PATH, "registry")
        entry = _check_registry(registry, connector, action, reasons)
        required = entry.get("required_scopes") if isinstance(entry, dict) else []
        if not isinstance(required, list):
            reasons.append("registry_unavailable")
            required = []
        granted = _check_scopes(scope_doc, required, reasons)
        _check_credentials(scope_doc, entry or {}, reasons)
        if SAFE_ID.match(project or ""):
            digest = canonical_digest(connector, action, project, granted)
        else:
            reasons.append("invalid_project_id")
        if digest:
            _check_approval(approval_doc, connector, action, project, digest, now, reasons)
    except GateError as exc:
        reasons.append("malformed_input:" + str(exc))
    allowed = not reasons
    receipt = {
        "schema": SCHEMA,
        "connector": connector if isinstance(connector, str) else None,
        "action": action if isinstance(action, str) else None,
        "project": project if isinstance(project, str) else None,
        "digest": digest,
        "decision": "allow" if allowed else "deny",
        "reasons": reasons,
        "issued_at": _now_iso(now),
        "expires_at": _now_iso(now + MAX_APPROVAL_WINDOW) if allowed else _now_iso(now),
    }
    return receipt, allowed


def main(argv=None):
    parser = argparse.ArgumentParser(description="Offline connector approval gate (no live calls).")
    parser.add_argument("--connector", required=True)
    parser.add_argument("--action", required=True)
    parser.add_argument("--project", required=True)
    parser.add_argument("--scope", required=True, help="scope+credential descriptor JSON")
    parser.add_argument("--approval", required=True, help="human approval JSON bound to the digest")
    parser.add_argument("--as-of", default=None, help="ISO-8601 timestamp to evaluate at (testing)")
    parser.add_argument("--out", default=None, help="optional receipt file path")
    parser.add_argument("--receipt-dir", default=None, help="optional directory to archive receipts")
    args = parser.parse_args(argv)

    reasons = []
    scope_doc = approval_doc = None
    for path, what, bucket in ((args.scope, "scope", "scope"), (args.approval, "approval", "approval")):
        try:
            doc = _load_json(path, what)
        except GateError as exc:
            reasons.append("malformed_input:" + str(exc))
            doc = None
        if bucket == "scope":
            scope_doc = doc
        else:
            approval_doc = doc
    as_of = None
    if args.as_of:
        try:
            as_of = _parse_ts(args.as_of, "--as-of")
        except GateError as exc:
            reasons.append("malformed_input:" + str(exc))
    now = as_of or datetime.now(timezone.utc)

    if reasons:
        receipt = {
            "schema": SCHEMA, "connector": args.connector, "action": args.action,
            "project": args.project, "digest": "", "decision": "deny", "reasons": reasons,
            "issued_at": _now_iso(now), "expires_at": _now_iso(now),
        }
        allowed = False
    else:
        receipt, allowed = evaluate(args.connector, args.action, args.project,
                                     scope_doc, approval_doc, as_of=as_of)

    text = json.dumps(receipt, indent=2, sort_keys=True) + "\n"
    sys.stdout.write(text)
    if args.out:
        Path(args.out).write_text(text, encoding="utf-8")
    if args.receipt_dir:
        directory = Path(args.receipt_dir)
        directory.mkdir(parents=True, exist_ok=True)
        safe = lambda v: re.sub(r"[^A-Za-z0-9._-]", "_", str(v))[:64] or "unknown"
        name = "%s--%s--%s.json" % (safe(receipt["connector"]), safe(receipt["project"]),
                                   (receipt["digest"] or "nodigest")[:12])
        (directory / name).write_text(text, encoding="utf-8")
    return 0 if allowed else 1


if __name__ == "__main__":
    raise SystemExit(main())
