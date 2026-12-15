#!/usr/bin/env python3
"""Independently verify a Studio deployment plan. Python 3.9+ stdlib only.

Usage: check.py --spec SPEC.json --policy POLICY.json --plan PLAN.json

Recomputes the deterministic plan from a normalized blueprint spec and a
deployment policy, then compares it field-by-field with a supplied plan
(such as one emitted by App\\Engineering\\DeploymentPlanner). Exit 0 only on
an exact match of digest, stages (including waves and artifact
verification), blockers and receipts; exit 1 on any mismatch, exit 2 on
invalid input. No network, no subprocesses, no writes.
"""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

MAX_INPUT = 65536
NAME = re.compile(r"[a-z][a-z0-9-]{0,39}", re.ASCII)
RESERVED = re.compile(r"(?:con|prn|aux|nul|com[1-9]|lpt[1-9])")
STACKS = {"node", "python", "php", "go", "java", "dotnet", "rust", "ruby"}
HOSTS = {"linux", "macos", "windows", "containers"}
ENV_ORDER = {"development": 0, "staging": 1, "production": 2}
MAX_TARGETS = 12
MAX_SERVICES = 40


class Invalid(ValueError):
    pass


class Mismatch(ValueError):
    pass


# --- shared validation/normalization (mirrors DeploymentPlanner.php) ---

def require(cond):
    if not cond:
        raise Invalid()


def exact_keys(obj, required, optional=()):
    require(isinstance(obj, dict))
    allowed = set(required) | set(optional)
    require(set(obj) <= allowed)
    require(all(k in obj for k in required))


def identifier(value):
    require(isinstance(value, str) and NAME.fullmatch(value))
    require(not CREDENTIAL.search(value))
    return value


CREDENTIAL = re.compile(
    r"(?:gh[pousr]_[\w-]{12,}|github_pat_|sk-[a-zA-Z0-9_-]{12,}|AKIA[A-Z0-9]{16}"
    r"|BEGIN .*PRIVATE KEY"
    r"|(?:password|passwd|secret|api[ _-]?key|authorization|access[ _-]?token)\s*[:=]\s*\S+"
    r"|:\/\/[^\s\/]+:[^\s\/]+@)", re.I)


def identifier_list(items, lo, hi):
    require(isinstance(items, list) and lo <= len(items) <= hi)
    out = [identifier(x) for x in items]
    require(len(set(out)) == len(out))
    return out


def normalize_spec(spec):
    exact_keys(spec, {"schema", "targets", "services"}, {"events"})
    require(spec["schema"] == "studio.project/v1")
    targets = identifier_list(spec["targets"], 1, MAX_TARGETS)
    require(isinstance(spec["services"], list) and 1 <= len(spec["services"]) <= MAX_SERVICES)
    events = spec.get("events", [])
    require(isinstance(events, list) and len(events) <= 100)
    if events:
        require(all(isinstance(e, dict) for e in events))
    services, seen = [], set()
    for raw in spec["services"]:
        exact_keys(raw, {"id", "stack"}, {"dependsOn", "store", "protocol"})
        svc = dict(raw)
        svc.setdefault("dependsOn", [])
        svc.setdefault("store", "none")
        svc.setdefault("protocol", "http")
        sid = identifier(svc["id"])
        require(not RESERVED.fullmatch(sid))
        require(sid not in seen)
        seen.add(sid)
        require(svc["protocol"] in ("http", "grpc", "worker"))
        services.append({
            "id": sid,
            "stack": identifier(svc["stack"]),
            "dependsOn": identifier_list(svc["dependsOn"], 0, 39),
            "store": identifier(svc["store"]),
            "protocol": svc["protocol"],
        })
    for svc in services:
        for dep in svc["dependsOn"]:
            require(dep != svc["id"] and dep in seen)
    return {"schema": "studio.project/v1", "targets": targets, "services": services, "events": []}


def normalize_policy(policy):
    exact_keys(policy, {"targets", "require_approval_for_production", "rollback_enabled"})
    require(isinstance(policy["targets"], list) and 1 <= len(policy["targets"]) <= MAX_TARGETS)
    require(isinstance(policy["require_approval_for_production"], bool))
    require(isinstance(policy["rollback_enabled"], bool))
    targets, by_id = [], set()
    for raw in policy["targets"]:
        exact_keys(raw, {"id", "label", "environment", "enabled"})
        tid = identifier(raw["id"])
        require(tid not in by_id)
        by_id.add(tid)
        label = raw["label"]
        require(isinstance(label, str) and 1 <= len(label) <= 80)
        require(not any(ord(c) < 0x20 or ord(c) == 0x7F for c in label))
        require(isinstance(raw["environment"], str) and raw["environment"] in ENV_ORDER)
        require(isinstance(raw["enabled"], bool))
        targets.append({"id": tid, "label": label,
                        "environment": raw["environment"], "enabled": raw["enabled"]})
    return targets


def waves(dependencies):
    remaining = {k: list(v) for k, v in dependencies.items()}
    order = list(remaining)
    out = []
    while remaining:
        ready = [sid for sid in order if sid in remaining
                 and not (set(remaining[sid]) & set(remaining))]
        require(ready and len(out) < MAX_SERVICES)
        out.append(ready)
        for sid in ready:
            del remaining[sid]
    return out


