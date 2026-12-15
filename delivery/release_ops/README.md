# Release-operations evidence layer

Four read-only Python 3.9+ tools that turn release claims into checkable records.
They run offline against files you supply. They never sign, notarize, upload,
install, contact a provider or store, read a credential or write to an
existing file. Nothing here declares a release ready: each tool emits evidence
a person can review, and the gaps that stay open until real credentials exist
stay open on purpose.

Run everything from the repository root. No installation is required.

| Tool | Question it answers | Exit 0 | Exit 1 | Exit 2 |
| --- | --- | --- | --- | --- |
| `reconcile.py` | Do the runs we recorded agree with the billing we were sent? | Every succeeded run reconciles exactly and no double count is present | A succeeded run mismatched or is missing a receipt, or a retry/parallel/orphan double count was found | Bad arguments, unreadable or malformed input |
| `qa_plan.py` | For this project, which checks apply and which need real evidence? | Plan produced | Plan produced but rejected: unknown stack or target named | Bad arguments or malformed input |
| `lesson.py` | May this lesson be offered to other projects? | `promotable: true` | Not promotable, with named blockers | Bad arguments or malformed input |
| `device_matrix.py` | Which declared targets have usable runtime, signing and notarization evidence? | Every target ready | At least one target blocked | Bad arguments or malformed input |

Every output is JSON on stdout and carries `"mode": "offline_review"` and
`"connected": false`. Diagnostics go to stderr and never include a secret.

```sh
python3 -B delivery/release_ops/reconcile.py \
  --evidence delivery/release_ops/fixtures/reconcile-clean.evidence.json \
  --receipts delivery/release_ops/fixtures/reconcile-clean.receipts.json
python3 -B delivery/release_ops/qa_plan.py delivery/release_ops/fixtures/qa_plan-mobile.json
python3 -B delivery/release_ops/lesson.py \
  --proposal delivery/release_ops/fixtures/lesson-proposal.json \
  --review delivery/release_ops/fixtures/lesson-review-approve.json
python3 -B delivery/release_ops/device_matrix.py delivery/release_ops/fixtures/device-ready.json
python3 -m unittest discover -s delivery/release_ops -p 'test_*.py'
```

## reconcile.py — usage and billing

`--evidence` takes `{"runs": [...]}`; each run needs `id`, `provider`, `model`,
`tokens_in`, `tokens_out`, `cost_usd`, `started_at`, `ended_at`, `retries`,
`parallel_key` and `status` (`succeeded` or `failed`). `--receipts` takes
`{"lines": [...]}` with `run_id`, `tokens_in`, `tokens_out` and `cost_usd`.

For each run the report carries `verdict` (`matched`, `mismatch`,
`missing_receipt`, or `not_required_failed`), the declared figures, the receipt
totals, and a per-field `differences` list with the delta. Totals are reported
twice: `evidence_succeeded_only` and `receipts_succeeded_only`. Failed runs are
excluded from the reconciliation rule because a failed attempt has no expected
charge; if a failed run was billed anyway it appears in `advisories` so a
reviewer sees it without the exit rule changing.

Three double-count shapes are detected:

- `retry` — two identical receipt lines for one run, or receipts totalling an
  exact `retries + 1` multiple of the recorded attempt, which means one attempt
  was billed repeatedly instead of several attempts being recorded.
- `parallel` — runs sharing a `parallel_key` whose receipt lines are identical,
  which means one billed result was attributed to every member of the fan-out.
- `orphan_receipt` — receipt lines referencing a run the evidence never
  declared.

Cost comparison uses an absolute tolerance of `1e-6` USD; token counts must
match exactly. `reconciled` is true only when no run blocks and no double count
is present.

**This proves internal agreement, not a charge.** A provider invoice, a gateway
export and a credit balance are separate artifacts that only become the
authority once an Admin enters them for a real account.

## qa_plan.py — deterministic, evidence-gated plan

Input is `{project, stack, targets, controls}`. `stack` is a
space/comma-separated list of stack ids; `targets` and `controls` are lists of
kebab-case ids. Output is `{checks, stages}` plus derived summary fields.
`stages` is always `plan, build, test, device, store, release`, and `checks` is
sorted by stage then control with a contiguous `order`.

Each check carries `id` (`<target>:<control>`), `control`, `title`, `target`,
`stage`, `tool` (`offline`, `device`, `store`), `evidence_required`, `blocking`
and `status`. `status` is `runnable_offline` for work the project can do
locally and `evidence_gated` for work needing a device or a vendor. Checks in
`NEVER_SELF_CERTIFIED` also carry `self_certifiable: false` and the `gate` that
must open them.

The same input always produces byte-identical output, and `summary.passed` is
always `0`: a plan is not a result. Unknown stack or target ids do not abort
the plan — they are listed in `unknowns`, keep every generic control in scope,
and make the tool exit 1 so a caller notices.

