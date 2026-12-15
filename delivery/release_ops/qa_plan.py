#!/usr/bin/env python3
"""Turn a project declaration into a deterministic, evidence-gated QA plan.

Reads one JSON document from a path or standard input and prints the plan. It
runs no build, starts no device, opens no store console and contacts nothing.
Every check it emits is either something the project can produce offline, or a
check that stays blocked until a named person supplies a real receipt.

Exit status
    0   plan produced
    1   plan produced but rejected (unknown stack/target or an unusable request)
    2   invalid arguments or malformed input
"""

import argparse
import json
import re
import sys

MAX_INPUT = 512 * 1024
STAGES = ("plan", "build", "test", "device", "store", "release")
TOOLS = ("offline", "device", "store")
ID = re.compile(r"\A[a-z0-9][a-z0-9-]{1,63}\Z")

# Concise, original control entries. The README cites the public documents each
# family of control is drawn from; the wording and structure here are ours.
#   stage    - the earliest stage at which the control can be evaluated
#   tool     - offline (local artifact), device (real hardware), store (vendor)
#   evidence - the artifact a reviewer must be shown; never inference
#   blocking - a release cannot be declared ready while this is unmet
#   stacks   - stack families the control applies to ("*" = every family)
#   targets  - target capabilities that make the control relevant
CATALOG = {
    "scope-baseline": {
        "title": "Written scope and exclusions",
        "stage": "plan",
        "tool": "offline",
        "evidence": "scope document naming included features and explicit exclusions",
        "blocking": True,
        "stacks": ["*"],
        "targets": [],
    },
    "data-classification": {
        "title": "Data inventory and classification",
        "stage": "plan",
        "tool": "offline",
        "evidence": "field-level inventory marking personal, sensitive and public data",
        "blocking": True,
        "stacks": ["backend", "data", "fullstack", "mobile", "desktop"],
        "targets": [],
    },
    "threat-model": {
        "title": "Threat model for exposed surfaces",
        "stage": "plan",
        "tool": "offline",
        "evidence": "reviewed threat list with owners and accepted residual risks",
        "blocking": True,
        "stacks": ["*"],
        "targets": ["network"],
    },
    "dependency-lockfile": {
        "title": "Pinned dependency graph",
        "stage": "build",
        "tool": "offline",
        "evidence": "committed lockfile digest plus the resolved tree printed by the package manager",
        "blocking": True,
        "stacks": ["*"],
        "targets": [],
    },
    "sbom": {
        "title": "Software bill of materials",
        "stage": "build",
        "tool": "offline",
        "evidence": "SBOM file with component versions and its own digest",
        "blocking": True,
        "stacks": ["*"],
        "targets": [],
    },
    "license-inventory": {
        "title": "Third-party licence inventory",
        "stage": "build",
        "tool": "offline",
        "evidence": "licence table with mandatory attribution text and reviewed exceptions",
        "blocking": True,
        "stacks": ["*"],
        "targets": [],
    },
    "secret-scan": {
        "title": "Secret and credential scan of the build",
        "stage": "build",
        "tool": "offline",
        "evidence": "scanner output for the exact commit, with zero confirmed findings or named exceptions",
        "blocking": True,
        "stacks": ["*"],
        "targets": [],
    },
    "reproducible-build": {
        "title": "Reproducible build from a clean checkout",
        "stage": "build",
        "tool": "offline",
        "evidence": "artifact digest from two clean builds in separate directories",
        "blocking": True,
        "stacks": ["*"],
        "targets": [],
    },
    "unit-suite": {
        "title": "Unit suite on the declared stack",
        "stage": "test",
        "tool": "offline",
        "evidence": "test runner output with pass/fail counts tied to the commit digest",
        "blocking": True,
        "stacks": ["*"],
        "targets": [],
    },
    "integration-suite": {
        "title": "Integration suite across service boundaries",
        "stage": "test",
        "tool": "offline",
        "evidence": "integration run log against disposable local services",
        "blocking": True,
        "stacks": ["backend", "data", "fullstack"],
        "targets": [],
    },
    "migration-rehearsal": {
        "title": "Schema migration rehearsal and rollback",
        "stage": "test",
        "tool": "offline",
        "evidence": "forward and reverse migration log from a synthetic copy of the schema",
        "blocking": True,
        "stacks": ["data", "backend"],
        "targets": [],
    },
    "accessibility-check": {
        "title": "Automated accessibility pass on primary flows",
        "stage": "test",
        "tool": "offline",
        "evidence": "rule-by-rule report with the engine version and remaining manual checks",
        "blocking": True,
        "stacks": ["web", "mobile", "desktop", "fullstack"],
        "targets": ["ui"],
    },
    "performance-budget": {
        "title": "Performance budget on a throttled profile",
        "stage": "test",
        "tool": "offline",
        "evidence": "measured load and interaction timings against stated budgets, with device profile",
        "blocking": False,
        "stacks": ["web", "mobile", "desktop", "fullstack"],
        "targets": ["ui"],
    },
    "offline-behaviour": {
        "title": "Behaviour with no connectivity",
        "stage": "device",
        "tool": "device",
        "evidence": "capture from a real device showing the offline state and recovery after reconnect",
        "blocking": True,
        "stacks": ["mobile", "desktop"],
        "targets": [],
    },
    "device-matrix-execution": {
        "title": "Install and exercise on each declared target",
        "stage": "device",
        "tool": "device",
        "evidence": "per-target session record naming hardware, OS build and the installed artifact digest",
        "blocking": True,
        "stacks": ["*"],
        "targets": ["device"],
    },
    "signing-verification": {
        "title": "Artifact signature verified by the platform",
        "stage": "device",
        "tool": "device",
        "evidence": "platform-side signature report for the same digest that was installed",
        "blocking": True,
        "stacks": ["*"],
        "targets": ["signing"],
    },
    "notarization-acceptance": {
        "title": "Notarization acceptance for macOS distribution",
        "stage": "device",
        "tool": "store",
        "evidence": "vendor notarization identifier and a first launch from a quarantined copy",
        "blocking": True,
        "stacks": ["*"],
        "targets": ["notarization"],
    },
    "crash-free-baseline": {
        "title": "Crash-free baseline from a real session",
        "stage": "device",
        "tool": "device",
        "evidence": "session sample with crash count, duration and build identifier from the field or a device",
        "blocking": False,
        "stacks": ["mobile", "desktop"],
        "targets": [],
    },
    "store-metadata": {
        "title": "Store listing metadata completeness",
        "stage": "store",
        "tool": "offline",
        "evidence": "listing draft exported from the console as text, checked against the length rules",
        "blocking": True,
        "stacks": ["*"],
        "targets": ["store"],
    },
    "privacy-declaration": {
        "title": "Privacy declaration matching the data inventory",
        "stage": "store",
        "tool": "offline",
        "evidence": "data-safety or privacy answer sheet reconciled line by line with the inventory",
        "blocking": True,
        "stacks": ["*"],
        "targets": ["store"],
    },
    "test-track-upload": {
        "title": "Upload to an internal or beta track",
        "stage": "store",
        "tool": "store",
        "evidence": "track receipt carrying the uploaded build digest and the testing audience",
        "blocking": True,
        "stacks": ["*"],
        "targets": ["store"],
    },
    "store-review": {
        "title": "Vendor review outcome for the submitted build",
        "stage": "store",
        "tool": "store",
        "evidence": "review status returned by the vendor for that digest; cannot be self-declared",
        "blocking": True,
        "stacks": ["*"],
        "targets": ["store"],
    },
    "rollout-plan": {
        "title": "Controlled rollout with halt criteria",
        "stage": "release",
        "tool": "offline",
        "evidence": "rollout percentage ladder with halt thresholds and the metric each threshold reads",
        "blocking": True,
        "stacks": ["*"],
        "targets": [],
    },
    "rollback-plan": {
        "title": "Rollback or recovery path",
        "stage": "release",
        "tool": "offline",
        "evidence": "rehearsed recovery steps with the time each step took on the last rehearsal",
        "blocking": True,
        "stacks": ["*"],
        "targets": [],
    },
    "monitoring-plan": {
        "title": "Post-release monitoring and ownership",
        "stage": "release",
        "tool": "offline",
        "evidence": "named on-call owner, alert thresholds and the dashboard used during the rollout",
        "blocking": True,
        "stacks": ["*"],
        "targets": [],
    },
    "release-approval": {
        "title": "Recorded approval for this exact build and track",
        "stage": "release",
        "tool": "offline",
        "evidence": "approval record naming the reviewer, the artifact digest and the destination track",
        "blocking": True,
        "stacks": ["*"],
        "targets": [],
    },
}

