---
name: studio-creative-social-campaign-brief
description: "Design measurable social acquisition campaigns and local tracking specifications; use after positioning is approved, without managing accounts or posting."
---

# Social campaign and tracking brief

## Inputs and tools

Marketing Agent's approved positioning, audience/job, destination, objective, channel constraints, consent constraints and budget ceiling.

Required tools: Local spreadsheet/JSON brief, approved audience evidence and a URL parser. Use supplied aggregate analytics exports, not live accounts or customer lists.

## Workflow

1. Specify one audience problem, campaign objective, primary conversion definition, baseline period, target as a hypothesis and accountable owner. Distinguish campaign design from the Marketing Agent's overall market positioning.
2. Map hook → asset → destination → conversion. Give Content Planner a dependency brief; request visual variants from Graphic Designer and video/social derivatives from Content Creator. Social Media Manager retains account-specific scheduling and publishing.
3. Build a local link plan with consistent utm_source, utm_medium and utm_campaign; use utm_content to distinguish creative variants. Preserve existing destination query values and percent-encode safely. Use campaign IDs rather than names/emails or other personal data.
4. Define measurement window, attribution assumptions, spending ceiling, stop condition and needed approvals. Submit the full creative/destination/tracking revision as a draft campaign packet.

## Evidence and handoff

Campaign brief, hypothesis and KPI definitions, destination/link manifest, local query parsing check, audience/consent constraints, spend cap, dependency owners and approval requests. Include project/task ID, artifact revision, next accountable owner, findings and review state. Use the extension's offline validator to check the corresponding synthetic manifest shape; it does not inspect actual media or grant approval.

## Error handling

If the destination is invalid, a claim lacks evidence, the audience requires unavailable consent or a metric lacks a denominator, hold that campaign item. Do not invent baseline performance or substitute a different account/channel.

## Approval boundary

No ad spend, audience uploads, pixels, tracking configuration, outreach or posting. Exact content, account, schedule, tracking and budget changes require explicit approvals from the relevant owners before connected execution. A skill is guidance, not authority. Follow the current task's tool and file boundaries; explicit authorized scope may be narrower.

## Official references

Reviewed 2026-12-15. Original guidance; references establish platform/accessibility facts, not a license to copy their documentation. Refresh changeable platform specifications before real delivery.

- [Google Analytics campaign parameters](https://support.google.com/analytics/answer/10917952?hl=en)
- [Google Analytics data freshness](https://support.google.com/analytics/answer/11198161?hl=en)
