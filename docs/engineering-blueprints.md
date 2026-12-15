# Engineering blueprints for Studio

This is the integration contract for an optional path in the invite-only pilot. It describes proposed behavior until acceptance tests pass. Ordinary briefs, SOPs, SOWs and PRDs keep their existing path.

## Stack ownership

Two tracks must not be conflated. The Studio platform itself is Laravel + React + PostgreSQL, fixed and internal only: Laravel is the Studio backend described below, not a client-project stack. Client projects delivered to users have no fixed stack — their stack, database and targets come per project from the PRD/SRS blueprint spec, or from an AI model's suggestion accepted by the user, drawn from the 77 stacks and 28 targets in `harness/engineering/catalog.json`. The eight canonical stacks are the starter-supported set today; every other catalog stack/target combination is design-only until archive manifests and runtime receipts exist for it. Never silently substitute another stack (and never fall back to Laravel) for a client project: an unsupported combination stays design-only.

## One project format

The owner can attach a JSON blueprint alongside a normal text brief or source document. The same normalized specification feeds the service map, review gates, starter archive and quality checks. See [the sample](../web/public/examples/fieldwork-blueprint.json).

| Field | Rules |
| --- | --- |
| schema | Required literal `studio.project/v1` |
| targets | Required list of 1–12 unique OS or runtime identifiers |
| services | Required list of 1–40 service objects with unique IDs |
| events | Optional list of up to 100 event edges. Normalize a missing list to an empty list. |

Every identifier, including a custom stack, OS and event topic, uses `^[a-z][a-z0-9-]{0,39}$`. Reject Windows reserved filenames (con, prn, aux, nul, com1–com9 and lpt1–lpt9) as service IDs. No raw commands, files, endpoints, package strings or secrets belong in this format. Reject unexpected fields, non-list collections, duplicate identifiers, self-references, dangling references and dependency cycles. A service's required fields are `id` and `stack`. Its optional `dependsOn` lists unique service IDs (default empty), `store` is a short identifier (default `none`) and `protocol` is one of `http`, `grpc`, `worker` (default `http`). An event edge contains only `from`, `to`, `topic`. Events connect distinct services independently of synchronous startup order. Reject duplicates. Flag event cycles for human review without treating them as startup cycles.

Canonical service stack IDs are `node`, `python`, `php`, `go`, `java`, `dotnet`, `rust` and `ruby`. Common target IDs are `linux`, `windows`, `macos`, `android`, `ios`, `web`, `containers` and `kubernetes`. Allow other valid identifiers, marking them for custom implementation. A known stack is not evidence that an app has been built for any particular OS.

## Planning and the web client

Studio's Laravel backend accepts an optional multipart field named `blueprint`, containing a JSON string up to 64 KiB, on POST /api/projects alongside the existing name and brief or source file. Missing or empty means ordinary project. A malformed field produces a 422 without echoing input. The lead wires validation into project creation and the planning job, stores the result inside encrypted project metadata, and handles submitted revisions. No free-form input should be used as executable code.

Studio's planner exposes `App\Engineering\Blueprint::analyze(array $spec): array`, throwing a Laravel ValidationException on invalid input. Its result goes in `project.meta.blueprint` and has exactly these required keys.

- `spec` holds the normalized fields above. Preserve service order.
- `digest` is the lowercase SHA-256 of the normalized spec encoded as UTF-8 JSON without whitespace. Output keys in order schema, targets, services, events. Service keys are id, stack, dependsOn, store, protocol. Event keys are from, to, topic.
- `waves` is a list of lists of service IDs in dependency-safe build order. Peers in a wave can be built in parallel.
- `warnings` is a list of plain text strings with unresolved decisions.
- `checks` is a list of objects containing `id`, `title`, `detail` and `service` (service ID or null for a project-wide check). This is a checklist. It does not certify execution.

The frontend uses named exports `BlueprintEditor` and `BlueprintPanel` in web/src/Engineering.jsx. The optional editor renders inside the new-project form, uses the hidden string field above, supports safe JSON import/export, and leaves existing source uploads alone. The panel receives `{project, api, refresh}` and reads the above shape. The lead mounts these in main.jsx. No external services are called. The new stack and target directory is loaded from /engineering-catalog.json with fallback when unavailable.

## Source archive

For an approved project, a separate user action generates a starter ZIP from the exact design. It never starts a container, executes project source, contacts a package registry, creates a cloud environment or changes an external account. Approval to prepare a local starter is separate from release approval. The initial eligible stages are `awaiting_harness` and `handoff_review`. Scope approval increments meta.revision, so check the current value. Do not require a paid AI route for a deterministic archive.

- POST /api/projects/{project}/starter accepts `{revision, digest, confirm:true}` as JSON and returns 202 with `{status:"queued"}` or 200 when the same artifact is already ready. Use Studio's existing authenticated api(path,method,body) helper with paths relative to /api. The owner can confirm and request a retry after a failure.
- GET /api/projects/{project}/starter?revision={revision}&digest={digest} downloads the ZIP only when ready, owned and current. Treat missing sessions as 401, other owners as 404 and stale or unapproved requests as 409. Never serve from a public folder.
- Studio's Laravel job records `project.meta.starter` with `status` (queued, running, ready or failed), `revision`, `digest`, and when ready `sha256` and `bytes`. Discard stale jobs and suppress all obsolete download links. The lead clears stale metadata when scope changes. Never store a password, host path or raw subprocess output in metadata. A revision and digest always refer to the server-side record.
- The queue calls `python3 -B delivery/blueprints/scaffold.py --input INPUT.json --output NEW.zip` with only the normalized spec. It uses a private job directory, server-selected paths and a bounded timeout. The CLI requires Python 3.9+ standard library, refuses an existing output or invalid input, and exits zero only for an intact ZIP.
- ZIP entries include `blueprint.json`, `manifest.json`, `README.md`, `services/<id>/README.md` for every service and actual starter code for supported combinations. Manifest keys include `schema:"studio.starter/v1"`, `digest` matching the spec, `services` as a list of `{id,stack,mode}` with mode `starter` or `design-only`, and `files` as a map from safe relative filename to SHA-256 for every file except the manifest itself. Never silently substitute languages. External stores and event transports need explicit implementation and testing.

## Capability directory

The shared machine-readable catalog at harness/engineering/catalog.json has `schema:"studio.catalog/v1"`, `stacks` and `targets` lists. Each item has a unique `id` within its list, `name`, `family`, `checks` (strings), `sources` (HTTPS documentation links). Use the canonical IDs above. The lead projects this file to web/public/engineering-catalog.json. Catalog coverage describes planning and review. The archive manifest and test receipts determine code generation and runtime support.
