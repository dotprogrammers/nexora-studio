# Studio Publishing

[roles.json](roles.json) defines the Google Play Publisher Agent and App Store Publisher Agent. Both belong to Publishing. Each role has four original skills covering release checks, store disclosures, testing and review, and rollout recovery. Each skill directory contains its instructions and a source record. The MIT license covers the original material here. Linked store documentation and tooling retain their respective terms.

Use the selected role with its assigned skill. Keep the project, build digest, store account, app identity, platform, track, audience, territories, listing revision, timing and requested action together when presenting a decision. If one changes, check whether the existing approval still matches. An upload or test invitation cannot establish permission for public submission. Treat automatic exposure as part of the decision.

The guides use public documentation checked on 2026-12-15. Verify current store requirements and effective account privileges before a real release. Use sanitized evidence and an account alias. Keep keys and reviewer credentials in the approved secure system.

## Offline checks

From the repository root, run `python3 -B harness/extensions/publishing/tests/validate.py`. The tests use only the Python standard library and [synthetic release records](tests/fixtures/releases.json). They read the role and skill files, check the source records and exercise sample decisions for both stores. They do not read local account settings, contact services, sign packages, upload builds or change store state.

The decision examples model selected paths for review and regression testing. A passing fixture cannot authenticate an approver or determine live store eligibility. The host and release owner must verify real permissions and receipts. No publishing client, automated monitoring or production authorization mechanism is included.
