# Studio Creative extension

Four additive Studio roles and twelve original workflow skills. This directory is an isolated delivery package; no shared registry, catalog, harness runtime or UI is changed.

## Roles and ownership

| Role | Department | Owned work | Existing role boundary |
| --- | --- | --- | --- |
| Graphic Designer Agent | Creative | Original visual masters, store assets, rights/accessibility review | UI/UX owns interface behavior; Content Writer reviews final prose |
| Social Media Marketing Agent | Growth | Social acquisition briefs, creative experiments, campaign measurement | Marketing owns positioning; Social Media Manager owns account operations |
| Content Creator Agent | Creative | Editorial production packets, accessible video, multimedia derivatives | Content Writer owns final long-form prose; Social Media Manager publishes |
| Content Planner Agent | Growth | Content strategy, dependency-aware production calendars, refresh plans | Marketing defines positioning; Social Media Manager owns live account schedules |

Each role has exactly three extension-specific skills. Read `roles.json` as an **array**. Each object supplies `id`, `name`, `group`, `description`, `steps`, `handoff` and `skills`. Resolve a skill ID to `skills/<id>/SKILL.md`; every skill has adjacent `source.json` metadata.

Role IDs match the assigned role names. All skill IDs use the `studio-creative-` prefix. Integration must check collisions against the destination catalog; `validate_package(path, reserved_ids=...)` supports this without importing or modifying that catalog. This package does not add its roles to the office automatically.

## Provenance

The guidance and local Python helpers were authored for this extension and are MIT licensed; see `LICENSE`. No upstream skill, asset, model, executable or proprietary prose is bundled. In `source.json`, `authored: true` and `license: MIT` describe **this original guidance**. `sourceUrl` is the primary official factual reference, not a claim that its page is MIT licensed or was copied. Additional references appear in each skill.

Official reference checks are recorded in [references/official-sources.md](references/official-sources.md). Links are references only; none are fetched by the scripts. Platform constraints can change and require a fresh review before real production or submission.

## Offline execution

Use Python 3.9+ with its standard library and local IANA timezone data. No dependency installation, network, credentials, connected apps or model calls are required. Run from the repository root:

```sh
PYTHONDONTWRITEBYTECODE=1 python3 harness/extensions/creative/validate.py
PYTHONDONTWRITEBYTECODE=1 python3 harness/extensions/creative/validate.py --fixture harness/extensions/creative/fixtures/valid-workflows.json
PYTHONDONTWRITEBYTECODE=1 python3 harness/extensions/creative/tests/test_validation.py
```

The deliberately invalid fixture returns exit code **1**, with twelve actionable findings:

```sh
PYTHONDONTWRITEBYTECODE=1 python3 harness/extensions/creative/validate.py --fixture harness/extensions/creative/fixtures/invalid-workflows.json
```

The validator and test script also have executable shebangs. They do not start media tools, browse URLs or perform external mutations. Test-created copies live temporarily inside this directory's `tests/` folder and are removed on completion; bytecode generation is disabled in the documented commands.

## Synthetic evidence contract

`fixtures/valid-workflows.json` contains one declared-output case for each of the twelve workflows. `fixtures/invalid-workflows.json` contains a corresponding failure for each, plus an `expectedError` value used by tests. All people, projects, dates, metrics and destinations are synthetic; `example.invalid` is a non-production example domain.

A case identifies `artifactId`, `skill`, positive integer `revision`, `status`, local `destination`, `synthetic: true`, `connectedOperation: false` and a workflow-specific `payload`. States are draft, held and approved-for-handoff. The last requires an approval declaration matching revision and destination with a named reviewer. These fixture declarations are not authenticated approvals and can never authorize external execution.

| Workflow | Positive evidence checked | Representative rejected case |
| --- | --- | --- |
| Asset production | Editable master, specified export dimensions, web profile, alternative and rights declarations | Wrong export size |
| Store graphics | Google Play feature profile or declared Apple device-size matrix, build/locale identity | Wrong size, alpha, wrong build |
| Rights/accessibility | Known component terms, attribution, contrast and text equivalents | NC/ND conflict, missing credit, poor contrast |
| Social campaign | Parseable HTTPS destination, complete unique UTM values, KPI/cap/stop condition | Missing UTM or personal-data query |
| Measurement | Reproducible CTR/CPC/conversion rate/CPA from comparable aggregate rows | Mixed currency, negative spend, duplicates |
| Experiments | Unique variants, full allocation, one changed factor, metric and stopping/sample plan | 99% allocation or uncontrolled comparison |
| Editorial package | Claim evidence or explicit holds, storyboard, copy reviewer, accessibility plan | Unsupported claim marked ready |
| Video production | Declared export profile, timeline, captions/transcript, essential visual description | Caption overlap/out-of-range or frame-rate drift |
| Social repurposing | Approved source and current derivative revisions with preserved context | Stale source revision |
| Content strategy | Evidence/hypothesis distinction and feasible effort | Over-capacity plan or unsourced observed need |
| Calendar | Offset/timezone agreement, ordering, acyclic dependencies and daily capacity | DST gap, cycle, late review or overload |
| Content audit | Unique IDs, evidence, owners, controlled dispositions and canonical targets | Self-consolidation or unclear rights marked cleared |

## Limits and manual completion

Tests verify metadata invariants and deterministic calculations, not the execution quality of a language model or a connected tool. They do not prove an image's actual dimensions, visual quality, license validity, factual truth, caption synchronization, statistical significance or authenticated owner consent. Apple accepted sizes are declared per target in fixtures rather than encoded as a timeless device table. Rights checks cover a deliberate subset of licenses; other licenses require review.

For real use, the assigned specialist must inspect editable sources and actual exports, compare build/capture provenance, review source claims and permissions, measure actual contrast, play the complete video, and obtain the required reviewers' decisions. Attach that evidence to the handoff. When tools or permissions are missing, deliver a blocked item and the exact capture/export/review request rather than inventing a successful result.

External posting, uploads, account changes, ad spend, tracking installation, customer contact and live scheduler/CMS changes require explicit action authorization for the exact revision and destination through the responsible operator. Nothing in this extension expands the current task's scope.
