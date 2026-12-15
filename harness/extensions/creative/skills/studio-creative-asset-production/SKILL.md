---
name: studio-creative-asset-production
description: "Produce editable brand graphics and export specifications from an approved brief; use for original visual assets rather than interface implementation."
---

# Original asset production

## Inputs and tools

Approved message, audience, brand tokens, placement dimensions, locale, delivery directory and source material with ownership evidence.

Required tools: An existing local vector/raster editor, file metadata inspector and contrast checker. Prefer editable SVG for original vector artwork; use the project's approved editor for raster layers. Do not install tools to satisfy a brief.

## Workflow

1. Turn the brief into an asset matrix: stable asset ID, purpose, width/height, file format, color space, scale, safe area, text treatment and maximum file size. Separate print CMYK requirements from web sRGB exports; never silently convert one deliverable into the other.
2. Create an original composition using a grid, optical spacing and a single visual hierarchy. Keep text editable in the master and collect font redistribution/embedding restrictions. Describe any permitted type substitution.
3. Export from the editable master; do not repeatedly resize compressed derivatives. Compare each export at intended display size, check crop/safe areas, inspect actual dimensions and record a checksum. Provide alt text for informative artwork and a text equivalent for complex diagrams.
4. Record reviewable variants with a change note and selected revision. Send the production master and export manifest to Graphic Designer review; request Content Writer review of new factual copy.

## Evidence and handoff

Editable master, export manifest (asset ID/revision, dimensions, format, color space, file path, checksum), rendered review proof, safe-area inspection, rights ledger and accessibility findings. Include project/task ID, artifact revision, next accountable owner, findings and review state. Use the extension's offline validator to check the corresponding synthetic manifest shape; it does not inspect actual media or grant approval.

## Error handling

If a font is unavailable, export does not match its specification, or a source is unlicensed, mark that asset blocked and retain the last valid revision. Do not flatten away required editability or substitute stock imagery without identifying the change.

## Approval boundary

Local preparation only. Obtain approval for a changed brand direction, paid assets, external generation service, upload or publication. This skill supplies production-ready drafts, not permission to distribute them. A skill is guidance, not authority. Follow the current task's tool and file boundaries; explicit authorized scope may be narrower.

## Official references

Reviewed 2026-12-15. Original guidance; references establish platform/accessibility facts, not a license to copy their documentation. Refresh changeable platform specifications before real delivery.

- [W3C complex image alternatives](https://www.w3.org/WAI/tutorials/images/complex/)
- [W3C text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- [Creative Commons license terms](https://creativecommons.org/cc-licenses/)
