---
name: ios-store-preflight
description: Verify an Apple archive, distribution signature, team access, build identity and device coverage before upload.
---

# Check an Apple distribution build

## Tools and inputs

Use an existing Xcode Organizer archive and validation report, a SHA-256 utility for the final upload artifact, public signing metadata, the release manifest and physical-device QA evidence. Consult a cleared App Store Connect record and access summary. Keep private keys, certificates containing private material and provisioning profiles outside the handoff.

## Workflow

1. Match the provider/team and app record, platform, bundle ID, marketing version and build number. Check program standing, applicable agreements and app-specific permissions. Apple permits uploads by Account Holder, Admin, App Manager or Developer. A Developer upload grant alone cannot submit for public review.
2. Verify the intended distribution method, supported Xcode and SDK versions, signing team, valid distribution signing, provisioning and entitlements for the app and each extension. Confirm the archive is eligible for its intended destination. A TestFlight Internal Only build cannot be promoted to external or App Store distribution.
3. Compare the final artifact digest to the tested candidate and preserve the build-to-archive mapping and symbol references. Verify the Organizer validation result. For managed builds without a local artifact, request the trusted build service's immutable artifact record and digest. Do not manufacture a local hash.
4. Match fresh install, upgrade, launch, purchase or login where applicable, permission denial, offline behavior, backgrounding, accessibility and crash checks to the candidate on supported device/OS combinations. Mark simulator-only coverage and devices still untested.

## Approval and failure handling

Prepare the report locally. Require explicit approval for the team, app, platform, build digest, action and TestFlight group or App Store destination before upload or public submission. Check for automatic beta distribution before uploading. A signing, access, build-number or digest mismatch stops the affected operation. Return the exact validation issue to the build owner without changing signing assets or requesting account credentials.

## Evidence

Return the team alias, platform, bundle/version/build tuple, immutable digest, validation result, release eligibility, covered devices, unresolved cases and responsible owner.

## Official references

- [Apple build uploads](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/)
- [Distributing with Xcode](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases)
- [App Store Connect roles](https://developer.apple.com/help/app-store-connect/reference/role-permissions/)
- [Internal-only build restrictions](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/)
