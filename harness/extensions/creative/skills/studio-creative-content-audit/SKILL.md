---
name: studio-creative-content-audit
description: "Audit supplied content inventories for factual freshness, coverage and reuse opportunities; use to propose refresh, consolidate or retire decisions without changing live content."
---

# Content inventory and refresh plan

## Inputs and tools

Stable content IDs/URLs, source revisions, audience/pillar mapping, last review dates, rights status, performance window and accountable owners.

Required tools: Local inventory spreadsheet/JSON, approved content snapshots and supplied aggregate performance exports. Use existing local diff/search tools for duplicate or stale passages.

## Workflow

1. Normalize inventory IDs, source dates and audience/channel coverage; detect duplicate IDs and missing owners. Keep canonical source IDs distinct from derivative IDs to avoid double-counting one story as multiple ideas.
2. Check claims against approved product facts, accessibility alternatives, expired permissions and broken source dependencies. Record each finding with its affected revision and evidence; performance alone does not determine quality.
3. Recommend retain, refresh, consolidate or retire with a reason, owner, effort and priority. A consolidation includes a proposed canonical destination and dependency impact, not an automatic deletion or redirect.
4. Send prioritized refresh briefs to the calendar owner, production requests to creators and disposition decisions to the content owner. Report unverifiable facts as open rather than changing their dates to appear current.

## Evidence and handoff

Versioned inventory, finding/evidence table, duplicate/coverage analysis, proposed dispositions with owners and an ordered refresh backlog. Include project/task ID, artifact revision, next accountable owner, findings and review state. Use the extension's offline validator to check the corresponding synthetic manifest shape; it does not inspect actual media or grant approval.

## Error handling

Missing snapshots, incompatible analytics windows or unknown rights prevent a definitive disposition. Keep those entries in a needs-review queue and avoid inferring zero value from missing analytics.

## Approval boundary

Read-only inventory/local recommendations. No scraping private sites, CMS edits, removals, redirects or external posting. The content owner must approve specific revisions and dispositions before the responsible operator changes a live system. A skill is guidance, not authority. Follow the current task's tool and file boundaries; explicit authorized scope may be narrower.

## Official references

Reviewed 2026-12-15. Original guidance; references establish platform/accessibility facts, not a license to copy their documentation. Refresh changeable platform specifications before real delivery.

- [Google Search people-first content](https://developers.google.com/search/docs/fundamentals/creating-helpful-content)
- [W3C complex image alternatives](https://www.w3.org/WAI/tutorials/images/complex/)
- [Creative Commons license terms](https://creativecommons.org/cc-licenses/)
