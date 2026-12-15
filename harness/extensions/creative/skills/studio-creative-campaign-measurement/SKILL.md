---
name: studio-creative-campaign-measurement
description: "Compute reproducible campaign metrics and attribution caveats from supplied aggregate exports; use for reporting rather than analytics-account access."
---

# Campaign measurement from exports

## Inputs and tools

Export snapshot time, campaign IDs, timezone, date range, attribution window/model, currency, spend, impressions, clicks and conversion counts with definitions.

Required tools: Python standard library or a local spreadsheet, supplied anonymized CSV/JSON exports and a documented metric dictionary.

## Workflow

1. Validate column types and units, normalize campaign IDs and timezone, and identify duplicate export rows using the source's stable keys. Do not add reach across audiences as if it were unique reach.
2. Compute CTR = clicks/impressions, CPC = spend/clicks, conversion rate = conversions/clicks and CPA = spend/conversions only when the stated denominator is valid. Zero denominators produce unavailable values, not zero cost or infinite success.
3. Keep platform-reported conversions separate from analytics/site conversions unless identity and attribution rules explicitly reconcile them. Mark incomplete windows and delayed data as provisional; do not compare a partial day with a full day.
4. Present counts next to rates, compare equivalent windows and propose a decision with uncertainty. Retain the input snapshot and formulas so another reviewer can reproduce the result.

## Evidence and handoff

Aggregate input snapshot/source metadata, rejected-row log, metric formulas and denominators, computed table, attribution/window/currency notes and a recommendation to Social Media Marketing Agent's campaign owner. Include project/task ID, artifact revision, next accountable owner, findings and review state. Use the extension's offline validator to check the corresponding synthetic manifest shape; it does not inspect actual media or grant approval.

## Error handling

Negative counts/spend, mixed currency, duplicate keys, missing definitions or conversions exceeding clicks for a click-only conversion model require reconciliation. Missing data is not proof of no activity; never fill it with invented results.

## Approval boundary

Offline analysis only. No analytics configuration, tracking installation, personal data retrieval or campaign adjustments. Owner approval is required before changing spend, creative or publication based on the report. A skill is guidance, not authority. Follow the current task's tool and file boundaries; explicit authorized scope may be narrower.

## Official references

Reviewed 2026-12-15. Original guidance; references establish platform/accessibility facts, not a license to copy their documentation. Refresh changeable platform specifications before real delivery.

- [Google Analytics data freshness](https://support.google.com/analytics/answer/11198161?hl=en)
- [Google Analytics campaign parameters](https://support.google.com/analytics/answer/10917952?hl=en)
