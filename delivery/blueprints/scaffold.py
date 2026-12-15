#!/usr/bin/env python3
"""Create a deterministic, local-only Studio starter archive. Python 3.9+."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import sys
from zipfile import ZIP_STORED, ZipFile, ZipInfo

TEMPLATES = Path(__file__).resolve().parent / "templates"
MAX_INPUT = 65536
NAME = re.compile(r"[a-z][a-z0-9-]{0,39}", re.ASCII)
RESERVED = re.compile(r"(?:con|prn|aux|nul|com[1-9]|lpt[1-9])")
HOSTS = {"linux", "macos", "windows", "containers"}
STACKS = {
    "node": ("Node.js 20+", ("server.js",), "node server.js", "node:22-alpine", ["node", "server.js"]),
    "python": ("Python 3.9+", ("server.py",), "python3 -B server.py", "python:3.12-alpine",
               ["python3", "-B", "server.py"]),
    "php": ("PHP CLI 8.1+", ("router.php",), "php -S 127.0.0.1:@@PORT@@ router.php",
            "php:8.4-cli-alpine", ["php", "-S", "0.0.0.0:8080", "router.php"]),
    "go": ("Go 1.22+", ("main.go",), "go run main.go", "golang:1.24-alpine", ["./service"]),
    "java": ("JDK 17+ with jdk.httpserver", ("Main.java",), "java Main.java",
             "eclipse-temurin:21-jdk", ["java", "Main.java"]),
    "dotnet": (".NET 8 SDK and ASP.NET Core targeting pack", ("Program.cs", "Service.csproj", "NuGet.Config"),
               "dotnet run --project Service.csproj --no-restore", "mcr.microsoft.com/dotnet/sdk:8.0",
               ["dotnet", "out/Service.dll"]),
    "rust": ("Rust 1.70+ with rustc", ("main.rs",), "./service", "rust:1.85-slim", ["./service"]),
    "ruby": ("Ruby with WEBrick 1.9.1 and JSON", ("server.rb",), "ruby server.rb",
             "ruby:3.3-slim", ["ruby", "server.rb"]),
}
BUILD = {
    "go": "go build -o service main.go",
    "java": "javac Main.java",
    "dotnet": "dotnet build Service.csproj",
    "rust": "rustc --edition=2021 main.rs -o service",
    "ruby": "ruby -rwebrick -rjson -e \"puts WEBrick::VERSION\"",
    "php": "php -l router.php",
    "node": "node --check server.js",
    "python": "python3 -B -c \"import server\"",
}
CONTAINER_BUILD = {
    "go": "ENV GOPROXY=off GOTOOLCHAIN=local\nRUN go build -o service main.go",
    "dotnet": "ENV DOTNET_CLI_TELEMETRY_OPTOUT=1\nRUN dotnet build Service.csproj -o out",
    "rust": "RUN rustc --edition=2021 main.rs -o service",
    "ruby": "RUN gem install webrick -v 1.9.1 --no-document",
}


class Invalid(ValueError):
    pass


def require(condition):
    if not condition:
        raise Invalid()


def unique(pairs):
    obj = {}
    for key, value in pairs:
        require(key not in obj)
        obj[key] = value
    return obj


def reject(_):
    raise Invalid()


def names(values, minimum, maximum):
    require(type(values) is list and minimum <= len(values) <= maximum)
    require(all(type(item) is str and NAME.fullmatch(item) for item in values))
    require(len(set(values)) == len(values))
    return values


def normalize(data):
    require(type(data) is dict and set(data) <= {"schema", "targets", "services", "events"})
    require(data.get("schema") == "studio.project/v1")
    targets = names(data.get("targets"), 1, 12)
    raw = data.get("services")
    require(type(raw) is list and 1 <= len(raw) <= 40)
    services, ids = [], set()
    for record in raw:
        require(type(record) is dict and set(record) <= {"id", "stack", "dependsOn", "store", "protocol"})
        name, stack, store = record.get("id"), record.get("stack"), record.get("store", "none")
        require(all(type(v) is str and NAME.fullmatch(v) for v in (name, stack, store)))
        require(not RESERVED.fullmatch(name) and name not in ids)
        protocol = record.get("protocol", "http")
        require(protocol in ("http", "grpc", "worker"))
        dependencies = names(record.get("dependsOn", []), 0, 39)
        require(name not in dependencies)
        ids.add(name)
        services.append(dict(id=name, stack=stack, dependsOn=dependencies, store=store, protocol=protocol))
    require(all(set(s["dependsOn"]) <= ids for s in services))
    edges = data.get("events", [])
    require(type(edges) is list and len(edges) <= 100)
    events, seen = [], set()
    for edge in edges:
        require(type(edge) is dict and set(edge) == {"from", "to", "topic"})
        key = tuple(edge[k] for k in ("from", "to", "topic"))
        require(all(type(v) is str and NAME.fullmatch(v) for v in key))
        require(key[0] != key[1] and key[0] in ids and key[1] in ids and key not in seen)
        seen.add(key)
        events.append(dict(zip(("from", "to", "topic"), key)))
    spec = dict(schema=data["schema"], targets=targets, services=services, events=events)
    waves(spec)  # validate synchronous order independently from event edges
    return spec


def waves(spec):
    done, ordered = set(), []
    while len(done) < len(spec["services"]):
        wave = [s["id"] for s in spec["services"] if s["id"] not in done and set(s["dependsOn"]) <= done]
        require(wave)
        ordered.append(wave)
        done.update(wave)
    return ordered


def event_cycle(spec):
    edges = {s["id"]: [] for s in spec["services"]}
    for edge in spec["events"]:
        edges[edge["from"]].append(edge["to"])
    seen, visiting = set(), set()

    def visit(name):
        if name in visiting:
            return True
        if name in seen:
            return False
        visiting.add(name)
        if any(visit(dep) for dep in edges[name]):
            return True
        visiting.remove(name)
        seen.add(name)
        return False

    return any(visit(name) for name in edges)


def read_spec(path):
    info = path.lstat()
    require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= MAX_INPUT)
    fd = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0)
                 | getattr(os, "O_NONBLOCK", 0))
    with os.fdopen(fd, "rb") as stream:
        require(os.path.samestat(info, os.fstat(fd)))
        raw = stream.read(MAX_INPUT + 1)
    require(len(raw) <= MAX_INPUT)
    return normalize(json.loads(raw.decode("utf-8"), object_pairs_hook=unique,
                                parse_int=reject, parse_float=reject, parse_constant=reject))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def formatted(obj):
    return json.dumps(obj, indent=2) + "\n"


def template(filename, name, port):
    # filename comes only from STACKS or a constant, never a project field.
    return (TEMPLATES / filename).read_text(encoding="utf-8").replace("@@ID@@", name).replace("@@PORT@@", str(port))


def api(name, port):
    def obj(**properties):
        return {"type": "object", "required": list(properties), "properties": properties,
                "additionalProperties": False}

    def ref(kind):
        return {"$ref": "#/components/schemas/" + kind}

    def response(kind, text):
        return {"description": text, "content": {"application/json": {"schema": ref(kind)}}}

    def operation(title, kind, *errors):
        responses = {"200": response(kind, "Success")}
        for code, reason in errors:
            responses[str(code)] = response("Error", reason)
        return {"summary": title, "responses": responses}

    entry = operation("Look up a work item", "WorkItem", (400, "Invalid ID"), (404, "Unknown item"))
    entry["parameters"] = [{"name": "id", "in": "path", "required": True,
                            "schema": {"type": "integer", "minimum": 1, "maximum": 999999999}}]
    estimate = operation("Round minutes up to 15-minute blocks", "Estimate",
                         (400, "Expected 1 to 1440 minutes"), (415, "Expected text/plain"))
    estimate["requestBody"] = {"required": True, "content": {"text/plain": {
        "schema": {"type": "string", "pattern": "^(?:[1-9][0-9]{0,2}|1[0-3][0-9]{2}|14[0-3][0-9]|1440)$"},
        "example": "16"}}}
    schemas = {
        "Status": obj(service={"type": "string", "enum": [name]}, status={"type": "string", "enum": ["ok", "ready"]}),
        "WorkItem": obj(id={"type": "integer", "minimum": 1}, title={"type": "string"},
                        state={"type": "string", "enum": ["open", "done"]}),
        "WorkList": obj(items={"type": "array", "items": ref("WorkItem")}),
        "Estimate": obj(minutes={"type": "integer", "minimum": 1, "maximum": 1440},
                        blocks={"type": "integer", "minimum": 1, "maximum": 96}),
        "Error": obj(error={"type": "string"}),
    }
    return {"openapi": "3.0.3", "info": {"title": name + " local starter", "version": "1.0.0"},
            "servers": [{"url": "http://127.0.0.1:%d" % port}],
            "paths": {"/health": {"get": operation("Process health", "Status")},
                      "/ready": {"get": operation("Local handler readiness", "Status")},
                      "/work-items": {"get": operation("List example work items", "WorkList")},
                      "/work-items/{id}": {"get": entry}, "/estimates": {"post": estimate}},
            "components": {"schemas": schemas}}


def events(spec):
    return {"schema": "studio.events/v1", "mode": "design-only", "cycleReviewRequired": event_cycle(spec),
            "edges": spec["events"], "transport": None,
            "envelope": {"type": "object", "required": ["eventId", "topic", "version", "occurredAt", "payload"],
                         "properties": {"eventId": {"type": "string", "minLength": 1},
                                        "topic": {"type": "string", "pattern": "^[a-z][a-z0-9-]{0,39}$"},
                                        "version": {"type": "integer", "minimum": 1},
                                        "occurredAt": {"type": "string", "format": "date-time"},
                                        "payload": {"type": "object"}}},
            "decisions": ["Select a broker and delivery policy", "Define schemas and version transitions",
                          "Deduplicate by eventId", "Bound retries and define dead-letter handling"]}


def plan(spec):
    services = {s["id"]: s for s in spec["services"]}
    offsets = {name: i for i, name in enumerate(services)}
    available = set()
    rows = []
    for wave in waves(spec):
        for name in wave:
            s = services[name]
            reasons = []
            if not HOSTS.intersection(spec["targets"]):
                reasons.append("No supported server host target was requested.")
            if s["stack"] not in STACKS:
                reasons.append("A custom stack needs an implementation.")
            if s["protocol"] != "http":
                reasons.append("This protocol needs a separate implementation.")
            if not set(s["dependsOn"]) <= available:
                reasons.append("A required synchronous dependency is design-only.")
            if not reasons:
                available.add(name)
            rows.append(dict(id=name, stack=s["stack"], dependsOn=s["dependsOn"], offset=offsets[name],
                             mode="design-only" if reasons else "starter", reasons=reasons))
    return rows


def service_readme(s, row, port):
    name, stack = s["id"], s["stack"]
    lines = ["# " + name, "", "Mode **" + row["mode"] + "**", "",
             "Requested stack " + stack + ", protocol " + s["protocol"] + ", store " + s["store"] + ".",
             "Startup dependencies — " + (", ".join(s["dependsOn"]) or "none") + ".", "",
             "External persistence and event delivery are design work. See the root events.json.", ""]
    if row["mode"] == "design-only":
        lines.extend(row["reasons"] + ["", "No substituted runtime, executable files or verified OS support are included."])
    else:
        runtime, _, start, _, _ = STACKS[stack]
        build = BUILD[stack]
        start = start.replace("@@PORT@@", str(port))
        win = lambda cmd: cmd.replace("python3", "py -3").replace("./service", ".\\service.exe")
        win_build = win(build)
        if stack in ("go", "rust"):
            win_build = win_build.replace("-o service", "-o service.exe")
        lines += ["## Run locally", "", "Use " + runtime + ". The checker requires Python 3.9+.",
                  "From the archive root, start this service and its dependencies, test and stop them with", "",
                  "    python3 -B local.py check --only " + name, "",
                  "Use py -3 instead of python3 on Windows. For manual use from this folder, run the build or syntax check,",
                  "start the server, then run the last command in another terminal. Use Ctrl+C to stop the server.", "",
                  "### Linux and macOS", "", "    " + build, "    " + start, "    python3 -B check_http.py", "",
                  "### Windows PowerShell", "", "    " + win_build, "    " + win(start), "    py -3 -B check_http.py", "",
                  "The default base URL is http://127.0.0.1:%d. See openapi.json for the five routes." % port,
                  "The environment example documents defaults. No dotenv loader is used. PHP CLI uses the address in its command.",
                  "The launcher provides dependency URLs and gates startup on readiness. Handlers use local fixture data only.",
                  "The health and readiness routes describe this process. No database, downstream request or broker is tested.",
                  "Follow the root README for dependency checks and integration. No OS or runtime test is implied by generation."]
        if stack == "ruby":
            lines += ["", "Use an environment with WEBrick 1.9.1 already installed. The Dockerfile installs this pinned gem when built."]
        if stack == "rust":
            lines += ["", "The demonstration HTTP/1.x parser handles one bounded, non-chunked request per connection.",
                      "Replace it with a maintained HTTP server before handling untrusted traffic."]
    return "\n".join(lines) + "\n"


def root_readme(spec, rows, digest):
    lines = ["# Studio service starter", "", "Blueprint SHA-256 " + digest, "",
             "Requested targets — " + ", ".join(spec["targets"]) + ".", "",
             "HTTP services run as local examples. The archive contains no generated native client or cluster deployment.",
             "Every requested target still needs its own build and runtime evidence. Unrecognized targets need custom work.",
             "A design-only service has no code. Required dependents of design-only services are excluded as well.", "",
             "| Wave | Service | Stack | Mode | Default port |", "| --- | --- | --- | --- | --- |"]
    order = {name: i for i, wave in enumerate(waves(spec), 1) for name in wave}
    for row in rows:
        lines.append("| %d | %s | %s | %s | %s |" % (order[row["id"]], row["id"], row["stack"], row["mode"],
                     row["offset"] + 18100 if row["mode"] == "starter" else "—"))
    if any(row["mode"] == "starter" for row in rows):
        lines += ["", "## Local integration", "",
                  "Review generated sources before running. Use a trusted checkout and locally installed runtimes.",
                  "Run from this folder with Python 3.9+ on Linux or macOS. Use py -3 instead of python3 on Windows.", "",
                  "    python3 -B local.py check", "    python3 -B local.py serve", "",
                  "check starts the runnable subset, tests each service on loopback, then stops its child processes.",
                  "For each dependency, the runner fetches its open work items and sends 20 minutes per open item",
                  "to the dependent service's estimate endpoint. It checks the returned 15-minute block count.",
                  "serve keeps them running until Ctrl+C. Use --only SERVICE to include one service and its dependencies.",
                  "Repeat --only for multiple roots. Use --base-port 20100 to move the entire range.",
                  "Ports follow original service order, including reserved slots for designs. See each README for prerequisites.",
                  "The runner never installs packages. It checks readiness before starting dependents and provides DEP_*_URL",
                  "environment values. The demo endpoints do not call one another or authenticate users.", "",
                  "GET /health and /ready report local handler state. GET /work-items lists two fixture records.",
                  "GET /work-items/1 returns one record. POST /estimates accepts a text/plain body containing an integer",
                  "from 1 to 1440 with Content-Length. For example 16 yields two 15-minute blocks. Send no trailing newline.",
                  "The examples are intended for local development. They have no TLS, persistence or production hardening.", "",
                  "## Optional container design", "",
                  "compose.json uses the Compose JSON form. Inspect it with docker compose -f compose.json config.",
                  "A separate operator can build and run with docker compose -f compose.json up --build and stop with",
                  "docker compose -f compose.json down. Builds may fetch base images or the pinned WEBrick gem.",
                  "Compose publishes only loopback ports. Its ordering waits for started containers, while local.py",
                  "also probes readiness. Neither image availability nor container execution has been verified by generation."]
    else:
        lines += ["", "All services require design work. No local launcher or container configuration is included."]
    lines += ["", "## Event and data decisions", "",
              "events.json defines proposed edges and an envelope. Choose transport, persistence, retries, deduplication,",
              "privacy and delivery semantics before integration. Store identifiers are design notes only.",
              "Event cycle detected. Review feedback loops and idempotency." if event_cycle(spec)
              else "No directed event cycle was found.", "",
              "manifest.json lists every other file and its SHA-256. Generation does not run tests or authorize deployment."]
    return "\n".join(lines) + "\n"


def make_files(spec):
    digest = sha(compact(spec))
    rows = plan(spec)
    by_id = {s["id"]: s for s in spec["services"]}
    modes = {r["id"]: r["mode"] for r in rows}
    files = {"blueprint.json": compact(spec), "README.md": root_readme(spec, rows, digest),
             "events.json": formatted(events(spec))}
    compose = {}
    for row in rows:
        name, stack = row["id"], row["stack"]
        s, port = by_id[name], 18100 + row["offset"]
        folder = "services/" + name + "/"
        files[folder + "README.md"] = service_readme(s, row, port)
        if row["mode"] != "starter":
            continue
        _, sources, _, image, cmd = STACKS[stack]
        for filename in sources + ("check_http.py",):
            files[folder + filename] = template(filename, name, port)
        files[folder + "openapi.json"] = formatted(api(name, port))
        env = {"HOST": "127.0.0.1", "PORT": str(port)}
        container_env = {"HOST": "0.0.0.0", "PORT": "8080"}
        for dep in s["dependsOn"]:
            key = "DEP_" + dep.replace("-", "_").upper() + "_URL"
            env[key] = "http://127.0.0.1:%d" % (18100 + list(by_id).index(dep))
            container_env[key] = "http://%s:8080" % dep
        files[folder + ".env.example"] = "".join(k + "=" + v + "\n" for k, v in env.items())
        docker = ["FROM " + image, "WORKDIR /app", "COPY " + " ".join(sources) + " ./"]
        if stack in CONTAINER_BUILD:
            docker.append(CONTAINER_BUILD[stack])
        docker += ["ENV HOST=0.0.0.0 PORT=8080", "EXPOSE 8080", "CMD " + json.dumps(cmd)]
        files[folder + "Dockerfile"] = "\n".join(docker) + "\n"
        compose[name] = {"build": "./services/" + name, "environment": container_env,
                         "ports": ["127.0.0.1:%d:8080" % port]}
        if s["dependsOn"]:
            compose[name]["depends_on"] = {dep: {"condition": "service_started"} for dep in s["dependsOn"]}
    if compose:
        files["compose.json"] = formatted({"services": compose})
        files["local.py"] = template("local.py", "", 0).replace("[]  # @@PLAN@@", formatted(rows).strip())
    files = {path: body if isinstance(body, bytes) else body.encode("utf-8") for path, body in files.items()}
    manifest = {"schema": "studio.starter/v1", "digest": digest,
                "services": [dict(id=s["id"], stack=s["stack"], mode=modes[s["id"]]) for s in spec["services"]],
                "files": {path: sha(files[path]) for path in sorted(files)}}
    files["manifest.json"] = formatted(manifest).encode("utf-8")
    return files


def write_archive(files, output):
    # Exclusive creation keeps an existing output (including a dangling symlink) untouched.
    fd = os.open(output, os.O_CREAT | os.O_EXCL | os.O_RDWR | getattr(os, "O_BINARY", 0), 0o600)
    try:
        with os.fdopen(fd, "w+b") as stream:
            with ZipFile(stream, "w", compression=ZIP_STORED) as archive:
                for name in sorted(files):
                    info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
                    info.create_system = 3
                    info.external_attr = 0o100644 << 16
                    archive.writestr(info, files[name])
            stream.flush()
            os.fsync(stream.fileno())
            with ZipFile(stream) as archive:
                require(archive.namelist() == sorted(files))
                require(all(archive.read(path) == content for path, content in files.items()))
    except BaseException:
        output.unlink()
        raise


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        spec = read_spec(args.input)
        files = make_files(spec)
        write_archive(files, args.output)
    except FileExistsError:
        print("Starter output already exists.", file=sys.stderr)
        return 2
    except (Invalid, UnicodeError, json.JSONDecodeError, RecursionError):
        print("Invalid engineering blueprint.", file=sys.stderr)
        return 2
    except Exception:
        print("Could not create or verify starter archive.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
