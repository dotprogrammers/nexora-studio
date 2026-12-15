---
name: ios-testflight-review
description: Separate Apple build processing, internal and external beta testing, review submission and rejection handling.
---

# Coordinate TestFlight and App Review

## Tools and inputs

Use the approved archive manifest, existing Xcode Organizer or Transporter upload record, App Store Connect build status, TestFlight group settings, test notes, privacy revision, QA results and release-owner decision. Use redacted exports for offline planning.

## Workflow

1. Confirm the team, bundle ID, platform, version, build, digest and destination. Check whether the intended group automatically receives new builds. If an upload would distribute to an unapproved group, stop and route the setting or scope decision to its owner.
2. After an authorized upload, reconcile the delivery receipt with the exact processed build. A transport success may still be processing or invalid. Check duplicate build numbers, export compliance, warnings and build expiry. Verify status before any retry.
3. For internal testing, confirm eligible team members and the named group. For external testing, exclude Internal Only builds, review test information and the invitation method, and check the beta review decision. The first external build requires TestFlight review. Subsequent builds may also require review. Never treat a public invitation link as a private group.
4. Summarize beta failures and evidence, then verify the exact processed build selected for the intended App Store version. Confirm the required metadata, release mode and entire submission set. Adding an item to a draft and submitting the set for public App Review are separate actions. Confirm an Account Holder, Admin or App Manager has the needed access.
5. Track waiting, in review, rejected or accepted states independently of the later release. Map a rejection to the cited issue and reproduce it. A metadata-only issue may allow the same build. A binary correction needs a new build and renewed QA. Draft a concise response with cleared evidence.

## Approval and failure handling

Require explicit approval for the exact team, app, platform, build digest, action, TestFlight group or App Store destination, submission contents and timing. Approve upload, invitations, public links, reviewer replies, public submission and release within their respective scopes. If automatic publication is selected, confirm authorization for that exposure before submission. Never use beta approval as public authorization. Hold an expired build, uncertain receipt or changed submission.

## Evidence

Record the processed build reference, tester group alias, beta approval and QA summary, selected submission revision, review decision, redacted correction log and next owner. Mark planned operations as unexecuted.

## Official references

- [TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)
- [Internal groups](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/)
- [External testers](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/)
- [Choose a build](https://developer.apple.com/help/app-store-connect/manage-builds/choose-a-build-to-submit/)
- [Submit to App Review](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/)
- [Reply to App Review](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/reply-to-app-review-messages/)
