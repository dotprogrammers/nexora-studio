---
name: ios-rollout-recovery
description: Plan a manual or phased App Store release, evaluate monitoring evidence and coordinate a corrected version.
---

# Manage Apple release timing and recovery

## Tools and inputs

Use a cleared App Store Connect status and availability snapshot, release-owner decision, App Analytics or Xcode Organizer diagnostics, symbolicated crash groups, support trends and a baseline for the prior build. Confirm the approved territories, platform and timing.

## Workflow

1. Record whether the version is first release or update. Check the effective setting for manual release, automatic release after review or an earliest release time. If manual, verify Pending Developer Release for the intended platform. A passed review alone does not prove the version is available.
2. For an eligible update, Apple's phased option spreads automatic updates over seven days. Anyone eligible can still download manually at any time. Do not use phasing to promise a private cohort or geographic exclusion. Inspect the actual day and remaining pause allowance.
3. Compare crash and hang rates, startup, key transactions and customer reports to the prior build by OS and device. Attach the observation interval and sample size. With insufficient or delayed telemetry, report uncertainty and flag any upcoming automatic expansion to the release owner.
4. When agreed stop conditions are met, escalate immediately and recommend an authorized pause. Apple allows a cumulative 30 days of pauses. Pausing does not undo installations or block manual downloads. Record remaining time and a named owner for the next decision. A release to all immediately increases exposure.
5. For a shipped regression, Apple does not offer reverting to a previous version. Coordinate a corrected new version and build, test the upgrade from affected versions, repeat review and check recovery after release. Keep the incident open until confirmed by evidence.

## Approval and failure handling

Require explicit approval covering the team, app, platform, build digest, App Store destination, territories, action, timing and exposure before public submission, release, pause, resume or release to all. Respect an active incident authorization only within its scope. On exhausted pause allowance, mismatched status or conflicting plans, escalate to the owner and avoid guessing at another control.

## Evidence

Return the current release status, approved schedule and observed availability, baseline and impact, pause history, action receipt if executed, corrective version and remaining incident owner.

## Official references

- [Phased version updates](https://developer.apple.com/help/app-store-connect/update-your-app/release-a-version-update-in-phases/)
- [Release options](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/select-an-app-store-version-release-option/)
- [Corrective versions](https://developer.apple.com/help/app-store-connect/update-your-app/create-a-new-version/)
- [Shipping app diagnostics](https://developer.apple.com/documentation/xcode/analyzing-the-performance-of-your-shipping-app)
