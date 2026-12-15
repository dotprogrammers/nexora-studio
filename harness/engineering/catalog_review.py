"""Offline checks and exact planning lookups. No command generation or live probes."""

import json
from datetime import date
from pathlib import Path
import re
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parent
CANONICAL = {
    "stacks": set("node python php go java dotnet rust ruby".split()),
    "targets": set("linux windows macos android ios web containers kubernetes".split()),
}
IDENTIFIER = re.compile(r"[a-z][a-z0-9-]{0,39}")
FIELDS = {"id", "name", "family", "checks", "sources"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique_keys(pairs):
    obj = {}
    for key, value in pairs:
        require(key not in obj, "duplicate JSON field")
        obj[key] = value
    return obj


def read(path):
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_keys)


def identifier(value):
    return isinstance(value, str) and IDENTIFIER.fullmatch(value) is not None


def prose(value):
    return (isinstance(value, str) and bool(value.strip()) and value.isprintable()
            and not any(s in value for s in ("<", ">", "`", "$(", "&&", "://")))


def documentation(url):
    if not isinstance(url, str) or not url.startswith("https://") or not url.isascii():
        return False
    parts = urlsplit(url)
    return (bool(parts.hostname) and parts.netloc == parts.hostname and "." in parts.hostname
            and not parts.query and not parts.fragment and not any(c.isspace() for c in url)
            and re.fullmatch("[a-z0-9.-]+", parts.hostname) is not None
            and ".." not in parts.path.split("/") and "\\" not in url)


def review(catalog, section, key):
    """Read only a validated catalog. IDs never become paths, commands or package names."""
    if section not in ("stacks", "targets") or not identifier(key):
        return {"status": "invalid", "checks": []}
    for row in catalog[section]:
        if row["id"] == key:
            return {"status": "planning-reference", "checks": list(row["checks"])}
    return {"status": "custom-implementation", "checks": [
        "Identify a responsible maintainer, upstream documentation and intended toolchain.",
        "Specify the actual environment and design a separate build and compatibility test."
    ]}


def catalog_sources(catalog):
    require(type(catalog) is dict and set(catalog) == {"schema", "stacks", "targets"}
            and catalog["schema"] == "studio.catalog/v1", "unexpected catalog shape")
    used = set()
    for section, required in CANONICAL.items():
        rows = catalog[section]
        require(type(rows) is list, "expected a directory list")
        ids = set()
        for row in rows:
            require(type(row) is dict and set(row) == FIELDS, "unexpected item shape")
            require(identifier(row["id"]) and row["id"] not in ids, "duplicate or malformed ID")
            ids.add(row["id"])
            require(prose(row["name"]) and prose(row["family"]), "invalid display text")
            checks = row["checks"]
            require(type(checks) is list and len(checks) >= 2 and all(prose(c) for c in checks)
                    and len(set(checks)) == len(checks), "invalid planning checks")
            urls = row["sources"]
            require(type(urls) is list and urls and all(documentation(u) for u in urls)
                    and len(set(urls)) == len(urls), "invalid HTTPS references")
            used.update(urls)
        require(required <= ids, "missing canonical ID")
    return used


def skill_sources(index, agents):
    require(type(index) is dict and set(index) == {"schema", "skills"}
            and index["schema"] == "studio.engineering-skills/v1"
            and type(index["skills"]) is list, "unexpected skills index")
    ids, used = set(), set()
    root = ROOT / "skills"
    require(not root.is_symlink(), "linked skills root")
    for row in index["skills"]:
        require(type(row) is dict and set(row) == {"id", "agentIds", "path"}, "invalid skill mapping")
        key, owners = row["id"], row["agentIds"]
        require(identifier(key) and key not in ids and key.startswith("engineering-"), "invalid skill ID")
        ids.add(key)
        require(type(owners) is list and owners and all(identifier(a) for a in owners)
                and len(owners) == len(set(owners)) and set(owners) <= agents, "unknown or duplicate agent")
        require(row["path"] == f"skills/{key}/SKILL.md", "invalid skill path")
        folder = root / key
        require(not folder.is_symlink() and folder.is_dir(), "invalid skill folder")
        files = list(folder.iterdir())
        require({p.name for p in files} == {"SKILL.md", "source.json"}
                and all(p.is_file() and not p.is_symlink() and not p.stat().st_mode & 0o111 for p in files),
                "unexpected skill file or executable")
        md = (folder / "SKILL.md").read_text(encoding="utf-8")
        meta = read(folder / "source.json")
        require(set(meta) == {"title", "authored", "license", "reviewedAt", "sources"}
                and meta["authored"] is True and meta["license"] == "MIT" and prose(meta["title"]),
                "invalid skill attribution")
        date.fromisoformat(meta["reviewedAt"])
        require(md.startswith(f"---\nname: {key}\ndescription: ") and "\n# " + meta["title"] + "\n" in md
                and "## Project scope" in md and "## Evidence and handoff" in md,
                "skill document does not match metadata")
        urls = meta["sources"]
        require(type(urls) is list and urls and all(documentation(u) for u in urls)
                and re.findall(r"\]\((https://[^)]+)\)", md) == urls, "skill references disagree")
        used.update(urls)
    require({p.name for p in root.iterdir()} == ids, "skill directory and index disagree")
    return used


def check_provenance(book, used):
    require(set(book) == {"schema", "reviewedAt", "method", "sources"}
            and book["schema"] == "studio.engineering-sources/v1" and book["method"],
            "invalid source index")
    date.fromisoformat(book["reviewedAt"])
    require(set(book["sources"]) == used, "unreviewed or orphaned source")
    for url, entry in book["sources"].items():
        require(set(entry) in ({"title", "kind"}, {"title", "kind", "readableVersion"})
                and isinstance(entry["title"], str) and entry["title"].strip()
                and entry["kind"] in {"upstream repository", "documentation"}, "invalid source record")
        if "readableVersion" in entry:
            alt = entry["readableVersion"]
            require(documentation(alt) and urlsplit(alt).hostname == urlsplit(url).hostname,
                    "source mirror must be on the same documentation host")


def validate():
    catalog, index = read(ROOT / "catalog.json"), read(ROOT / "skills.json")
    agents = {r["id"] for r in read(ROOT.parent / "pack/registry.json")["agents"]}
    used = catalog_sources(catalog) | skill_sources(index, agents)
    check_provenance(read(ROOT / "sources.json"), used)
    return {"stacks": len(catalog["stacks"]), "targets": len(catalog["targets"]),
            "checks": sum(len(item["checks"]) for section in CANONICAL for item in catalog[section]),
            "sources": len(used), "skills": len(index["skills"]),
            "mappedAgents": len({a for row in index["skills"] for a in row["agentIds"]}),
            "scope": "planning-only"}


if __name__ == "__main__":
    print(json.dumps(validate(), sort_keys=True))
