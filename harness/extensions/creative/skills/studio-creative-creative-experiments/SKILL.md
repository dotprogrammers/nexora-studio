---
name: studio-creative-creative-experiments
description: "Plan and assess controlled creative comparisons with a predefined metric and stopping rule; use before testing campaign variants."
---

# Creative experiment design

## Inputs and tools

Campaign hypothesis, baseline source, available audience/traffic, two approved asset revisions, budget/consent limits and an experiment owner.

Required tools: Local experiment table and aggregate exports; use an existing statistics tool only when available and the chosen method can be explained and reproduced.

## Workflow

1. State the hypothesis and one intentional difference between variants. Fix destination, audience definition, measurement window and primary metric; list unavoidable confounders rather than hiding them.
2. Predefine assignment method, planned sample/duration, cost cap, guardrail metric and stop conditions. If reliable baseline or power assumptions are unavailable, label the run exploratory and define what it can learn.
3. Assign unique revision/utm_content IDs and an even allocation unless a different split is justified. Check that allocation totals 100% and that every variant resolves to an approved local asset.
4. Evaluate only comparable windows using counts as well as rates. Record early stops, missing exposure and allocation imbalance. Report inconclusive when evidence is insufficient; a higher observed percentage alone is not a proven winner.

## Evidence and handoff

Versioned experiment plan, controlled-variable list, split table, asset IDs, metric/guardrails, duration/sample rationale, approval state and a reproducible analysis plan or result. Include project/task ID, artifact revision, next accountable owner, findings and review state. Use the extension's offline validator to check the corresponding synthetic manifest shape; it does not inspect actual media or grant approval.

## Error handling

Stop at planning if allocation is invalid, variants change multiple uncontrolled factors, tracking differs or sample assumptions are absent. Do not repeatedly peek and declare a winner without an appropriate predefined method.

## Approval boundary

No experiments are launched, traffic allocated, accounts changed or money spent by this skill. The campaign owner must approve exact variants, targeting, schedule, tracking and cap before the publisher or ad operator executes. A skill is guidance, not authority. Follow the current task's tool and file boundaries; explicit authorized scope may be narrower.

## Official references

Reviewed 2026-12-15. Original guidance; references establish platform/accessibility facts, not a license to copy their documentation. Refresh changeable platform specifications before real delivery.

- [Google Analytics campaign parameters](https://support.google.com/analytics/answer/10917952?hl=en)
- [Google Analytics data freshness](https://support.google.com/analytics/answer/11198161?hl=en)
