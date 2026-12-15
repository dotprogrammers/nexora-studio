# Offline service starter generator

Run from the Studio repository root with Python 3.9 or later. The generator uses the standard library and its adjacent `templates/` directory. Package both together when integrating the queue job.

```sh
python3 -B delivery/blueprints/scaffold.py --input web/public/examples/fieldwork-blueprint.json --output fieldwork-starter.zip
python3 -B delivery/blueprints/scaffold.py --input delivery/blueprints/examples/all-stacks.json --output all-stacks.zip
```

Supply a **new output path** in an existing private, server-controlled directory. Exit 0 means the complete ZIP was written and read back against the expected bytes. Failures return 2 with a short error on stderr. An existing output, including a symlink, is never replaced. The generator does not create a project, access credentials, install anything, run a shell or generated code, start a container, or contact a service.

## Integration contract

The input is the specification alone, as described in [engineering-blueprints.md](../../docs/engineering-blueprints.md). The generator separately enforces the 64 KiB UTF-8 JSON limit, duplicate-key rejection, exact field sets, list bounds, safe identifiers, Windows device-name exclusions, reference integrity and acyclic startup dependencies. It fills optional defaults and preserves the supplied order of targets, services, dependencies and events. A cycle in the independent event graph sets `cycleReviewRequired` and adds a human review note in the archive.

The ZIP contains compact normalized `blueprint.json`, `README.md`, `events.json`, one `services/<id>/README.md` per service, and `manifest.json`. The manifest uses `studio.starter/v1`, with the normalized blueprint SHA-256 as `digest`, ordered `{id, stack, mode}` records and a `files` map covering every file except itself. The digest of the complete ZIP is separate. Sorted entries, fixed timestamps and permissions, UTF-8 LF text and stored ZIP members remove clock and compression-library variation. Output files use exclusive creation and private permissions on POSIX. The queue should serve only successful, current archives and discard private scratch output after interrupted jobs.

## What gets generated

The eight supported HTTP templates are Node.js, Python, PHP, Go, Java, .NET, Rust and Ruby. Each receives source, OpenAPI 3.0.3 JSON, a Python black-box HTTP test, environment placeholders, a Dockerfile and Windows PowerShell plus Linux/macOS build and run instructions. Source filenames, tool commands, Docker images and dependency choices are fixed in the generator. Blueprint fields cannot supply code, packages, file paths or URLs.

An HTTP service needs at least one server host target among `linux`, `windows`, `macos` and `containers`. Unsupported stacks, `grpc`, `worker`, hostless projects and any dependent missing a runnable synchronous prerequisite are design-only. A mixed project keeps its supported server code. Extra targets such as mobile, browser, Kubernetes and custom identifiers remain planning notes. The generator makes no native builds, cluster deployments or target-specific compatibility claims.

Each HTTP example exposes process health and local readiness, a list and detail view of two sample work items, and an estimate endpoint that rounds 1–1440 minutes up to 15-minute blocks. The estimate body is a decimal string sent as `text/plain` with Content-Length. The handlers return JSON with explicit error codes for invalid input, missing work items, unsupported media types and unsupported methods. They use fixture data. There is no production authentication, durable state, TLS termination or production-grade server configuration. The Rust demonstration uses a small single-connection HTTP/1.x parser intended solely for local examples. Ruby needs an installed WEBrick gem.

## Local integration in a generated archive

Review the generated sources first. From the extracted all-stacks example, the following selection needs PHP, Python, Node and Ruby with WEBrick. This command starts the dashboard and its prerequisites, waits for readiness, runs the checks and stops the child processes.

```sh
python3 -B local.py check --only dashboard
```

Use `py -3` on Windows. Omit `--only` to include all generated starters and install the relevant runtimes separately before testing. Repeat `--only` for several roots, use `--base-port 20100` to shift the range or use `serve` for an interactive run until Ctrl+C. The local runner uses loopback addresses, validates requested service names against the generated plan and launches fixed argument arrays without a shell. It excludes design-only services and refuses an explicitly selected design-only root. The plan is embedded at generation time. Changes to the blueprint require a fresh archive.

Each dependency handoff reads open work items from the prerequisite and asks the dependent service to estimate 20 minutes per open item. The driver checks the response. The handlers themselves do not yet make downstream calls. Startup gates use local readiness and expose `DEP_*_URL` variables for later integration. Requested stores and event edges are design notes. The event envelope reserves an event ID, topic, version, timestamp and payload. Broker selection, delivery semantics, retries, dead-letter handling, deduplication and persistence remain implementation work.

The optional `compose.json` describes loopback-only published ports, internal service URLs and container startup order. Compose waits for started containers. Only the local runner probes readiness. Image builds need access to base images and the Ruby Dockerfile also needs the pinned WEBrick gem. No container execution is part of archive generation or the offline tests.

## Verification

```sh
python3 -B -m unittest discover -s delivery/blueprints -p 'test_*.py' -v
python3 -B delivery/blueprints/smoke.py
```

The first command exercises validation and ZIP generation without executing generated code. The second generates only its own fixed synthetic fixture, runs PHP → Python → Node → Ruby in dependency order on temporary loopback ports, checks responses and confirms the listeners closed. It accepts only named runtime selections, never an input file or archive. To test additional installed toolchains on a suitable host, run e.g. `python3 -B delivery/blueprints/smoke.py --stack go --stack java --stack dotnet --stack rust`. No network installation is performed by the script.

See [VERIFICATION.md](VERIFICATION.md) for measured results and untested cases.
