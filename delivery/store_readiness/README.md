# Offline publisher readiness

The Google Play and Apple publisher agents can use this read-only Python 3.9+ check before asking a person to review a release. It reads local files and writes one JSON review to standard output. It has no store adapter, networking, credential inputs, signing operation, upload or submission command. No installation is required.

**A pass only establishes consistency of supplied local evidence.** Each report marks signing, store status, human identity and test execution as unverified. Every action in `performed` is false. The nested `upload_manifest` is always non-executable. A blocked review omits the release identity and artifact list from that manifest.

## Try the two publisher paths

From the repository root, run these examples against the fixed fixture clock. Both return exit code 0 with `synthetic_pass`. The files in `examples/` contain fictional receipts, a 38-byte text marker in place of an app and a synthetic PNG. The approval is fictional.

```sh
python3 -B delivery/store_readiness/check.py delivery/store_readiness/examples/google_play --store google_play --destination internal --action upload --as-of 2026-12-15T12:00:00Z
python3 -B delivery/store_readiness/check.py delivery/store_readiness/examples/apple --store apple --destination testflight --action internal_testing --as-of 2026-12-15T12:00:00Z
```

The following command intentionally asks for production with the expired TestFlight example. It returns exit code 1 and reports seven issues. No artifact appears in its manifest.

```sh
python3 -B delivery/store_readiness/check.py delivery/store_readiness/examples/apple --store apple --destination app_store --action production --as-of 2026-12-16T12:00:00Z
```

See the saved [Google Play review](sample-output/google_play.json), [TestFlight review](sample-output/apple.json) and [blocked production review](sample-output/blocked.json). The [sample summary](sample-output/README.md) explains their outcomes.

## Select one action

The publisher supplies `--store`, `--destination` and `--action` independently of the input files. The CLI checks that both the release declaration and the human decision match the selection. These are local review stages. They do not model every operation or requirement of the store APIs.

| Requested action | Supported destinations | Prior evidence required |
| --- | --- | --- |
| `upload` | Google Play `internal`, `closed`, `open`, `production`. Apple `testflight`, `app_store` | No prior event. Reviews only the package transfer request. |
| `internal_testing` | Google Play `internal` or Apple `testflight` | An `uploaded` receipt for this binary and destination. |
| `submission` | Google Play `production` or Apple `app_store` | An `uploaded` receipt for this binary and destination. |
| `production` | Google Play `production` or Apple `app_store` | A `review_approved` receipt for this binary and destination. |

Each action requires its own explicit human decision. Selecting the production track for an upload does not authorize release. Closed and open track uploads are supported, while distribution to those testers and external TestFlight testing are outside this policy.

## Evidence bundle

Use a dedicated local directory controlled by the reviewer. Keep any real evidence outside the repository. Do not supply an account export, store credentials, tokens, private keys, contacts or a signing identity. The checker opens only fixed filenames, rejects final-component symlinks and multiple hard links, never follows links in the JSON, and never extracts archives. Use a stable local directory without concurrent writers. The caller controls the directory path and its parent directories.

| Fixed file | Required contents |
| --- | --- |
| `release.json` | Strict schema 1, with `synthetic` set explicitly to true or false. Start from [Google Play](examples/google_play/release.json) or [Apple](examples/apple/release.json). |
| `authorization.json` | A separate human decision record. See the [fictional decision](examples/google_play/authorization.json) for field names. |
| `release.aab` or `release.ipa` | Required for non-synthetic Google Play or Apple checks respectively. The tool streams SHA-256 over the file and checks it against the declaration. Maximum 2 GiB. |
| `fixture.bin` | Accepted only in synthetic mode with the exact example marker. |
| `screenshot-01.png` through `screenshot-12.png` | Include one file per declared screenshot, numbered in array order. Each must be distinct and match its approved digest. |

### Release and evidence fields

