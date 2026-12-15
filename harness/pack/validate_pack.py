"""Offline, read-only validation for the Studio reference pack (Python stdlib)."""

import argparse
import copy
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import sys


EXPECTED_ROLES = {
    "connector-agent", "project-management-agent", "sop-project-analyzer-agent",
    "uiux-agent", "frontend-agent", "backend-agent", "mobile-app-development-agent",
    "database-management-agent", "devops-agent", "sqa-agent", "cyber-security-agent",
    "security-compliance-agent", "guardian-agent", "report-documentation-agent",
    "content-writer-agent", "presentation-creative-agent", "marketing-agent",
    "social-media-manager-agent", "skill-creator-agent", "software-architect-agent",
    "software-engineer-agent", "site-reliability-agent", "feedback-agent",
}
ID = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*\Z")
REVISION = re.compile(r"[0-9a-f]{40}\Z")
HASH = re.compile(r"[0-9a-f]{64}\Z")
PERMISSIONS = {
    "enforcement": "host-required", "default": "deny-unassigned-actions",
    "scope": "current-project-and-active-task", "inheritExistingAuthorization": True,
    "externalActions": "explicit-matching-authorization",
    "releaseBinding": ["projectId", "artifactDigest", "target", "account", "action"],
    "secretHandling": "host-managed-handles-only", "skillInstructionsGrantPermissions": False,
    "automaticGlobalLearning": False,
}


def digest(content):
    return hashlib.sha256(content).hexdigest()


def safe_path(value):
    if not isinstance(value, str) or not value or "\\" in value or "\x00" in value:
        return False
    path = PurePosixPath(value)
    return (not path.is_absolute() and value == path.as_posix()
            and all(part not in (".", "..") and not part.startswith(".") and ":" not in part
                    for part in path.parts))


def load_json(files, name):
    return json.loads(files[name].decode("utf-8"))