# Target capabilities. `targets` in the request selects entries here, and each
# entry turns on the capabilities that change which controls are relevant.
TARGETS = {
    "android": {"capabilities": ["device", "signing", "ui", "store", "network"]},
    "ios": {"capabilities": ["device", "signing", "ui", "store", "network"]},
    "ipados": {"capabilities": ["device", "signing", "ui", "store"]},
    "macos": {"capabilities": ["device", "signing", "notarization", "ui", "network"]},
    "windows": {"capabilities": ["device", "signing", "ui", "network"]},
    "linux": {"capabilities": ["device", "ui", "network"]},
    "web": {"capabilities": ["ui", "network"]},
    "server": {"capabilities": ["network"]},
    "container": {"capabilities": ["network"]},
    "cloud": {"capabilities": ["network"]},
    "embedded": {"capabilities": ["device", "signing", "network"]},
    "browser-extension": {"capabilities": ["ui", "store", "network"]},
    "cli": {"capabilities": ["network"]},
}

# Stack ids and the family each belongs to. A request may also pass a stack id
# that is not listed; it is reported as unknown rather than silently mapped.
STACKS = {
    "android-kotlin": "mobile",
    "android-java": "mobile",
    "ios-swift": "mobile",
    "ios-objective-c": "mobile",
    "flutter": "mobile",
    "react-native": "mobile",
    "kotlin-multiplatform": "mobile",
    "electron": "desktop",
    "tauri": "desktop",
    "swiftui-macos": "desktop",
    "winui": "desktop",
    "wpf": "desktop",
    "qt": "desktop",
    "gtk": "desktop",
    "react": "web",
    "vue": "web",
    "svelte": "web",
    "angular": "web",
    "nextjs": "fullstack",
    "remix": "fullstack",
    "nuxt": "fullstack",
    "laravel": "fullstack",
    "django": "fullstack",
    "rails": "fullstack",
    "spring-boot": "backend",
    "express": "backend",
    "fastapi": "backend",
    "nestjs": "backend",
    "go-net-http": "backend",
    "axum": "backend",
    "grpc": "backend",
    "graphql": "backend",
    "postgresql": "data",
    "mysql": "data",
    "sqlite": "data",
    "mongodb": "data",
    "redis": "data",
    "kafka": "data",
    "terraform": "infrastructure",
    "kubernetes": "infrastructure",
    "docker": "infrastructure",
    "ansible": "infrastructure",
    "c-cpp": "embedded",
    "rust-embedded": "embedded",
    "micropython": "embedded",
    "zephyr": "embedded",
    "php-legacy": "legacy",
    "aspnet-webforms": "legacy",
    "cobol": "legacy",
    "delphi": "legacy",
}

