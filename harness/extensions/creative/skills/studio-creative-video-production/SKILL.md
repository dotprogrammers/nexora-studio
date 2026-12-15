---
name: studio-creative-video-production
description: "Prepare storyboard, export and accessibility evidence for short product videos using existing local tools; use without uploads or external rendering."
---

# Accessible video production handoff

## Inputs and tools

Approved storyboard/script, licensed source clips/music, delivery target and format, frame rate, locale, duration and reviewer.

Required tools: An existing local video editor plus ffprobe/ffmpeg only if already available, and a VTT-aware text editor/player. If unavailable, deliver an edit decision list and export request.

## Workflow

1. Create a shot/voice/onscreen-text timeline and plan accessibility before editing. Specify an explicit local delivery profile; a review copy may use MP4/H.264 with AAC audio, but refresh the target platform's current profile before final export.
2. Preserve source frame rate unless a deliberate conversion is specified. Keep speech intelligible, avoid clipped audio, and inspect crop-safe text on the intended device; report source quality limits instead of enlarging poor footage into a false high-resolution claim.
3. Deliver edited, synchronized captions and a transcript. Describe essential visual information absent from narration through the agreed audio-description treatment; a transcript does not automatically replace audio description at every conformance level.
4. Inspect duration, dimensions, codecs and frame rate; play the full render and compare caption timing against speech and meaningful sounds. Keep captions within duration, nonempty and in chronological order. Hand off master, review copy and sidecars together.

## Evidence and handoff

Storyboard/edit decision list, source/rights manifest, export profile plus metadata report, full-playback review, captions, transcript, audio-description decision and reviewer sign-off. Include project/task ID, artifact revision, next accountable owner, findings and review state. Use the extension's offline validator to check the corresponding synthetic manifest shape; it does not inspect actual media or grant approval.

## Error handling

Missing source, inaudible speech, caption drift/overlap, clipped ends or export mismatch requires correction or an explicit limitation. Never claim generated captions are accurate without review.

## Approval boundary

No recording without consent, external rendering, model calls, media upload or publishing. Exact media revision and destination require owner approval before any external distribution. A skill is guidance, not authority. Follow the current task's tool and file boundaries; explicit authorized scope may be narrower.

## Official references

Reviewed 2026-12-15. Original guidance; references establish platform/accessibility facts, not a license to copy their documentation. Refresh changeable platform specifications before real delivery.

- [YouTube encoding guidance](https://support.google.com/youtube/answer/1722171?hl=en)
- [W3C media planning](https://www.w3.org/WAI/media/av/planning/)
