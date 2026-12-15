# Release readiness — what each gap needs, and what cannot be self-certified

The six progress gaps below are open because they need something this
repository cannot produce on its own: a store account, real device hardware, a
provider invoice, or an independent human review. The
[release-operations tools](../delivery/release_ops/README.md) make each gap
*closable on the day the evidence arrives* — each one converts supplied
evidence into a reviewable verdict and refuses to invent the rest.

**Nothing in this repository can close these gaps by declaration.** A green
row in this table means evidence exists and was checked; it never means a tool
decided the product was good.

## What can never be self-certified

| Item | Why | Who can produce it |
| --- | --- | --- |
| Store review outcome | The vendor reviews the binary and listing; only their console reports the decision | Google Play / App Store reviewer through the vendor console |
| Notarization acceptance | Apple's service returns the ticket; a local `codesign` run is not the same thing | Apple notary service |
| Device runtime behaviour | Rendering, GPU, input, battery and crash behaviour depend on real hardware | A person running the artifact on that device |
| Signature validity by the platform | A signature file can be produced locally but only the platform verifies it against its trust roots | `apksigner`/Play App Signing report, `codesign`+Gatekeeper, `signtool verify` |
| Provider charges and token counts | Billing is the provider's record of the account, not ours | Provider invoice, usage export or gateway receipt |
| Model quality or hours saved | A claim about output quality needs human judgement on real work | An independent reviewer with named samples |

## Per-gap closure checklist

### 1. Google Play / App Store releases

| Step | Evidence that closes it | Tool that checks it |
| --- | --- | --- |
| Internal build uploaded to a test track | Track receipt naming the uploaded build digest and the tester group | `device_matrix.py` `test-track-upload` slot via `reconcile`-style receipt, plus `qa_plan.py` `test-track-upload` | 
| Listing metadata complete and within length rules | Console-exported listing draft checked against each field limit | `qa_plan.py` `store-metadata` (offline) |
| Privacy declaration matches the data inventory | Data safety / privacy answer sheet reconciled line by line with the field inventory | `qa_plan.py` `privacy-declaration` (offline) |
| Vendor review passed for this build | Review status returned by the vendor **for that digest** | `qa_plan.py` `store-review` — `self_certifiable: false` |
| Controlled rollout with halt criteria | Percentage ladder, halt thresholds and the metric each threshold reads | `qa_plan.py` `rollout-plan`, `rollback-plan` (offline) |

**Admin credentials that unblock the remaining rows:** a Google Play developer
account with the app already created, and an App Store Connect account with the
app record and a paid Apple Developer membership. The service-account JSON or
API key stays in the Admin settings screen; these tools never read it.

Unblocks: uploads, track promotion, TestFlight distribution and review
submission. It does **not** unblock the review decision — only the vendor can
report that.

### 2. Android / iOS / desktop apps

| Step | Evidence that closes it | Tool |
| --- | --- | --- |
| Per-target runtime session | Session record naming hardware, OS build and the installed artifact digest | `device_matrix.py` `runtime` slot (`runtime_session`) |
| Platform-verified signature | Signature report for the same digest that was installed | `device_matrix.py` `signing` slot (`signature_report`) |
| macOS notarization | Notarization identifier plus a first launch from a quarantined copy | `device_matrix.py` `notarization` slot (`notarization_outcome`) |
| Offline and recovery behaviour | Capture from the real device showing offline state and recovery after reconnect | `qa_plan.py` `offline-behaviour` |
| Crash-free baseline | Sample from a real session with duration and build identifier | `qa_plan.py` `crash-free-baseline` |

**What unblocks it:** signing identities held by the Admin (Android upload key
or Play App Signing enrollment, Apple distribution certificate plus provisioning
profile, Windows Authenticode certificate, Linux package key) and access to at
least one physical device per declared target. A simulator or emulator run is
recorded as a simulator run, not as device evidence.

### 3. Stacks & OSes

| Step | Evidence that closes it | Tool |
| --- | --- | --- |
| Which controls apply to this stack/target mix | A generated plan naming every applicable check | `qa_plan.py` with the real stack and target ids |
| Reproducible build from a clean checkout | Two artifact digests from separate clean builds that match | `qa_plan.py` `reproducible-build` (offline) |
| Pinned dependency graph and SBOM | Lockfile digest and SBOM file with its own digest | `qa_plan.py` `dependency-lockfile`, `sbom` (offline) |
| Unit and integration evidence per stack | Runner output tied to the commit digest | `qa_plan.py` `unit-suite`, `integration-suite` (offline) |

