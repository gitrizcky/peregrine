# Visual QA report — KanbanKita promotional video

**Status: PASS, with one minor pacing note.** No unresolved Critical or Major visual defects were found in the inspected final-render samples.

Video: `renders/final-promo-30s.mp4`  
SHA-256: `05ca1394fd9971d6bc73e492cec177c73b0eaee1c23378fbfc95182eae8784ad`  
Inspector: `/root/visual_qa`, actual image inspection through `tools.view_image`  
Inspection time: 2026-11-06T09:51:39.805649+07:00

## Actual inspection performed

All **48** frames in `frames/manifest.json` were visually inspected through twelve four-frame contact sheets (`/tmp/qa-sheet-00.jpg` through `/tmp/qa-sheet-11.jpg`). Frames **75, 149, 307, 479, 652, 817 and 899** were additionally opened as full-resolution PNGs. The final MP4 hash and every sampled PNG hash were checked against the manifest before this report was written.

Inspected frame numbers:

`0, 1, 8, 15, 37, 60, 67, 74, 75, 76, 83, 90, 149, 210, 217, 224, 225, 226, 233, 240, 307, 375, 382, 389, 390, 391, 398, 405, 479, 555, 562, 569, 570, 571, 578, 585, 652, 720, 727, 734, 735, 736, 743, 750, 817, 885, 892, 899`

The sample set covers the opening, every scene center, frames before and after scene boundaries, entry/exit intervals and final CTA. The review used actual rendered images; it was not a source-only review.

## Results

- Primary Indonesian headlines are readable during their settled holds; no clipped headline or essential content overlap was observed.
- Panels and key content stay within the portrait composition. The forecast caveat is close to the panel’s lower edge but remains fully visible at native resolution.
- The authentic board bridge is captioned “Screenshot asli · data demo.” Recreated Schedule and Reports panels carry “UI ILUSTRATIF · DATA DEMO.” Forecast and partial-history context remain visible.
- The final “Mulai dengan tim Anda” CTA and `kanbankita.my.id/register` URL are legible and remain visible through frame 899.
- Colors, typography, card treatment and scene hierarchy are consistent across the inspected samples.
- No black or visibly corrupted sampled frame was observed. The separate current-hash technical report records successful full decoding and no blackdetect intervals.

## Findings

| ID | Severity / status | Scene and frames | Observation | Cause and action |
| --- | --- | --- | --- | --- |
| MINOR-01 | Minor / open, nonblocking | S03 `[225,240)`, S04 `[390,405)`, S05 `[570,585)` | Brief mostly empty entry beats occur while headline and panel reveals start. Section labels and the brand remain visible. | Staggered entrances begin after the previous scene fades. Optional future polish: retain a connecting outgoing element or reveal the next panel earlier. No release-blocking corruption or missing scene was found. |

Boundary evidence for MINOR-01: frames 225, 226, 233, 240, 390, 391, 398, 405, 570, 571, 578 and 585. No remediation render was required because the finding is minor.

## Scope and limits

This is a vision review of sampled rendered frames and transition neighborhoods. It does not claim continuous real-time playback or subjective audio listening. Audio encoding/presence is covered separately by technical inspection. Named custom-agent selection and actual model routing remain unverified; the QA work executed through the generic role-instruction delegation.
