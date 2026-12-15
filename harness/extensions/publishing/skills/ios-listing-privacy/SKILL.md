---
name: ios-listing-privacy
description: Reconcile an Apple product page, privacy labels, SDK behavior, encryption declarations and review access.
---

# Prepare App Store metadata and disclosures

## Tools and inputs

Use the localized App Store Connect product page draft, supported device captures, privacy policy, SDK inventory and privacy manifests, data-flow map, encryption assessment and a redacted review-access checklist. Obtain missing facts from the responsible product, engineering or compliance owner.

## Workflow

1. Compare app name, subtitle, description, release notes, screenshots, age rating, support and privacy URLs, pricing and territory assumptions against the selected platform and build. Check for obsolete features or personal data in screenshots.
2. Map each collected data type to purpose, user linkage and tracking across the app, its extensions, third-party SDKs and all relevant platforms. Compare the owner's answers with the privacy manifests and actual service behavior. A generated privacy report alone cannot establish every disclosure.
3. Record the encryption features used and the owner's export-compliance conclusion. Verify any required documentation or exemption evidence for this build. Route unresolved classification to the qualified owner instead of guessing.
4. Check App Review contact and access instructions, required hardware, test data and backend availability. Use an approved secure channel for access details and keep them out of drafts and evidence. Draft concise reviewer notes that explain how to reach non-obvious features.

## Approval and failure handling

Keep the listing and privacy revision as a draft until the responsible owner clears it. Require explicit matching approval before publishing privacy answers, changing live metadata or submitting publicly for the team, app, platform, build, destination and exact revision. App-level privacy changes can affect more than one version. Hold conflicts and record the affected platforms.

## Evidence

Return the localized content checklist, privacy data map, export decision reference, review-access result, immutable metadata revision, outstanding questions and owners.

## Official references

- [Manage app privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/)
- [App privacy details](https://developer.apple.com/app-store/app-privacy-details/)
- [Export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/)
- [Submission prerequisites](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/)
