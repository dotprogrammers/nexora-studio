# Deployment pipeline planning (deterministic, offline)

Studio can **plan** a deployment — stages, order, gates and required evidence —
before anything is allowed to run. This directory is the planning and
verification layer only. It never deploys, never executes project code, never
contacts a registry or a cloud account, and never fabricates a receipt.

- PHP planner: `api/app/Engineering/DeploymentPlanner.php` —
  `DeploymentPlanner::plan(array $spec, array $policy): array`, pure and bounded.
- Independent checker: `check.py` (this directory) — recomputes the same plan
  from spec + policy and exits 0 only on an exact match.
- Tests: `api/tests/Feature/DeploymentPlanTest.php` and `test_check.py`.

## Inputs

A **spec** is a normalized blueprint (`studio.project/v1`): targets plus
services with `id`, `stack`, `dependsOn`, `store`, `protocol` — the same shape
`App\Engineering\Blueprint::analyze()` consumes and emits. Malformed input is
rejected with a safe `InvalidArgumentException` (no echoed values).

A **policy** is an Admin-owned declaration:

```json
{
  "targets": [
    {"id": "linux", "label": "Linux development", "environment": "development", "enabled": true},
    {"id": "containers", "label": "Container staging", "environment": "staging", "enabled": true},
    {"id": "web", "label": "Web production", "environment": "production", "enabled": true}
  ],
  "require_approval_for_production": true,
  "rollback_enabled": true
}
```

`environment` is one of `development`, `staging`, `production`. Only enabled
policy targets become stages.

## Output

Exactly `{digest, stages, blockers, receipts}`:

- **stages** — one per enabled policy target, ordered
  development → staging → production (then by target ID):
  `{environment, target, label, services, waves, requires_approval,
  artifact_verification, rollback}`. `waves` are dependency-safe build waves
  over `dependsOn` (the same wave algorithm as `Blueprint`), so a wave can be
  built/verified in parallel and later waves wait for earlier ones.
- **artifact_verification** — per service `{service, mode, ready}` where mode
  is `starter` or `design-only`. A service is `starter`-ready only when **all**
  hold: its stack is one of the eight canonical stacks
  (node, python, php, go, java, dotnet, rust, ruby), its protocol is `http`,
  at least one requested target is a supported host (linux, macos, windows,
  containers), and every synchronous dependency is itself starter-ready.
  Everything else — custom stacks, grpc/worker protocols, non-host targets,
  dependents of design-only services — is `design-only` and is **never
  silently substituted** with another stack.
- **blockers** — `{code, service, detail}` entries:
  `design-only-service` (per not-ready service), `no-supported-host-target`,
  `unknown-target` (requested by the spec, absent from the policy),
  `disabled-target` (present in the policy but disabled), and
  `production-approval-policy-missing` (an enabled production stage exists
  while the policy does not require approval). Blockers are advisory in the
  plan — they make the missing prerequisites explicit instead of hiding them.
- **receipts** — `{name, required: true, evidence: "pending"}` for every
  stage's artifact verification and deployment, plus an approval receipt for
  production stages that require approval and a rollback-rehearsal receipt
  when rollback is enabled. Evidence is **always** `pending` at planning time;
  this layer cannot mark anything `passed`.
- **digest** — SHA-256 over canonical JSON binding the normalized spec, the
  policy targets in declaration order, and the unsigned plan (digest slot
  empty). Any edit to a stack, store, protocol, dependency, label,
  environment, enabled flag, or approval/rollback setting changes the digest;
  reordering stages alone does not fake a match because the checker compares
  stages field-by-field too.

## Stage gates and rollback

A stage is executable only when a runner can prove, in order:

1. **Artifact verification** — build the exact starter artifacts for the
   plan digest, verify them against the starter ZIP manifest (per-file
   SHA-256 entries in `manifest.json` from `delivery/blueprints/scaffold.py`),
   and record the manifest digest as evidence. Design-only services have no
   artifact: their stages stay blocked until a real implementation and test
   receipts exist.
2. **Approval** — production stages with `requires_approval` stay locked
   until the release owner approves that exact plan digest + target. Changing
   the build, target, or action requires a new decision.
3. **Deployment** — run on an isolated runner against the Admin-managed
   environment credential for that target; record the runner's receipt.
4. **Rollback rehearsal** — when `rollback_enabled`, rehearse restoring the
   previous artifact (and data snapshot) in isolation before promotion, so
   the rollback path is evidence, not hope. The stage's `rollback` flag is
   the policy value; the rehearsal receipt stays `pending` until rehearsed.

## Receipt evidence rules

- Receipts are created `required: true, evidence: "pending"` by the planner.
- Only an isolated runner completing the real step may replace `pending`
  with a digest-bound receipt; a human approval records who approved which
  plan digest, never a bare "done".
- `check.py` treats a forged `passed`, a reordered wave, a dropped blocker,
  or a wrong digest as a mismatch (exit 1).

## Verifying a plan offline

```bash
python3 delivery/pipeline/check.py \
  --spec web/public/examples/fieldwork-blueprint.json \
  --policy delivery/pipeline/sample-policy.json \
  --plan PLAN.json
# exit 0 only on exact match; exit 1 mismatch; exit 2 invalid input
```

Tests:

```bash
cd api && php vendor/bin/phpunit --filter DeploymentPlanTest
python3 -m unittest discover -s delivery/pipeline -v
```

## Honest boundary — what does not exist yet

Planning is verified; execution is not built. Before any stage can run, the
Admin must provide: isolated build/deploy runners per target, per-environment
credentials managed outside the codebase (never in specs, policies, or plans),
the exact environment/accounts each policy target maps to, and a receipt
store that binds runner output to the plan digest. Until those exist,
receipts stay `pending`, design-only services stay unbuilt, and no stage in
any plan may be read as "deployed". Studio's own platform (Laravel + React +
PostgreSQL) is internal infrastructure and is not a client-project stack; see
`docs/engineering-blueprints.md` ("Stack ownership").