# Controls that apply to a stack family even though the control lists "*".
NEVER_SELF_CERTIFIED = ("device-matrix-execution", "signing-verification",
                        "notarization-acceptance", "test-track-upload",
                        "store-review", "offline-behaviour", "crash-free-baseline")


class Invalid(ValueError):
    pass


def load(path):
    try:
        if path in (None, "-"):
            raw = sys.stdin.read(MAX_INPUT + 1)
        else:
            handle = open(path, "r", encoding="utf-8")
            with handle:
                raw = handle.read(MAX_INPUT + 1)
    except OSError as error:
        raise Invalid("cannot read input: %s" % error)
    if len(raw) > MAX_INPUT:
        raise Invalid("input exceeds %d bytes" % MAX_INPUT)
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise Invalid("input is not valid UTF-8 JSON: %s" % error)


def text(value, where, limit=120):
    if type(value) is not str or not value.strip():
        raise Invalid("%s must be a non-empty string" % where)
    if len(value) > limit:
        raise Invalid("%s exceeds %d characters" % (where, limit))
    return value.strip()


def identifier_list(document, key):
    value = document.get(key, [])
    if not isinstance(value, list):
        raise Invalid("%s must be a list" % key)
    result = []
    for index, item in enumerate(value):
        where = "%s[%d]" % (key, index)
        if type(item) is not str or not ID.match(item):
            raise Invalid("%s must be a kebab-case identifier, got %r" % (where, item))
        if item in result:
            raise Invalid("%s repeats %r" % (where, item))
        result.append(item)
    return result


