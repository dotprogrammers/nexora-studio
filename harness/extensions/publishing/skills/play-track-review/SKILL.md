---
name: play-track-review
description: Choose a Play track, check production eligibility and reconcile upload and review states without accidental publication.
---

# Plan Google Play testing and submission

## Tools and inputs

Use a sanitized Play Console Dashboard, Testing, Publishing overview and release record, the signed AAB manifest, QA verdict, listing revision and owner decision. This is a planning guide. Use any connected console only through an authorized operator.

## Workflow

1. Select internal testing for trusted early checks, a named closed track for invited cohorts, open testing for public opt-in, or production for general availability. Verify country coverage, group reference and tester eligibility. Treat an open test as public exposure. Internal app sharing is distinct from a test-track release.
2. Check Dashboard eligibility. For personal developer accounts created after 13 November 2023, Google's current rule requires at least 12 closed-test participants continuously opted in for the preceding 14 days before applying for production access. Recheck the current rule, record aggregate continuity and feedback, then verify actual production access. Elapsed time alone grants no access.
3. Before upload, reconcile the selected account, package, AAB digest, version code, track, countries, tester group and release notes. Check for an existing processed artifact or draft. After an authorized upload, record its processing result, resolve blocking errors and inspect warnings. Reuse the existing artifact when promoting the same build to an approved new destination.
4. Review every queued change in Publishing overview. Distinguish draft, pending review, in review, rejected, ready to publish and actually available. With standard publishing, review approval can make changes live automatically. Managed publishing is unavailable for the first launch and does not hold every kind of change. Check the effective behavior for this release.

## Approval and failure handling

Require explicit action-specific approval tied to the account, app, build digest, track, audience, countries, metadata revision and timing. Upload permission does not cover tester invitations or public submission. If submitting can publish automatically, include explicit public-release authorization before submission. Hold unrelated queued changes. On rejection, map the issue to a policy or binary owner and review the corrected revision again. After an ambiguous response, check the existing release and status before retrying.

## Evidence

Return the eligibility decision, track/group reference, cleared test summary, approved action and exposure, processing or review receipt if available, change-set revision, observed status, open issues and next owner.

## Official references

- [Play test tracks](https://support.google.com/googleplay/android-developer/answer/9845334?hl=en)
- [Personal account testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
- [Prepare and roll out releases](https://support.google.com/googleplay/android-developer/answer/9859348?hl=en)
- [Review and publishing controls](https://support.google.com/googleplay/android-developer/answer/9859654?hl=en)
