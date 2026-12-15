---
name: studio-creative-editorial-calendar
description: "Build a timezone-aware production calendar with review gates and capacity constraints; use for cross-channel planning, not live scheduling."
---

# Dependency-aware editorial calendar

## Inputs and tools

Approved strategy, brief IDs, channel/locale matrix, production/review owners, asset dependencies, capacity and intended publication windows.

Required tools: Local CSV/JSON/spreadsheet calendar and timezone-aware date tooling. Use IANA timezones rather than ambiguous abbreviations.

## Workflow

1. Give each item a stable ID, brief/source revision, format/channel/locale, production owner, reviewer, asset dependencies and desired publication time with IANA timezone and explicit UTC offset.
2. Work backward from publication: source readiness → draft → asset production → factual/rights/accessibility review → owner approval → publisher handoff. Model dependencies explicitly and reject cycles.
3. Check owner capacity and review lead time. Keep approval pending until the actual approved revision is recorded. A draft calendar may contain pending items, but they must be marked held rather than ready to publish.
4. Export a readable calendar and dependency list. If source, asset or approval changes, propagate holds to dependent items and send a change note to their owners. Give Social Media Manager only cleared candidate slots for account-level scheduling.

## Evidence and handoff

Calendar with timezone/UTC timestamps, dependency graph, capacity/lead-time findings, revision-specific approval records and held-item report with accountable owners. Include project/task ID, artifact revision, next accountable owner, findings and review state. Use the extension's offline validator to check the corresponding synthetic manifest shape; it does not inspect actual media or grant approval.

## Error handling

Reject nonexistent local times, ambiguous daylight-saving times without a matching offset, dependency cycles and publication before reviews. Missing assets/approval hold downstream items; never silently move a live schedule.

## Approval boundary

No scheduler/account writes, invitations or posting. The owner approves exact item revision, destination and time; the publisher separately executes and records the real receipt. A skill is guidance, not authority. Follow the current task's tool and file boundaries; explicit authorized scope may be narrower.

## Official references

Reviewed 2026-12-15. Original guidance; references establish platform/accessibility facts, not a license to copy their documentation. Refresh changeable platform specifications before real delivery.

- [Python IANA timezone support](https://docs.python.org/3/library/zoneinfo.html)
- [W3C media planning](https://www.w3.org/WAI/media/av/planning/)
- [Google Search people-first content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content)
