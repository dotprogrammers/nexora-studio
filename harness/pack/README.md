# Riseup Labs Studio · Pipeline pack

23 project roles, 37 curated MIT skill folders and 47 role-to-skill assignments.
The 22 Pipeline roles keep their source IDs; Feedback Agent is the new role.
Each original role resolves to two skill folders; Feedback resolves to three.
Shared skills live once under `skills/` and are referenced by ID.

Start with [`registry.json`](registry.json), then [`WORKFLOW.md`](WORKFLOW.md).
The registry is declarative data: it has no commands, installation hooks, account
configuration or credential fields. It does not connect accounts or enforce a
sandbox. The application must enforce the declared project and action boundaries.

## Load contract

- Resolve all paths relative to this pack, never the process working directory.
- `agents` contains role IDs, names, group, phase, a brief description, a Markdown
  instruction path and one to three skill IDs. `defaultAgentId` is Connector.
- `skills` contains IDs, folder paths, SPDX license labels and provenance paths.
  Each folder has `SKILL.md`, the original MIT license notice and `PROVENANCE.json`.
- Load workflow first, then the selected role, then only relevant assigned skills.
  Do not eagerly load the entire library or treat skill cross-references as imports.
- The `permissions` section describes the host contract; it cannot grant tools or
  override active authorization. Theme values are charcoal, ember `#ff792f`, gold
  and mint. Use accessible contrast and labels in rendered views.

For example, `feedback-agent` resolves to `roles/feedback-agent.md` and the local
`incident-postmortem-writer`, `bug-reproduction-brief` and
`verification-before-completion` folders. It drafts and routes corrections and
learning proposals; a named reviewer accepts the exact diff before application.

## Provenance and licenses

[`SOURCE.json`](SOURCE.json) records source input hashes and curation boundaries.
Role names/groups/phases were extracted from literal records in the Pipeline
engine without executing it. Role instructions and workflow are newly authored
for Studio. No agent workspace instructions, identity files, personal memory,
credentials, hidden settings or full local configuration were copied.

Only selected manifest-listed Markdown references and license text were imported
from `open_source_skills.json`. Every imported byte was checked against its pinned
SHA-256. Each `PROVENANCE.json` retains the upstream repository, exact revision,
source URL and per-file hashes. Upstream text and copyright/license notices are
unchanged. Use those per-folder notices when redistributing the skill material.

The pack deliberately omits the remaining source skill library and all third-party
scripts/executables. Some upstream documents mention optional tools, related skills,
external links, global settings, posting or deployment. Those examples neither
install dependencies nor authorize access/actions; the workflow and active task
boundaries control their use. Related-skill dependencies are not automatically
loaded. Mobile guidance is React Native oriented and applies only to that stack.
General legal/compliance guidance requires project-specific applicability review.

## Verify locally

From the repository root, using Python 3 and its standard library only:

```sh
python3 harness/pack/validate_pack.py
python3 harness/pack/validate_pack.py --self-test
```

The validator checks role coverage, assignment counts, safe paths, no symlinks,
allowlisted file types, license/provenance hashes and pack content inventory.
Self-tests also prove rejection of path escapes, unknown skills, missing licenses,
altered upstream content and unsafe permission drift. It reads no home settings,
uses no network, executes no upstream code and writes no files.

This pack's checks do not prove the host imports it correctly or enforces its
permissions. Integration still needs a host-specific loader review and live tests
of project isolation, approval binding, connection handles and feedback transitions.
