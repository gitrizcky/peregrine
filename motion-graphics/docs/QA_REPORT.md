# QA Report - KanbanKita promo video (Visual QA, 2026-11-07)

Video: `renders/final-promo-30s.mp4` (re-rendered after fix Q-01). ffprobe: h264, 1080x1920, 30 fps, 900 frames decoded, pix_fmt `yuvj420p` (full range, see Q-04).
Method: frames extracted from the rendered MP4 with `npx remotion ffmpeg` (inside `motion-graphics/src`) and opened as images. About 90 frames sampled: every 15 frames from 0 to 899, plus the boundaries 89/90/91, 209/210/211, 359/360/361, 449/450/451, 569/570/571, 689/690/691, 779/780/781, extra frames in each transition (e.g. 75, 85, 95, 105, 220, 225, 345 to 366, 370, 375, 405, 420, 435, 575, 770, 773, 776, 785), and the requested frames 289, 328, 899. Checked against `storyboard.json`, `STORYBOARD.md`, `ANIMATION_SPEC.md`, `COPYWRITING.md`.
Note: the earlier `docs/VISUAL_QA_REPORT.md` describes a different video (scenes, CTA URL and copy do not match this storyboard) and is stale; this report supersedes it.

## Findings

| ID | Severity | Frame(s) | Description | Status |
|---|---|---|---|---|
| Q-01 | major | 346-366 (worst 359/360) | S3 end push-in (drift 1.04 to 1.10) moved the In Progress / In Review column headers (title and count badge, the very element the scene highlights) onto the window's top edge, so they were cut in half through the S3 to S4 boundary. | fixed: `S3Drag.tsx` `s3Drift` end value 1.10 -> 1.05 and `S4Bottleneck.tsx` `s3Map(1.1)` -> `s3Map(1.05)` (keeps the S3/S4 match-cut). Re-rendered stills 359/365, re-rendered MP4, re-inspected 355, 359, 362, 366, 375, 395: headers fully visible. |
| Q-02 | minor | S2 to S4 (95-366), S5 555, S7 750 | Board windows span x 47-1033 (about 25 px beyond the 72 px side margin); S5 relations panel reaches x about 1012; S7 hero board bleeds off the left edge (sidebar cropped). Only screenshot content, no text, headlines or chips are outside x72-1008. | open (known, accepted) |
| Q-03 | minor | 780-899 | S8 background phone mockup extends to y about 1630 (below 1500). It is dim and blurred, contains no legible text; CTA chip, button, URL and micro-line end at y 1345; lower-right is clear. | open (known, accepted) |
| Q-04 | minor | whole file | Pixel format reported as `yuvj420p` (h264 full-range flag) although `--pixel-format=yuv420p` is passed; Remotion's encoder sets full range. Plays correctly in browsers and phones. A limited-range re-encode was not done to avoid a second lossy generation. | open (known, accepted) |
| Q-05 | minor | 165-178, 210-221, 569-585, 776-789 | Short headline-less or near-empty beats while one headline exits and the next enters (S2 h1 to h2, S2 to S3, S5 to S6 wipe, S7 collapse to brand mark). They are intentional transition beats, never longer than about 0.5 s. | open |
| Q-06 | minor | 405-449 | S4 workflow strip (real capture) has about 9 px labels that are hard to read on a phone, and it overlaps the bottom of the ENG-31 card (meta row partly covered at 405-420). The body line "Jumlah kartu per status tampil di board & Workflow." carries the meaning. | open |
| Q-07 | minor | 0 | Poster frame has the first bubble in the top third only; the lower two thirds are empty dark. Text is large and legible, brand is not visible on frame 0. | open |
| Q-08 | minor | 744-773 | S7 body line "Semua orang lihat progres yang sama." is on screen about 1 s before the collapse begins (short for 6 words); the headline itself holds longer. | open |
| Q-09 | minor | 180-209 | The "Apa" callout chip covers part of the ENG-32 card title ("Fix avatar cropping") in the dimmed background. | open |
| Q-10 | minor | 449-451 | Card-expand into the detail crop shows a 1-3 frame ghost of two overlapping cards (ENG-31 card plus detail crop). Transition only. | open |
| Q-11 | minor | 569, 575 | S5 to S6 wipe leaves a faint hard horizontal seam (about y 730 at f569, about y 1824 at f575) in the light background. Very low contrast. | open |

## Checks passed (no finding)

- Safe area: all headlines, chips, callouts, CTA text start at x 72 and sit inside y 220-1500; demo chip at y 236. Lower-right is clear in every sampled frame.
- Double images / UI authenticity: board, drag, after-move, workflow, issue detail, sprint and phone shots are real product captures, not distorted; demo names only (Sari Wibowo, Acme Product, ENG-xx), no real customer data. Demo chip "Tampilan aplikasi asli · data demo" present 90-779 (chip pill drops to plain text on the dark scenes, still readable).
- Copy honesty: no invented metrics (25% and "4 in sprint · 1 done" are the real demo UI), no WIP-limit, alert, automation or success-guarantee claims; "Sampai Done" is workflow language. CTA terms "Gratis sampai 8 orang · Tanpa kartu kredit" match brand facts.
- Indonesian text: no typos found ("ter-update", "tenggat", "Penanggung jawab", "Nggak perlu nunggu rapat status", "Numpuk di review?", "Bisa dibuka di browser HP · Tanpa instalasi").
- Frame 289 (drag in flight, card over ENG-32), 328 (card landed, badges 2 and 3, underline) and 899 (final CTA, full URL `kanbankita.my.id`) are clean and legible.
- Final CTA holds from 870 (URL typed out by about 873) to 899.

Unresolved critical: 0
Unresolved major: 0
Unresolved minor: 10

## Frame images inspected

All saved under `motion-graphics/previews/qa/` (full size 1080x1920, plus half-size copies in `previews/qa/s/`, fix stills in `previews/qa/fix/`).

Final-render frames (numbers): 0, 15, 30, 45, 60, 75, 85, 89, 90, 91, 95, 105, 120, 135, 150, 165, 180, 195, 209, 210, 211, 220, 225, 240, 255, 270, 285, 289, 300, 315, 328, 330, 340, 345, 346, 350, 355, 357, 359, 360, 361, 362, 366, 370, 375, 380, 390, 395, 400, 405, 420, 435, 449, 450, 451, 460, 465, 480, 495, 510, 525, 540, 555, 569, 570, 571, 575, 580, 585, 600, 615, 630, 645, 660, 675, 689, 690, 691, 700, 705, 720, 735, 750, 765, 770, 773, 776, 779, 780, 781, 785, 790, 795, 810, 825, 840, 855, 870, 885, 892, 898, 899 (files `fNNN.png`).
Pre-fix problem frames 359 and 360 were inspected on the original render; post-fix frames 355-395 on the new render.
Fix verification stills: `previews/qa/fix/still-f359.png`, `previews/qa/fix/still-f365.png`.
Pre-fix MP4 copy kept outside the repo in the session scratchpad.
