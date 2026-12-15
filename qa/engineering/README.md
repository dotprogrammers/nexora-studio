# Blueprint acceptance

Run these commands at the repository root with Python 3.9+ and its standard library. No installation, server, account, credentials, model, package registry or container is needed. Use only synthetic fixtures. The archive checker reads bounded in-memory ZIP entries. It never extracts, imports, builds or runs archived code.

## Independent self-test

```sh
python3 -B qa/engineering/acceptance.py self-test
```

The self-test checks the independent contract oracle, then invokes a synthetic local CLI. The fixture writer creates inert source markers so that packaging tests exercise both manifest modes. Its results establish only that the checker works. A successful generator run must be reported separately.

| Input | Expected evidence |
| --- | --- |
| `web/public/examples/fieldwork-blueprint.json` | Six services. Wave 1 identity and reporting, wave 2 observations and media, wave 3 synchronization, wave 4 field-gateway. Digest `678153751a45d16ba19ae59d112ff41f143b0afc320d8d31e76797936e57d503`. |
| `fixtures/valid/single.json` | Minimal Python service. Missing protocol, store, dependencies and events normalize to HTTP, none and two empty lists. |
| `fixtures/valid/stacks.json` | One independent HTTP service per canonical language. Inspect the mode of each service before claiming generation coverage. |
| `fixtures/valid/event-loop.json` | HTTP, gRPC and worker roles across four stacks. An asynchronous cycle must have a review warning. Two distinct topics between the same pair are valid. Synchronous startup has two waves. |
| `fixtures/valid/custom.json` | Zig, a custom store and FreeBSD alongside Python. The custom service and its synchronous Python dependent both remain design-only. |
| `fixtures/valid/mobile-only.json` | Android, iOS and web without a server host. Neither HTTP service can claim an implemented server target. |
| `fixtures/valid/forty.json` | Forty services in reverse startup order, five peers per wave, eight waves, 100 events and 12 targets. Forward references in input are valid. |

Eight invalid JSON documents are under `fixtures/invalid/`. `scenarios.py` adds malformed JSON, incorrect types, unknown fields, upper limits, duplicate identifiers, missing references, cycles, Windows devices and other boundary cases. Most generated negative cases include all defaults so a normalized-input CLI cannot succeed simply by refusing missing optional fields. `regression.py` changes planner payloads and ZIP contents, including resealed manifests, duplicate names, links, unsafe paths, missing source, invalid modes and hash drift. All tests operate on temporary local files.

## Local generator

```sh
python3 -B qa/engineering/acceptance.py generator
python3 -B qa/engineering/acceptance.py generator --command "python3 -B delivery/blueprints/scaffold.py" --timeout 30 --report qa/artifacts/engineering-generator.json
```

The runner calls a trusted, locally installed generator only. It appends `--input INPUT.json --output NEW.zip` as separate arguments, uses no shell, sends normalized specifications and discards subprocess output. The timeout applies per invocation. A subprocess receives an explicit minimal environment. This runner does not sandbox an arbitrary executable or disable the host's network. Never supply a command from a project, uploaded document or archive.

For every design, the generator must succeed twice and leave identical file names and byte contents, including the manifest. The report also compares whole-ZIP hashes. ZIP timestamp or compression differences are marked by `byte_identical: false` even if all extracted bytes agree. Use the actual ZIP's SHA-256 for a download receipt. An invalid input must fail and leave no output. An existing output sentinel must survive unchanged. Exit 0 denotes a pass, 1 a failed case and 2 invalid arguments. An optional `--report` writes a new JSON file and requires an existing parent directory.

The checker recomputes normalized SHA-256 using the published key order and preserves list order. It compares the actual blueprint, manifest services, schema, digest and every non-manifest file hash. It rejects absolute paths, parent traversal, backslashes, drive syntax, empty, reserved or nonportable components, case collisions, encrypted entries, links and file/directory collisions. QA limits are 32 MiB compressed, 64 MiB expanded, 8 MiB per entry, 4,096 entries and 240 characters per portable ASCII path. These limits bound the local checker. They do not change the API contract.

The current generator profile covers HTTP services in eight canonical languages when a Linux, macOS, Windows or containers host is requested. Unsupported protocols and stacks, missing host targets and synchronous dependents of design-only services must remain design-only. Events never block startup. The independent checker starts with eligible HTTP services and removes each service whose dependencies cannot be built until the eligible set stops changing. Update this policy when the generator explicitly adds capabilities.

Each `starter` requires a nonempty source file in its stated stack. A helper named `check_http.py` cannot satisfy the Python implementation check. A `design-only` service requires an explicit notice in its README and no source in the eight canonical languages. If present, the manifest waves must agree with the graph, Compose must contain exactly the eligible services and dependency edges, and the event design must preserve the edges, cycle flag and unimplemented transport. The receipt records which optional artifacts were checked. File presence cannot prove implementation correctness, protocol behavior, deployment or compatibility with any OS. Require separate clean-build, execution and target-specific receipts before making support claims. External data stores and event transports need independent implementation and testing.

## Planner results and saved ZIPs

```sh
python3 -B qa/engineering/check_planner.py
python3 -B qa/engineering/acceptance.py planner --spec web/public/examples/fieldwork-blueprint.json --result PLAN.json --repeat SECOND-PLAN.json
python3 -B qa/engineering/acceptance.py archive --spec web/public/examples/fieldwork-blueprint.json --zip STARTER.zip
```

The first command is optional and uses local PHP CLI with `-n`. It calls the repository's pure `Blueprint::fromJson` directly twice for each valid synthetic fixture. It does not boot Laravel, load an environment file, access storage or exercise HTTP validation. The Python oracle imports no application code. For a saved response, provide only the synthetic `project.meta.blueprint` object alongside the original input. The oracle checks the exact normalized spec, canonical digest, complete dependency frontiers, an event-cycle warning where needed, custom review decisions and checklist shapes/service references. Peer order is unconstrained on a single run. `--repeat` additionally requires identical ordered wave arrays. The command checks design evidence only.

See [the live-test plan](LIVE_TEST_PLAN.md) for the separately authorized integration steps.