**What unblocks it:** only local work — this gap closes by actually running the
suites on each declared stack. The plan tells you which checks are outstanding;
it does not run them. Unknown stack ids are reported rather than guessed, so add
the stack to `qa_plan.py`'s `STACKS` map when a new one is adopted.

### 4. Independent QA & compliance

| Step | Evidence that closes it | Tool |
| --- | --- | --- |
| Secret scan of the build | Scanner output for the exact commit, zero confirmed findings or named exceptions | `qa_plan.py` `secret-scan` (offline) |
| Licence inventory | Licence table with attribution text and reviewed exceptions | `qa_plan.py` `license-inventory` (offline) |
| Accessibility pass on primary flows | Rule-by-rule report with engine version and remaining manual checks | `qa_plan.py` `accessibility-check` (offline) |
| Performance budget | Measured timings against stated budgets with the device profile | `qa_plan.py` `performance-budget` (offline) |
| Recorded approval for this exact build | Approval naming reviewer, artifact digest and destination track | `qa_plan.py` `release-approval` (offline) |

**Independence is the requirement, not the paperwork.** An approval signed by
the same person who wrote the change is not independent review.
`lesson.py` enforces this for lessons (a reviewer equal to the source project is
blocked); apply the same rule to release approvals.

### 5. Skill discovery & learning

| Step | Evidence that closes it | Tool |
| --- | --- | --- |
| A lesson is written from real work | Proposal with title, content and source project | `lesson.py --proposal` |
| A second person reviewed it | Review record with reviewer, decision and fingerprint | `lesson.py --review` |
| The review still matches the text | Matching SHA256 fingerprint; any wording change invalidates it | `lesson.py` blocker `review_stale` |
| No credentials leaked into the lesson | Credential-pattern scan with redacted findings | `lesson.py` blocker `credential_like_content` |
| A receiving project adopts it | That project's own review and an explicit opt-in | Outside these tools by design |

**What unblocks it:** a named reviewer who is not the author, and a decision.
The tool emits a proposal packet with `applied: false` and `applies_to: []`.
Promotion means "ready to offer", never "installed".

### 6. Provider tokens & work hours

| Step | Evidence that closes it | Tool |
| --- | --- | --- |
| Recorded runs with token counts and cost | Evidence JSON with one entry per run and its status | `reconcile.py --evidence` |
| Provider-side billing lines | Receipt JSON with one line per billed event | `reconcile.py --receipts` |
| Agreement between the two | Every succeeded run `matched` and `reconciled: true` | `reconcile.py` exit 0 |
| No retry or fan-out inflation | No `retry`, `parallel` or `orphan_receipt` findings | `reconcile.py` `double_count` |
| Hours attributed to real work | Human timesheet or delivery record — not derivable from token counts | Manual record |

**What unblocks it:** an Admin-entered provider export or gateway receipt for a
real account, and a human timesheet for hours. Token counts are a proxy for
cost, never a measure of hours saved. `reconcile.py` proves the two documents we
hold agree; it does not prove the provider charged the account.

## Reading the results honestly

- A `reconciled: true` report means the run log and the receipt file agree. If
  both came from the same script, it proves nothing about billing.
- `ready` from `device_matrix.py` means a receipt with a matching digest exists
  for every declared slot. It does not mean the build is good.
- A `qa_plan.py` plan is a work list. `summary.passed` is always `0`.
- A `promotable: true` lesson is offerable, not applied, and not endorsed for
  any other project's context.

## Verification commands

```sh
python3 -m unittest discover -s delivery/release_ops -p 'test_*.py'
python3 -B delivery/release_ops/qa_plan.py delivery/release_ops/fixtures/qa_plan-mobile.json
python3 -B delivery/release_ops/device_matrix.py delivery/release_ops/fixtures/device-ready.json
```

`device_matrix.py` on the ready fixture exits `1` on purpose: one target is
fully evidenced and two are correctly still blocked, which is the honest state
of a project that has shipped to one platform only.
