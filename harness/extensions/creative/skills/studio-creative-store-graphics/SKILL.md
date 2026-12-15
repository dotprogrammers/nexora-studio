---
name: studio-creative-store-graphics
description: "Prepare truthful, localized Apple App Store screenshots and Google Play feature graphics as a reviewable local asset pack; never upload."
---

# Store screenshots and feature graphics

## Inputs and tools

Target store, app build/version, device family, locale, approved feature list, clean screenshot sources and designated release owner.

Required tools: Existing authorized device capture tooling or supplied clean captures, a local image editor and file metadata inspector. If capture access is unavailable, create a capture request instead of fabricating app UI.

## Workflow

1. Create a store/device/locale matrix and date-stamp the official specification used. Apple accepted screenshot sizes depend on the supported display family; consult its current table rather than inventing one universal iPhone size.
2. For Google Play, prepare the feature graphic at 1024 × 500 pixels as JPEG or 24-bit PNG without alpha. Keep this separate from screenshot slots. Apple screenshots also exclude transparency; choose only dimensions accepted for the named device family.
3. Capture actual approved app behavior with synthetic non-personal data. Preserve feature truthfulness when framing screenshots; do not composite functionality the build does not contain. Keep important messaging visible under likely crops and leave copy editable for localization.
4. Compare each locale's text, wrapping, in-app language and feature order. Inspect dimensions/alpha, image quality, build identity and release claims; send a slot manifest and proofs to the release owner for approval.

## Evidence and handoff

Store slot manifest, device/build/locale capture provenance, current specification URL/date, original captures, editable compositions, dimension/alpha report, localized review proof and release-owner decision. Include project/task ID, artifact revision, next accountable owner, findings and review state. Use the extension's offline validator to check the corresponding synthetic manifest shape; it does not inspect actual media or grant approval.

## Error handling

A missing capture, unsupported size, alpha channel, untranslated copy or mismatched build blocks the affected slot. Correct the source and re-export; never label a mockup as a real app screenshot.

## Approval boundary

No store login, uploads, listing edits or release submission. New claims need the product owner's approval; final distribution needs an exact store/account/revision approval through the responsible publisher. A skill is guidance, not authority. Follow the current task's tool and file boundaries; explicit authorized scope may be narrower.

## Official references

Reviewed 2026-12-15. Original guidance; references establish platform/accessibility facts, not a license to copy their documentation. Refresh changeable platform specifications before real delivery.

- [Google Play preview assets](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en)
- [Apple screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications)
