---
name: studio-creative-rights-accessibility
description: "Review provenance, permitted reuse and accessible alternatives for supplied graphics; use before handing media to a publisher."
---

# Asset rights and accessibility review

## Inputs and tools

Asset files and revisions, intended commercial use/modifications, creator/source/license records, intended placement and accessibility target.

Required tools: Local rights ledger, supplied license texts/receipts, an existing contrast checker and screen-size proofs. Read public official license documentation when authorized; do not download executable asset packs.

## Workflow

1. Build a per-component ledger for images, icons, fonts, music, logos and recognizable people: creator, original source, license/version, permitted use, modification restrictions, attribution and release evidence. Record original authorship separately from third-party components.
2. Check the exact terms against the proposed use. NonCommercial material needs compatible use or separate permission; sharing adapted NoDerivatives material is not cleared by an ordinary crop/export review. Escalate unresolved ShareAlike compatibility. A public GitHub repository is not proof that its assets have reuse permission; inspect the asset's applicable license.
3. Review informative alt text and provide a longer text explanation for data-rich charts. Use shape/labels alongside color. Measure text contrast: WCAG's usual minimum is 4.5:1, with a 3:1 threshold for qualifying large text; record font size/weight and actual adjacent colors.
4. Classify each finding as cleared, needs revision or rights hold. Ask the rights owner/reviewer to resolve uncertain permissions; send designers an exact component/revision fix list.

## Evidence and handoff

Component-level provenance ledger with license references, attribution draft, contrast measurements, alt/long descriptions, release evidence where applicable and a signed-off exceptions list. Include project/task ID, artifact revision, next accountable owner, findings and review state. Use the extension's offline validator to check the corresponding synthetic manifest shape; it does not inspect actual media or grant approval.

## Error handling

Unknown license, missing attribution, incompatible use or absent release stays on hold. A numeric contrast pass alone does not prove overall accessibility; retain manual legibility and meaning checks.

## Approval boundary

Review only; no legal clearance claims, purchases, relicensing or public redistribution. Obtain owner approval for substitutions and external posting; unresolved rights cannot be approved away by a generic publishing instruction. A skill is guidance, not authority. Follow the current task's tool and file boundaries; explicit authorized scope may be narrower.

## Official references

Reviewed 2026-12-15. Original guidance; references establish platform/accessibility facts, not a license to copy their documentation. Refresh changeable platform specifications before real delivery.

- [Creative Commons license terms](https://creativecommons.org/cc-licenses/)
- [GitHub repository licensing](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)
- [W3C complex image alternatives](https://www.w3.org/WAI/tutorials/images/complex/)
- [W3C text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