def build(document):
    if not isinstance(document, dict):
        raise Invalid("input must be a JSON object")
    project = text(document.get("project"), "project", 80)
    if not isinstance(document.get("stack"), str):
        raise Invalid("stack must be a string")
    stack = document["stack"].strip()
    stack_ids = [part for part in re.split(r"[\s,+]+", stack) if part]
    if not stack_ids:
        raise Invalid("stack must name at least one stack")
    targets = identifier_list(document, "targets")
    if not targets:
        raise Invalid("targets must name at least one target")
    controls = identifier_list(document, "controls")
    if not controls:
        raise Invalid("controls must name at least one control")

    unknown_controls = sorted(set(controls) - set(CATALOG))
    if unknown_controls:
        raise Invalid("unknown controls: %s" % ", ".join(unknown_controls))

    families = set()
    unknown_stacks = []
    for stack_id in stack_ids:
        family = STACKS.get(stack_id)
        if family is None:
            unknown_stacks.append(stack_id)
        else:
            families.add(family)
    # An unknown stack keeps every generic control in scope, and is reported.
    if unknown_stacks or not families:
        families.add("*")

    unknown_targets = [target for target in targets if target not in TARGETS]
    capabilities = set()
    for target in targets:
        entry = TARGETS.get(target)
        if entry:
            capabilities.update(entry["capabilities"])
    if unknown_targets:
        capabilities.update(["device", "signing", "ui", "store", "network"])

    checks = []
    for control_id in sorted(controls):
        control = CATALOG[control_id]
        families_for_control = set(control["stacks"])
        if "*" not in families_for_control and not (families_for_control & families):
            continue
        needed = set(control["targets"])
        for target in sorted(targets):
            caps = set(TARGETS.get(target, {}).get("capabilities", capabilities))
            if needed and not (needed & caps):
                continue
            checks.append(
                check_entry(control_id, control, target + ":" + control_id, target)
            )

    checks.sort(key=lambda item: (STAGES.index(item["stage"]), item["control"], item["id"]))
    for index, item in enumerate(checks, 1):
        item["order"] = index

    stage_counts = {stage: 0 for stage in STAGES}
    for item in checks:
        stage_counts[item["stage"]] += 1

    blocking = [item["id"] for item in checks if item["blocking"]]
    gated = [item["id"] for item in checks if item["status"] == "evidence_gated"]
    runnable = [item["id"] for item in checks if item["status"] == "runnable_offline"]

    return {
        "tool": "release_ops.qa_plan",
        "version": 1,
        "mode": "offline_review",
        "connected": False,
        "project": project,
        "input": {"stack": stack_ids, "targets": sorted(targets), "controls": sorted(controls)},
        "families": sorted(families),
        "capabilities": sorted(capabilities),
        "stages": list(STAGES),
        "checks": checks,
        "summary": {
            "checks": len(checks),
            "by_stage": stage_counts,
            "blocking": len(blocking),
            "runnable_offline": len(runnable),
            "evidence_gated": len(gated),
            "never_self_certified": [
                item["id"] for item in checks if item["control"] in NEVER_SELF_CERTIFIED
            ],
            "passed": 0,
            "note": (
                "No check is marked passed. Offline checks may be run by the project; "
                "evidence-gated checks stay blocked until a receipt is supplied."
            ),
        },
        "unknowns": {
            "stacks": sorted(set(unknown_stacks)),
            "targets": sorted(set(unknown_targets)),
        },
        "rejected": bool(unknown_stacks or unknown_targets),
    }


def check_entry(control_id, control, check_id, target):
    gated = control["tool"] != "offline"
    entry = {
        "id": check_id,
        "control": control_id,
        "title": control["title"],
        "target": target,
        "stage": control["stage"],
        "tool": control["tool"],
        "evidence_required": control["evidence"],
        "blocking": control["blocking"],
        "status": "evidence_gated" if gated else "runnable_offline",
    }
    if control_id in NEVER_SELF_CERTIFIED:
        entry["self_certifiable"] = False
        entry["gate"] = (
            "device receipt" if control["tool"] == "device" else "vendor response"
        )
    return entry


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Produce a deterministic, evidence-gated QA plan (offline, read-only)."
    )
    parser.add_argument("input", nargs="?", default="-", help="path to the request JSON, or - for stdin")
    parser.add_argument("--pretty", action="store_true", help="indent the JSON output")
    try:
        args = parser.parse_args(argv)
    except SystemExit as exit_signal:
        return 2 if exit_signal.code else 0

    try:
        plan = build(load(args.input))
    except Invalid as error:
        sys.stderr.write("invalid input: %s\n" % error)
        return 2

    json.dump(plan, sys.stdout, indent=2 if args.pretty else None, sort_keys=args.pretty,
              ensure_ascii=True)
    sys.stdout.write("\n")
    return 1 if plan["rejected"] else 0


if __name__ == "__main__":
    sys.exit(main())
