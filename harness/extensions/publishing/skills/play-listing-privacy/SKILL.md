---
name: play-listing-privacy
description: Review localized store content, app access and Android data disclosures against a specific release.
---

# Reconcile the Play listing and Data safety form

## Tools and inputs

Use a listing export, localized screenshots, Android manifest, SDK/dependency inventory, approved privacy policy, a cleared data-flow map and the current Play Console App content questionnaire. Work from redacted copies.

## Workflow

1. Compare every supported locale's title, descriptions, screenshots, icon, support details and release notes with the actual release. Flag unsupported feature claims, stale prices, incidental personal data and screenshots from another variant.
2. Map runtime permissions, SDKs and backend transfers to data types, purpose, collection, sharing, retention, optionality, security and deletion. Ask the privacy owner about missing SDK behavior. Do not infer absence of collection from the manifest alone.
3. Compare that evidence with the public privacy policy, deletion routes when applicable, Data safety answers and all active distributed variants. Document any internal-only testing exemption and reassess before opening another track. Recheck audience, ads, content rating, restricted permissions and other applicable App content declarations.
4. Verify a reviewer can reach gated features using the approved access process. Record only a secure access reference. Review any policy URLs and store previews for the intended locale and audience.

## Approval and failure handling

Return inconsistencies to the named content or privacy owner. Keep unanswered declarations open. Changing live metadata, publishing disclosures or submitting an app publicly requires explicit approval for the account, build, track, action and exact listing revision. An approved binary alone does not authorize a declaration.

## Evidence

Return a locale checklist, versioned disclosure matrix with source and owner per row, missing evidence, affected tracks, revision digest and redacted reviewer-access check.

## Official references

- [Data safety requirements](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)
- [Prepare app content for review](https://support.google.com/googleplay/android-developer/answer/9859455?hl=en)