- `release` includes the store, destination, action, dotted product ID, version string, build string and lower-case SHA-256 of the binary. Versions use two or three numeric components. Google Play builds use positive integer strings up to 2,100,000,000. Apple builds accept one to three numeric components with a positive first part. This local policy intentionally accepts a subset of possible version formats.
- `tests` contains one to twenty receipt summaries. Each needs a unique `receipt_id`, suite label, exact binary SHA-256, `tested_at` timestamp and `result` equal to `passed`. A failing receipt blocks the entire review.
- `metadata` includes a nonempty title, description, release notes and locale. Each text field has a local limit of 5,000 characters. Locales use a two- or three-letter lowercase language code with an optional uppercase country code, for example `en-US`.
- `screenshots` is a list of one to twelve approved PNG digests. The reader checks PNG structure, CRCs, decoded scanline lengths and filter bytes. Supported PNGs are non-interlaced 8-bit RGB/RGBA up to 12 MiB, at most 8,192 pixels on either side and at most 16 million pixels total. This check does not evaluate visual content or store-specific screenshot sets.
- `privacy` requires the platform form label `data_safety` or `app_privacy` and separate boolean declarations for `collects_data` and `shares_data`. These fields are a review summary. An approved local declaration cannot establish legal compliance or the completeness of a store privacy form.
- Metadata, every screenshot and privacy each require literal boolean `approved: true`, an opaque `review_id` and `approved_at`. For later actions, `prior` needs the event from the table, a receipt ID, matching destination and binary digest, and `recorded_at`. Labels and IDs use 2–64 ASCII letters, digits, underscores, dots or hyphens, starting with a letter or digit.
- Evidence dates use whole-second UTC format such as `2026-12-15T12:00:00Z`. Evidence may be at most 30 days old and cannot be future-dated. The example time override is rejected for every non-synthetic release. Actual reviews use the local UTC clock.
- JSON files are limited to 256 KiB each. Unexpected fields, duplicate keys, floats, non-finite numbers and malformed data block review. Output avoids copying free-form descriptions or input paths.

### Record a human decision

First run the checker without `authorization.json`. It reports the missing decision and the `evidence_sha256` fingerprint. A reviewer can inspect the local evidence and compare its digest with that fingerprint. The fingerprint covers the entire parsed `release.json`, including all test receipts, metadata, privacy and screenshot hashes. It uses SHA-256 over the ASCII bytes of Python `json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)`.

The independent decision must contain the identical `release` object, matching `synthetic` flag and fingerprint, literal `approved: true`, `actor_type` of `human`, an opaque decision ID, approval time and expiration. Approval must follow or coincide with the latest evidence, cannot be future-dated, and expires after at most 24 hours. Expiration is exclusive. These time bounds are local policy choices. Changed evidence, another build, another action or another destination requires a new review.

The tool never generates a human decision. The reviewer or a separately trusted decision system must supply it. A JSON assertion does not authenticate the reviewer, establish that the tests ran, or prove that a previous store operation occurred. Verify those independently before any consequential action. The tool does not consume approvals or prevent replay during their validity window.

## Read the result

| Exit code | Meaning |
| --- | --- |
| 0 | All implemented local checks passed. `synthetic_pass` always identifies fictional evidence. `local_review_pass` identifies non-synthetic mode. Neither grants permission to execute anything. |
| 1 | Blocked by missing, stale, invalid or mismatched evidence. Read each `issues[].field` and `issues[].reason`. |
| 2 | Invalid invocation or an unexpected parsing/read failure. Treat absent output, malformed output and every nonzero exit code as blocked. |

For non-synthetic bundles the checker inspects AAB ZIP member names for the bundle configuration and base manifest. It does not decode the Android protobuf or independently confirm the Android package ID and version from the archive. For IPA files it checks the top-level app's Info.plist bundle ID, short version and build. Both archive checks are limited structural checks. They cannot establish executable integrity, signature validity, platform eligibility or current store status. No real store packages were used to validate this implementation.

## Verify locally

```sh
python3 -B -m unittest discover -s delivery/store_readiness -p 'test_*.py' -v
```

The suite uses temporary fictional inputs, including small ZIPs with test markers for the non-synthetic parsing paths. It compares the fixture results to the saved output, checks that blocked manifests are empty, and tests stale digests, stage changes, revoked or missing approval, invalid screenshots and privacy declarations, and malformed inputs. CLI tests disable socket creation. Python's standard library is the only dependency.
