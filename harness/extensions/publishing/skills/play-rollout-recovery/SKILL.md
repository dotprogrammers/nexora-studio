---
name: play-rollout-recovery
description: Assess staged Android updates, decide when to hold expansion and prepare a corrective release.
---

# Control and recover a Play rollout

## Tools and inputs

Use a version-specific release dashboard, Android vitals, sanitized support and tester reports, the previous stable baseline and the approved incident plan. Obtain the current percentage and countries from the observed release.

## Workflow

1. Determine whether this is a first launch or an update. A first production launch cannot use a staged percentage. For updates, record the intended cohort, approved steps, minimum observations, observation window, stop conditions and decision owner. Do not invent universal thresholds.
2. Compare crashes, ANRs, startup and critical journey failures by build, device and OS against the agreed baseline. Include counts, denominators and dates. If telemetry lags or the sample is too small, keep the current exposure and mark the decision inconclusive.
3. Play staged percentages advance through explicit updates. Check that the proposed expansion, remaining countries and action fit the approval. Countries cannot be removed after a staged rollout begins. Verify the observed percentage and receipt after an authorized change.
4. On a confirmed regression, recommend halting further exposure and route the reproduction to engineering and SQA. Halting leaves affected installs on the problematic version. Prepare a corrected signed bundle with a higher version code and rerun upgrade and regression QA. Resume a halted build only after the concern is resolved and the same artifact remains valid.

## Approval and failure handling

Require explicit approval covering the account, package, build digest, production track, countries, action and percentage for public submission, expansion, halt or resume. Honor already approved incident authority within its bounds. Do not promise a downgrade or assume a fully deployed release has staged controls. If status is ambiguous, hold further changes and reconcile the console with the release owner.

## Evidence

Record the baseline, impact, time window, cohort size, decision, approval reference, observed before/after state and corrective build or unresolved incident owner.

## Official references

- [Staged rollout controls](https://support.google.com/googleplay/android-developer/answer/6346149?hl=en)
- [Android vitals](https://developer.android.com/topic/performance/vitals)
- [Prepare a release](https://support.google.com/googleplay/android-developer/answer/9859348?hl=en)