def readiness(spec, waves_):
    has_host = bool(set(spec["targets"]) & HOSTS)
    by_id = {s["id"]: s for s in spec["services"]}
    ready, out = {}, {}
    for wave in waves_:
        for sid in wave:
            svc = by_id[sid]
            reason = None
            if not has_host:
                reason = ("No requested target is a supported starter host "
                          "(linux, macos, windows, containers).")
            elif svc["stack"] not in STACKS:
                reason = (f"Custom stack {svc['stack']} has no starter implementation "
                          "and is never substituted.")
            elif svc["protocol"] != "http":
                reason = (f"Protocol {svc['protocol']} needs a separate implementation; "
                          "only http starters exist.")
            else:
                for dep in svc["dependsOn"]:
                    if not ready.get(dep, False):
                        reason = (f"Required dependency {dep} is design-only, so this "
                                  "service has no runnable artifact.")
                        break
            ready[sid] = reason is None
            out[sid] = {"mode": "starter" if reason is None else "design-only",
                        "ready": reason is None, "reason": reason}
    return out


# --- plan recomputation (must stay byte-identical with the PHP planner) ---

def canonical(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), sort_keys=False)


def compute_plan(spec, policy):
    normalized = normalize_spec(spec)
    targets = normalize_policy(policy)
    by_id = {t["id"]: t for t in targets}
    follow = {s["id"]: s["dependsOn"] for s in normalized["services"]}
    the_waves = waves(follow)
    ready_map = readiness(normalized, the_waves)
    service_ids = [s["id"] for s in normalized["services"]]
    has_host = bool(set(normalized["targets"]) & HOSTS)

    blockers = []
    for svc in normalized["services"]:
        if not ready_map[svc["id"]]["ready"]:
            blockers.append({"code": "design-only-service", "service": svc["id"],
                             "detail": ready_map[svc["id"]]["reason"]})
    if not has_host:
        blockers.append({"code": "no-supported-host-target", "service": None,
                         "detail": ("No requested target is a supported starter host "
                                    "(linux, macos, windows, containers); every service "
                                    "lacks a runnable artifact.")})
    for tid in normalized["targets"]:
        if tid not in by_id:
            blockers.append({"code": "unknown-target", "service": None,
                             "detail": (f"Target {tid} is requested by the blueprint but has "
                                        "no environment in the deployment policy.")})
        elif not by_id[tid]["enabled"]:
            blockers.append({"code": "disabled-target", "service": None,
                             "detail": (f"Target {tid} is requested by the blueprint but its "
                                        "policy environment is disabled.")})

    artifact_verification = [{"service": s["id"], "mode": ready_map[s["id"]]["mode"],
                              "ready": ready_map[s["id"]]["ready"]}
                             for s in normalized["services"]]
    enabled = sorted((t for t in targets if t["enabled"]),
                     key=lambda t: (ENV_ORDER[t["environment"]], t["id"]))

    stages, receipts = [], []
    for t in enabled:
        is_prod = t["environment"] == "production"
        requires = is_prod and policy["require_approval_for_production"]
        stages.append({
            "environment": t["environment"], "target": t["id"], "label": t["label"],
            "services": service_ids, "waves": the_waves,
            "requires_approval": requires, "artifact_verification": artifact_verification,
            "rollback": policy["rollback_enabled"],
        })
        if is_prod and not policy["require_approval_for_production"]:
            blockers.append({"code": "production-approval-policy-missing", "service": None,
                             "detail": (f"Target {t['id']} is a production environment but the "
                                        "policy does not require approval for production.")})
        receipts.append({"name": f"stage-{t['environment']}-{t['id']}-artifact-verification",
                         "required": True, "evidence": "pending"})
        receipts.append({"name": f"stage-{t['environment']}-{t['id']}-deployment",
                         "required": True, "evidence": "pending"})
        if requires:
            receipts.append({"name": f"stage-production-{t['id']}-approval",
                             "required": True, "evidence": "pending"})
        if policy["rollback_enabled"]:
            receipts.append({"name": f"stage-{t['environment']}-{t['id']}-rollback-rehearsal",
                             "required": True, "evidence": "pending"})

    plan = {"digest": "", "stages": stages, "blockers": blockers, "receipts": receipts}
    payload = {"spec": normalized, "policy_targets": targets, "plan": plan}
    plan["digest"] = hashlib.sha256(canonical(payload).encode("utf-8")).hexdigest()
    return plan


# --- comparison ---

def compare(expected, actual):
    if not isinstance(actual, dict):
        raise Mismatch("plan must be a JSON object")
    for key in ("digest", "stages", "blockers", "receipts"):
        if key not in actual:
            raise Mismatch(f"plan is missing {key}")
    if actual["digest"] != expected["digest"]:
        raise Mismatch("digest mismatch")
    for key in ("stages", "blockers", "receipts"):
        if canonical(actual[key]) != canonical(expected[key]):
            raise Mismatch(f"{key} mismatch")


def load_json(path):
    data = Path(path).read_bytes()
    require(len(data) <= MAX_INPUT)
    try:
        return json.loads(data.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise Invalid()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--spec", required=True)
    parser.add_argument("--policy", required=True)
    parser.add_argument("--plan", required=True)
    args = parser.parse_args(argv)
    try:
        expected = compute_plan(load_json(args.spec), load_json(args.policy))
    except Invalid:
        print("invalid spec or policy", file=sys.stderr)
        return 2
    try:
        compare(expected, load_json(args.plan))
    except Invalid:
        print("invalid plan file", file=sys.stderr)
        return 2
    except Mismatch as exc:
        print(f"plan mismatch: {exc}", file=sys.stderr)
        return 1
    print("plan verified: " + expected["digest"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