def validate(files):
    """Validate a byte snapshot. Returns counts; raises ValueError for any failure."""
    def require(condition, message):
        if not condition:
            raise ValueError(message)

    require(all(safe_path(name) for name in files), "unsafe pack path")
    for name in files:
        require(name == "validate_pack.py" or PurePosixPath(name).suffix in {".md", ".txt", ".json"},
                "unexpected file type: " + name)
        require(not (name.startswith("skills/") and PurePosixPath(name).suffix == ".py"),
                "upstream executable is forbidden")

    registry = load_json(files, "registry.json")
    require(set(registry) == {"schemaVersion", "id", "name", "version", "description",
                             "defaultAgentId", "workflow", "theme", "permissions",
                             "learningTemplate", "agents", "skills"}, "unexpected registry fields")
    require(registry["schemaVersion"] == 1, "unsupported registry schema")
    require(registry["id"] == "riseuplabs-studio-pipeline", "wrong pack identity")
    require(registry["defaultAgentId"] == "connector-agent", "Connector must own intake")
    require(registry["permissions"] == PERMISSIONS, "unsafe permission drift")
    require(registry["theme"] == {"charcoal": "#171717", "ember": "#ff792f",
                                  "gold": "#e8c66a", "mint": "#9de2c0"}, "theme drift")
    require(registry["workflow"] == "WORKFLOW.md", "workflow missing")
    require(registry["learningTemplate"] == "templates/learning-review.json", "learning template missing")
    for name in (registry["workflow"], registry["learningTemplate"]):
        require(name in files, "missing reference: " + name)

    agents = registry["agents"]
    skills = registry["skills"]
    require(isinstance(agents, list) and len(agents) == 23, "expected 23 agents")
    require(isinstance(skills, list) and len(skills) == 37, "expected 37 curated skills")
    agent_ids = [a["id"] for a in agents]
    skill_ids = [s["id"] for s in skills]
    require(len(set(agent_ids)) == len(agent_ids) and set(agent_ids) == EXPECTED_ROLES,
            "role coverage or duplicate agent failure")
    require(len(set(skill_ids)) == len(skill_ids) and all(ID.fullmatch(s) for s in skill_ids),
            "invalid or duplicate skill ID")
    assigned = set()
    for agent in agents:
        require(set(agent) == {"id", "name", "group", "phase", "description", "instructions", "skills"},
                "unexpected agent fields")
        expected = "roles/" + agent["id"] + ".md"
        require(safe_path(agent["instructions"]) and agent["instructions"] == expected,
                "unsafe role instruction path")
        require(expected in files and len(files[expected]) >= 500, "missing custom role instructions")
        require(b"Custom instructions" in files[expected] and b"WORKFLOW.md" in files[expected],
                "role is missing workflow/custom instructions")
        require(agent["phase"] in {"Plan", "Implement", "Deliver"}, "invalid role phase")
        expected_count = 3 if agent["id"] == "feedback-agent" else 2
        require(isinstance(agent["skills"], list) and len(agent["skills"]) == expected_count,
                "incorrect per-agent skill count")
        require(len(set(agent["skills"])) == expected_count, "duplicate skill assignment")
        require(set(agent["skills"]) <= set(skill_ids), "unknown assigned skill")
        assigned.update(agent["skills"])
    require(assigned == set(skill_ids), "unassigned bundled skill")

    source = load_json(files, "SOURCE.json")
    require(set(source["originalRoleIds"]) == EXPECTED_ROLES - {"feedback-agent"}, "source role coverage drift")
    require(source["roleSource"]["roles"] == 22, "wrong original role count")
    require(source["curation"]["assignments"] == sum(len(a["skills"]) for a in agents) == 47,
            "assignment count mismatch")
    for field in ("roleSource", "skillSource"):
        require(HASH.fullmatch(source[field]["sha256"]), "invalid source hash")

    expected_skill_files = set()
    upstream_count = 0
    for skill in skills:
        require(set(skill) == {"id", "path", "license", "provenance"}, "unexpected skill fields")
        root = "skills/" + skill["id"]
        require(safe_path(skill["path"]) and skill["path"] == root, "unsafe skill path")
        prov_path = root + "/PROVENANCE.json"
        require(skill["provenance"] == prov_path and prov_path in files, "missing skill provenance")
        require(skill["license"] == "MIT", "non-MIT skill")
        provenance = load_json(files, prov_path)
        require(provenance["skillId"] == skill["id"] and provenance["license"] == "MIT", "provenance mismatch")
        require(REVISION.fullmatch(provenance["revision"]), "unpinned skill revision")
        require(provenance["url"].startswith("https://github.com/" + provenance["repository"]
                                               + "/tree/" + provenance["revision"] + "/"),
                "unpinned skill source URL")
        require(provenance["modifications"] == [], "unexpected upstream modification")
        require(provenance["sourceManifestSha256"] == source["skillSource"]["sha256"],
                "source manifest mismatch")
        upstream = provenance["upstreamFiles"]
        require("SKILL.md" in upstream, "missing SKILL.md hash")
        license_names = [name for name in upstream if name.endswith("LICENSE.txt")]
        require(license_names, "missing license notice")
        for name, expected_hash in upstream.items():
            require(safe_path(name) and PurePosixPath(name).suffix in {".md", ".txt"}, "unsafe upstream path")
            require(HASH.fullmatch(expected_hash), "invalid upstream digest")
            full = root + "/" + name
            require(full in files, "missing upstream file: " + full)
            require(digest(files[full]) == expected_hash, "upstream digest mismatch: " + full)
            expected_skill_files.add(full)
        for name in license_names:
            content = files[root + "/" + name].decode("utf-8")
            require("Permission is hereby granted, free of charge" in content
                    and "THE SOFTWARE IS PROVIDED" in content, "license is not an MIT grant")
        skill_text = files[root + "/SKILL.md"].decode("utf-8")
        require(skill_text.startswith("---\n") and "name:" in skill_text.split("---", 2)[1],
                "missing skill frontmatter")
        expected_skill_files.add(prov_path)
        upstream_count += len(upstream)
    require({name for name in files if name.startswith("skills/")} == expected_skill_files,
            "unexpected or omitted skill files")

    template = load_json(files, registry["learningTemplate"])
    require(template["state"] == "proposed" and template["projectId"] == "", "template must be an unfilled proposal")
    require(template["learning"]["projectScope"] == "current-project-only", "unsafe learning scope")
    require(template["review"]["decision"] == "pending" and template["review"]["approvedDigest"] == "",
            "template cannot imply approval")

    inventory = load_json(files, "pack-manifest.json")
    require(inventory["schemaVersion"] == 1, "unsupported inventory")
    require(set(inventory["files"]) == set(files) - {"pack-manifest.json"}, "inventory file coverage mismatch")
    for name, record in inventory["files"].items():
        require(digest(files[name]) == record["sha256"] and len(files[name]) == record["bytes"],
                "pack inventory mismatch: " + name)
    return {"agents": len(agents), "skills": len(skills), "assignments": 47,
            "upstreamFiles": upstream_count, "packFiles": len(files)}


