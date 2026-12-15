"""Independent Studio blueprint oracle. Standard library only. No application imports."""
import hashlib
import json
import re
import stat
import zipfile
from pathlib import Path

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[1]
SAMPLE = ROOT / "web/public/examples/fieldwork-blueprint.json"
SAMPLE_DIGEST = "678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503"
LANGUAGES = {"node": (".js", ".mjs", ".cjs", ".ts"), "python": (".py",), "php": (".php",),
             "go": (".go",), "java": (".java",), "dotnet": (".cs", ".fs", ".vb"),
             "rust": (".rs",), "ruby": (".rb",)}
TARGETS = set("linux windows macos android ios web containers kubernetes".split())
RESERVED = set("con prn aux nul".split()) | {prefix + str(i) for prefix in ("com", "lpt") for i in range(1, 10)}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique_object(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs), "duplicate JSON field")
    return result


def decode(raw):
    if isinstance(raw, bytes):
        raw = raw.decode("utf-8")
    return json.loads(raw, object_pairs_hook=unique_object,
                      parse_constant=lambda _: require(False, "invalid JSON number"))


def encoded(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode("utf-8")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def fields(value, required, optional=()):
    require(isinstance(value, dict) and set(required) <= set(value) <= set(required) | set(optional),
            "missing or unexpected fields")


def identifier(value):
    require(isinstance(value, str) and re.fullmatch(r"[a-z][a-z0-9-]{0,39}", value), "invalid identifier")
    return value


def ids(values, minimum, maximum):
    require(isinstance(values, list) and minimum <= len(values) <= maximum, "invalid identifier list length/type")
    for value in values:
        identifier(value)
    require(len(values) == len(set(values)), "duplicate identifier")
    return list(values)


def waves(services):
    remaining = {s["id"]: set(s["dependsOn"]) for s in services}
    result = []
    while remaining:
        ready = [name for name, deps in remaining.items() if not deps]
        require(ready, "startup dependency cycle")
        result.append(ready)
        for name in ready:
            del remaining[name]
        for deps in remaining.values():
            deps.difference_update(ready)
    return result


def normalize(raw):
    fields(raw, ("schema", "targets", "services"), ("events",))
    require(raw["schema"] == "studio.project/v1", "wrong schema")
    targets = ids(raw["targets"], 1, 12)
    rows = raw["services"]
    require(isinstance(rows, list) and 1 <= len(rows) <= 40, "invalid services collection")
    services = []
    for row in rows:
        fields(row, ("id", "stack"), ("dependsOn", "store", "protocol"))
        name = identifier(row["id"])
        require(name not in RESERVED, "reserved service id")
        protocol = row.get("protocol", "http")
        require(protocol in ("http", "grpc", "worker"), "invalid protocol")
        services.append({"id": name, "stack": identifier(row["stack"]),
                         "dependsOn": ids(row.get("dependsOn", []), 0, 39),
                         "store": identifier(row.get("store", "none")), "protocol": protocol})
    names = set(ids([s["id"] for s in services], 1, 40))
    for row in services:
        require(set(row["dependsOn"]) <= names - {row["id"]}, "missing or self dependency")
    waves(services)
    edges = raw.get("events", [])
    require(isinstance(edges, list) and len(edges) <= 100, "invalid events collection")
    events = []
    seen = set()
    for edge in edges:
        fields(edge, ("from", "to", "topic"))
        values = tuple(identifier(edge[key]) for key in ("from", "to", "topic"))
        a, b, _ = values
        require(a != b and {a, b} <= names and values not in seen, "duplicate, dangling or self event")
        seen.add(values)
        events.append(dict(zip(("from", "to", "topic"), values)))
    return {"schema": raw["schema"], "targets": targets, "services": services, "events": events}


def has_event_cycle(spec):
    # A depth-first check independent from the synchronous dependency layering.
    outgoing = {s["id"]: [] for s in spec["services"]}
    for event in spec["events"]:
        outgoing[event["from"]].append(event["to"])
    seen, stack = set(), set()

    def visit(node):
        if node in stack:
            return True
        if node in seen:
            return False
        seen.add(node)
        stack.add(node)
        if any(visit(child) for child in outgoing[node]):
            return True
        stack.remove(node)
        return False

    return any(visit(node) for node in outgoing)


def validate_waves(actual, expected):
    require(isinstance(actual, list) and len(actual) == len(expected), "wrong number of build waves")
    for group, ready in zip(actual, expected):
        require(set(ids(group, 1, 40)) == set(ready), "build wave differs from dependency frontier")


def plain(value):
    return isinstance(value, str) and bool(value.strip()) and not re.search(r"<[/!a-zA-Z][^>]*>|[\x00-\x08]", value)


def planner(raw, result):
    spec = normalize(raw)
    fields(result, ("spec", "digest", "waves", "warnings", "checks"))
    require(result["spec"] == spec, "planner changed the normalized input, order or defaults")
    require(result["digest"] == sha(encoded(spec)), "planner digest mismatch")
    validate_waves(result["waves"], waves(spec["services"]))
    warnings = result["warnings"]
    require(isinstance(warnings, list) and all(plain(w) for w in warnings), "warnings must be plain text")
    if has_event_cycle(spec):
        require(any(re.search(r"cycl|loop|feedback", w, re.I) for w in warnings), "missing event cycle warning")
    checks = result["checks"]
    require(isinstance(checks, list) and checks, "missing decision checklist")
    names = {s["id"] for s in spec["services"]}
    for check in checks:
        fields(check, ("id", "title", "detail", "service"))
        require(all(plain(check[key]) for key in ("id", "title", "detail")), "empty or unsafe checklist text")
        require(check["service"] is None or (isinstance(check["service"], str) and check["service"] in names),
                "check references missing service")
    custom = {s["stack"] for s in spec["services"]} - set(LANGUAGES) | (set(spec["targets"]) - TARGETS)
    if custom:
        text = " ".join(warnings + [c["title"] + " " + c["detail"] for c in checks])
        require(re.search(r"custom|unsupported|design.only|manual|unknown|unrecognized|bespoke", text, re.I),
                "custom target or stack lacks a review decision")
    return {"digest": result["digest"], "waves": result["waves"], "checks": len(checks),
            "warnings": len(warnings), "event_cycle": has_event_cycle(spec)}


def safe_name(name):
    parts = name.split("/")
    require(len(name) <= 240 and all(re.fullmatch(r"[A-Za-z0-9_.-]+", part)
            and not part.endswith(".") and part.split(".")[0].lower() not in RESERVED for part in parts),
            "unsafe or non-portable ZIP entry name")


def read_zip(path):
    # Never extract a ZIP or interpret a source file. Bound both declared and actual reads.
    require(path.is_file() and not path.is_symlink() and path.stat().st_size <= 32 * 1024**2,
            "missing, linked or oversized archive")
    contents, keys = {}, set()
    with zipfile.ZipFile(path) as archive:
        entries = archive.infolist()
        require(0 < len(entries) <= 4096 and sum(e.file_size for e in entries) <= 64 * 1024**2,
                "excessive archive member count or expanded size")
        for item in entries:
            name = item.filename
            require(item.orig_filename == name and not item.flag_bits & 1, "truncated or encrypted ZIP entry")
            mode = stat.S_IFMT(item.external_attr >> 16)
            require(mode in (0, stat.S_IFDIR if item.is_dir() else stat.S_IFREG), "non-regular ZIP entry")
            clean = name[:-1] if item.is_dir() else name
            safe_name(clean)
            require(clean.lower() not in keys, "duplicate or case-colliding ZIP entry")
            keys.add(clean.lower())
            require(item.file_size <= 8 * 1024**2, "oversized member")
            if item.is_dir():
                require(not item.file_size, "nonempty ZIP directory entry")
                continue
            with archive.open(item) as stream:
                data = stream.read(8 * 1024**2 + 1)
            require(len(data) == item.file_size, "unexpected ZIP member length")
            contents[name] = data
    files = {name.lower() for name in contents}
    for key in keys:
        parts = key.split("/")
        require(not any("/".join(parts[:i]) in files for i in range(1, len(parts))), "file/directory collision")
    return contents


def expected_modes(spec):
    # Current generator profile. A design-only upstream blocks *synchronous*
    # dependents transitively. Event endpoints do not change startup eligibility.
    services = {row["id"]: row for row in spec["services"]}
    capable = set(services) if {"linux", "macos", "windows", "containers"}.intersection(spec["targets"]) else set()
    capable = {name for name in capable if services[name]["stack"] in LANGUAGES
               and services[name]["protocol"] == "http"}
    while True:
        eligible = {name for name in capable if set(services[name]["dependsOn"]) <= capable}
        if eligible == capable:
            return {name: "starter" if name in eligible else "design-only" for name in services}
        capable = eligible


def verify_topology(spec, data, modes):
    ready = {name for name, mode in modes.items() if mode == "starter"}
    if "compose.json" in data:
        compose = decode(data["compose.json"])
        require(isinstance(compose, dict) and isinstance(compose.get("services"), dict) and
                set(compose["services"]) == ready, "compose includes omitted or design-only services")
        for row in spec["services"]:
            name = row["id"]
            if name not in ready:
                continue
            service = compose["services"][name]
            require(isinstance(service, dict), "invalid compose service")
            deps = service.get("depends_on", {})
            require(isinstance(deps, (list, dict)) and set(deps) == set(row["dependsOn"]),
                    "compose startup dependencies differ from blueprint")
    if "events.json" in data:
        events = decode(data["events.json"])
        require(isinstance(events, dict) and events.get("edges") == spec["events"] and
                events.get("mode") == "design-only" and events.get("transport") is None and
                events.get("cycleReviewRequired") is has_event_cycle(spec), "incorrect event design or review flag")


def archive(raw, path):
    spec = normalize(raw)
    data = read_zip(path)
    require({"manifest.json", "blueprint.json", "README.md"} <= set(data), "missing root files")
    require(decode(data["blueprint.json"]) == spec, "archived spec differs from normalized input")
    require(data["README.md"].decode("utf-8").strip(), "empty root documentation")
    manifest = decode(data["manifest.json"])
    require(isinstance(manifest, dict) and manifest.get("schema") == "studio.starter/v1", "invalid manifest schema")
    require(manifest.get("digest") == sha(encoded(spec)), "incorrect manifest digest")
    hashes = {k: sha(v) for k, v in data.items() if k != "manifest.json"}
    require(manifest.get("files") == hashes, "manifest is not an exact hash map of every other file")
    expected = {s["id"]: s for s in spec["services"]}
    rows = manifest.get("services")
    require(isinstance(rows, list) and len(rows) == len(expected), "wrong manifest service count")
    modes = {}
    for row in rows:
        require(isinstance(row, dict) and {"id", "stack", "mode"} <= set(row), "missing service metadata")
        name, stack, mode = row["id"], row["stack"], row["mode"]
        require(isinstance(name, str) and name in expected and name not in modes, "unexpected or duplicate service")
        require(stack == expected[name]["stack"] and mode in ("design-only", "starter"), "wrong stack or mode")
        prefix = "services/" + name + "/"
        readme = data.get(prefix + "README.md", b"").decode("utf-8").strip()
        require(readme, "missing service documentation: " + name)
        files = [key for key in data if key.startswith(prefix)]
        source = [key for key in files if key.lower().endswith(LANGUAGES.get(stack, ()))
                  and not key.endswith("/check_http.py")]
        if mode == "starter":
            require(stack in LANGUAGES and any(data[key].strip() for key in source),
                    "starter lacks source in its declared stack: " + name)
        else:
            require(not any(key.lower().endswith(ext) for exts in LANGUAGES.values() for ext in exts for key in files),
                    "design-only service unexpectedly contains source: " + name)
            require(re.search(r"design[ -]only|no (?:runnable |generated )?(?:code|starter|implementation)|not implemented", readme, re.I),
                    "design-only service lacks an explicit notice: " + name)
        modes[name] = mode
    for name in data:
        if name.startswith("services/"):
            require(name.split("/")[1] in expected, "unexpected service directory")
    require(modes == expected_modes(spec), "service modes differ from HTTP host/dependency coverage")
    verify_topology(spec, data, modes)
    topology = waves(spec["services"])
    if "waves" in manifest:
        validate_waves(manifest["waves"], topology)
    return {"digest": manifest["digest"], "files": len(hashes), "modes": modes, "waves": topology,
            "compose_checked": "compose.json" in data, "events_checked": "events.json" in data,
            "content_sha256": sha(encoded(sorted((k, sha(v)) for k, v in data.items()))),
            "zip_sha256": sha(path.read_bytes())}
