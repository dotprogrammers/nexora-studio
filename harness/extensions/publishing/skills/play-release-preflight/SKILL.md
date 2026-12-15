---
name: play-release-preflight
description: Check the exact Google Play bundle, signing identity, permissions and QA evidence before an upload.
---

# Verify a signed Android release candidate

## Tools and inputs

Use the release manifest, existing Android Studio or reviewed bundletool, JDK signature inspection, a SHA-256 utility and the QA report. Use a cleared Play Console access and App integrity record supplied by the authorized operator. Do not request a keystore, signing password or private key.

## Workflow

1. Pair the project's developer account reference and application ID with the intended Play listing. Verify app-scoped access for the intended test or production operation. A testing grant alone cannot publish to production.
2. Hash the final signed AAB and compare its application ID, variant, version name and version code to the release manifest and Play history. Check compatibility with currently served releases and confirm that a new upload uses an unused, increasing code. Detect a debug or unintended flavor before it reaches a track.
3. Use the existing toolchain to inspect the bundle manifest and verify its signature. Compare the public certificate fingerprint to the registered **upload** certificate. With Play App Signing, the certificate on delivered APKs can differ. Check app links and API registrations against the appropriate delivered certificate.
4. Compare the target API and platform requirements with the current console warnings. Run or inspect independently recorded clean-install and upgrade checks on representative devices, including data migration, permission denial, network loss, sign-in, critical flows and crash-free startup. Match the QA digest to this bundle. Add pre-launch diagnostics when the test build has been processed.

## Approval and failure handling

This check produces a local report. Upload, signing-key changes, tester distribution and public submission each require explicit matching approval for the account, app, build digest, action and track. A mismatch, unsigned artifact, unsupported tool, missing privilege or failed critical path blocks the affected action. Send signing discrepancies to the release owner for the approved recovery process. Never create a replacement signing identity as a workaround.

## Evidence

Record the account alias, package, version code, SHA-256, certificate comparison, device/OS matrix, QA outcome, unresolved console warnings and owner. Exclude key material and tester identities.

## Official references

- [Android app signing](https://developer.android.com/studio/publish/app-signing)
- [Play permissions](https://support.google.com/googleplay/android-developer/answer/9844686?hl=en)
- [Pre-launch reports](https://support.google.com/googleplay/android-developer/answer/9844487?hl=en)
- [Android bundletool guide](https://developer.android.com/tools/bundletool)
- [Official bundletool repository](https://github.com/google/bundletool)