The bundled control catalog holds 26 original entries covering scope, data
classification, threat modelling, dependency and SBOM pinning, licence
inventory, secret scanning, reproducible builds, unit/integration suites,
migration rehearsal, accessibility, performance budgets, offline behaviour,
on-device execution, signature verification, notarization acceptance,
crash-free baselines, store metadata, privacy declarations, test-track upload,
vendor review, rollout, rollback, monitoring and recorded approval. The
guidance is ours; these public documents describe the underlying obligations:

- OWASP ASVS (verification requirements) — <https://owasp.org/www-project-application-security-verification-standard/>
- NIST SP 800-218, Secure Software Development Framework — <https://csrc.nist.gov/pubs/sp/800/218/final>
- NTIA minimum elements for an SBOM — <https://www.ntia.gov/report/2021/minimum-elements-software-bill-materials-sbom>
- OWASP CycloneDX specification — <https://cyclonedx.org/specification/overview/>
- SLSA build provenance — <https://slsa.dev/spec/v1.0/provenance>
- WCAG 2.2 quick reference — <https://www.w3.org/WAI/WCAG22/quickref/>
- Core Web Vitals thresholds — <https://web.dev/articles/vitals>
- Google Play release and track guidance — <https://support.google.com/googleplay/android-developer/answer/9859348>
- Google Play data safety — <https://support.google.com/googleplay/android-developer/answer/10787469>
- Apple App Store review guidelines — <https://developer.apple.com/app-store/review/guidelines/>
- Apple TestFlight overview — <https://developer.apple.com/testflight/>
- Apple notarization — <https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution>
- Android app signing — <https://developer.android.com/studio/publish/app-signing>
- Microsoft Authenticode signing — <https://learn.microsoft.com/windows/win32/seccrypto/signed-code>

## lesson.py — proposal packets only

`--proposal` takes `{title, content, source_project}`. `--review` is optional
and takes `{reviewer, decision, at, fingerprint?, note?}`. The tool computes a
SHA256 over the normalised title, content and source project, so whitespace
edits do not invalidate a review while any wording change does.

A lesson is promotable only when a review exists, its `decision` is `approve`,
its `fingerprint` matches the current text, the reviewer is not the source
project, the review is not older than 365 days, the title and content are within
size limits and no credential-like pattern is found. Blockers are named, never
summarised into a single "failed".

Credential-like content is matched against private-key blocks, AWS, GitHub,
Slack, Google and `sk-` style keys, JWTs, `Authorization` headers, URLs with
inline passwords, and `password: …` / `token = …` style assignments. Matches
are reported by category with the value redacted. Packets that fail any gate
are emitted with `withheld_content: true` and no body, so a blocked proposal
cannot leak into a review tool by accident.

The output is a packet: `applied` is always `false`, `applies_to` is always
empty, and `requires_project_owner_action` is `true`. Promotion here means
"ready to be offered", never "installed in another project". A receiving
project must opt in and review it again on its own terms.

## device_matrix.py — one verdict per target

Input is `{artifacts, requirements, receipts}`. Each artifact names
`platform`, `os`, `arch`, `kind` and `sha256`; the kind must be valid for the
platform (`aab`/`apk` for Android, `ipa`/`xcarchive` for iOS, `dmg`/`pkg`/`app`/
`zip` for macOS, `exe`/`msi`/`msix` for Windows, `appimage`/`deb`/`rpm`/`tar`
for Linux). Each requirement names `target`, `platform`, `os`, `arch` and the
evidence `slots` it needs — `runtime`, `signing` and, for macOS only,
`notarization`.

A slot is satisfied only by a receipt that names the same target, uses the
required record kind (`runtime_session`, `signature_report`,
`notarization_outcome`), carries its own `evidence_sha256`, and references an
`artifact_sha256` that is an artifact of that exact target. A written claim, an
`assertion` record, a receipt without an evidence digest, or a receipt pointing
at another platform's binary leaves the slot in `missing` with the reason
spelled out. Each target therefore reports `ready` or `blocked`.

Windows and Linux still ask for a signing slot, satisfied by an Authenticode
report or a published package checksum/signature respectively — the difference
between a vendor-verified signature and a self-published checksum is recorded in
`signing_requirement`, not hidden.

## Tests

`test_release_ops.py` runs 51 unittest cases: 34 behavioural cases across the
four tools, plus contract tests that assert no tool imports a network module,
reads the environment, spawns a subprocess, or modifies its input files. Each
behavioural area covers both directions — a clean case that exits 0 and a
tampered case that exits 1 or 2 — so a check that always passes would fail the
suite. Fixtures are synthetic: invented providers (`synthetic-inference`,
`synthetic-vision`), invented accounts, invented digests, invented reviewers.

```sh
python3 -m unittest discover -s delivery/release_ops -p 'test_*.py'
```

## What this cannot establish

Store review outcomes, notarization decisions, device runtime behaviour,
provider charges and signed-artifact validity can only come from the vendor,
the device or the account holder. No file in this directory is evidence of any
of those, and none of these tools attempts to produce them. See
[`qa/release-readiness.md`](../../qa/release-readiness.md) for the per-gap
checklist of what a real credential or a real device would unblock.