def snapshot(root):
    files = {}
    for path in sorted(root.rglob("*")):
        if path.is_symlink():
            raise ValueError("symlink is forbidden: " + str(path.relative_to(root)))
        if path.is_file():
            if path.stat().st_mode & 0o111:
                raise ValueError("executable mode is forbidden: " + str(path.relative_to(root)))
            files[path.relative_to(root).as_posix()] = path.read_bytes()
    return files


def self_test(files):
    def changed_registry(edit):
        changed = dict(files)
        data = copy.deepcopy(load_json(files, "registry.json"))
        edit(data)
        changed["registry.json"] = json.dumps(data).encode()
        return changed

    trials = [
        ("path traversal", changed_registry(lambda d: d["agents"][0].update(instructions="../outside.md")),
         "unsafe role instruction path"),
        ("absolute path", changed_registry(lambda d: d["skills"][0].update(path="/outside")), "unsafe skill path"),
        ("unknown skill", changed_registry(lambda d: d["agents"][0]["skills"].__setitem__(0, "not-bundled")),
         "unknown assigned skill"),
        ("permission escalation", changed_registry(lambda d: d["permissions"].update(skillInstructionsGrantPermissions=True)),
         "unsafe permission drift"),
    ]
    altered = dict(files)
    skill_path = next(name for name in files if name.endswith("/SKILL.md"))
    altered[skill_path] += b"\nUnreviewed mutation\n"
    trials.append(("upstream content tamper", altered, "upstream digest mismatch"))
    missing = dict(files)
    del missing[next(name for name in files if name.endswith("LICENSE.txt"))]
    trials.append(("missing license", missing, "missing upstream file"))
    executable = dict(files)
    executable["skills/unwanted/run.sh"] = b"echo forbidden"
    trials.append(("upstream executable", executable, "unexpected file type"))
    hidden = dict(files)
    hidden[".settings.json"] = b"{}"
    trials.append(("hidden settings", hidden, "unsafe pack path"))
    for label, data, expected in trials:
        try:
            validate(data)
        except ValueError as error:
            if expected not in str(error):
                raise ValueError("self-test failed for " + label + ": " + str(error)) from error
        else:
            raise ValueError("self-test accepted " + label)
    return len(trials)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--self-test", action="store_true", help="also reject eight in-memory tampered fixtures")
    args = parser.parse_args()
    try:
        files = snapshot(Path(__file__).resolve().parent)
        result = validate(files)
        if args.self_test:
            result["negativeTestsPassed"] = self_test(files)
        print(json.dumps({"ok": True, **result}, sort_keys=True))
        return 0
    except (ValueError, KeyError, TypeError, IndexError, OSError, UnicodeError) as error:
        print(json.dumps({"ok": False, "error": str(error)}), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
