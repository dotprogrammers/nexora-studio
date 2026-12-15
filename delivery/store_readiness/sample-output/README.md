# Review examples

All examples use fictional product `org.example.studiofixture`, version 1.2.0, build 42. The files contain a marker and a placeholder image. No software was signed, transferred, submitted, released or distributed to testers.

| Review | Decision | Evidence |
| --- | --- | --- |
| [Google Play internal upload](google_play.json) | Synthetic pass | The upload selection, binary hash, test receipt, approved listing, screenshot, Data safety declaration and fictional decision agree. Internal distribution would require another decision. |
| [Apple TestFlight internal testing](apple.json) | Synthetic pass | The internal testing selection also has a fictional prior upload receipt. Its scope ends at TestFlight. |
| [Apple App Store production](blocked.json) | Blocked | The TestFlight evidence was reused for a production request one day later. The earlier decision had expired. |

The blocked review lists seven issues. The release and human decision each name the wrong destination and action. The prior event describes an upload to TestFlight, leaving both the required review approval and the App Store destination unmatched. The decision has also expired. The manifest contains no release or files.

The fixture clock is 15 December 2026 at 12:00 UTC for both passing examples and 16 December at 12:00 UTC for the blocked one. The [commands](../README.md) reproduce all three reports.
