# Delivery Summary - KanbanKita promo video

## Concept

"Dari chaos ke kolom": team noise (chat-style questions like "Udah sampai mana?") snaps into the columns of one Kanban board. The video shows the real KanbanKita app (demo data): drag a card, see work piling up in review, open the card detail, plan a sprint, then a CTA for agile squads (free up to 8 people, no credit card). Language: Bahasa Indonesia. Style: premium cinematic SaaS. Targets: Instagram Reels, TikTok, YouTube Shorts.

## Scenes (30 fps, 900 frames)

| # | Name | Frames | Content |
|---|---|---|---|
| 1 | Hook | 0-89 | Five chat bubbles ("Udah sampai mana?" ... "Rapat status... lagi."), collapse into status bars |
| 2 | Board reveal | 90-209 | "Semua kerjaan, satu board." then "Siapa. Apa. Kapan. Sekali lihat." with callouts on card ENG-31 |
| 3 | Drag card | 210-359 | "Geser kartu." Card moves In Progress to In Review, badges 3->2 and 2->3 |
| 4 | Bottleneck visible | 360-449 | "Numpuk di review? Langsung kelihatan." Workflow strip |
| 5 | Card detail | 450-569 | "Satu kartu, semua konteks." Assignee, priority/due, relations, @mention chips |
| 6 | Sprint | 570-689 | "Sprint terencana. Progres terlihat." Sprint 1 view |
| 7 | Outcome | 690-779 | "Satu board. Satu tim. Sampai Done." |
| 8 | CTA | 780-899 | "Squad agile Anda siap sprint?", "Mulai gratis", kanbankita.my.id |

## Final files (all verified present and non-empty)

| Item | Path |
|---|---|
| Final video | /home/rframadh/peregrine/motion-graphics/renders/final-promo-30s.mp4 |
| README | /home/rframadh/peregrine/motion-graphics/README.md |
| This summary | /home/rframadh/peregrine/motion-graphics/docs/DELIVERY_SUMMARY.md |
| Remotion source | /home/rframadh/peregrine/motion-graphics/src/ (package.json, src/index.ts, src/Root.tsx, src/PromoVideo.tsx, src/scenes/S1-S8) |
| Docs | /home/rframadh/peregrine/motion-graphics/docs/ : PRODUCT_ANALYSIS.md, CREATIVE_DIRECTION.md, STORYBOARD.md, storyboard.json, COPYWRITING.md, ANIMATION_SPEC.md, MOTION_REFINEMENT.md, QA_REPORT.md, RENDER_REPORT.md |
| Source screenshots | /home/rframadh/peregrine/motion-graphics/assets/ (14 PNG) |
| Previews | /home/rframadh/peregrine/motion-graphics/previews/ (qa/, render/, ffprobe.json) |

## Video specs (ffprobe, run via `npx remotion ffprobe`)

| Property | Value |
|---|---|
| Codec | h264 |
| Resolution | 1080x1920 |
| Frame rate | 30/1 |
| Frames | 900 |
| Duration | 30.000000 s |
| Size | 11,811,951 bytes (about 11.3 MiB) |
| Bit rate | about 3.1 Mbit/s |
| Pixel format reported | yuvj420p (full range, color_range=pc), although `--pixel-format=yuv420p` was passed |
| Audio | none (single video stream) |

Note: `previews/ffprobe.json` and `docs/RENDER_REPORT.md` record size 11,842,063, from the render before the Q-01 fix re-render at 11:29; the figures above are from the current file.

## Gates (from workflow-state.json, read only)

| Gate | Phase | Status |
|---|---|---|
| 1 | Discovery | complete (1 attempt) |
| 2 | Creative | complete (1 attempt) |
| 3 | Implementation | complete (2 attempts; first failed because a still was invoked with a PNG as entry point, see docs/FAILURE_LOG.md) |
| 4 | Refinement | complete (1 attempt) |
| 5 | Rendering | complete (1 attempt) |
| 6 | QA | complete (1 attempt) |
| 7 | Delivery | running at the time of writing (README.md, DELIVERY_SUMMARY.md, final MP4 and src/package.json all present); the workflow marks it complete |

## QA outcome

docs/QA_REPORT.md: about 90 frames of the rendered MP4 inspected. Critical 0, major 0 (one major, Q-01, headers clipped at the S3-S4 boundary, was fixed and the video re-rendered), minor 10 open. Copy, safe area, UI authenticity and Indonesian text passed.

Open minor items (all accepted or low impact):

1. Q-02: board windows extend about 25 px past the 72 px side margin (screenshot content only, no text); S5 relations panel and S7 hero board bleed.
2. Q-03: S8 background phone mockup reaches y about 1630; dim, blurred, no legible text.
3. Q-04: pixel format reported as yuvj420p (full range); plays correctly.
4. Q-05: short near-empty transition beats (up to about 0.5 s) between headlines.
5. Q-06: S4 workflow strip labels about 9 px, hard to read on phone; overlaps bottom of ENG-31 card.
6. Q-07: poster frame 0 has the lower two thirds empty, brand not visible.
7. Q-08: S7 body line "Semua orang lihat progres yang sama." shows only about 1 s before the collapse.
8. Q-09: "Apa" chip covers part of the ENG-32 card title in the dimmed background (frames 180-209).
9. Q-10: 1-3 frame ghost of two overlapping cards in the card-expand transition (449-451).
10. Q-11: faint hard horizontal seam in the S5-to-S6 wipe (frames 569, 575).

## Stale / legacy files (leftovers from earlier runs, not part of this video)

- docs/VISUAL_QA_REPORT.md (describes a different video; superseded by QA_REPORT.md)
- docs/DELIVERY_REPORT.md
- docs/BUILD_REPORT.json
- previews/gate3-frame0.png (also a mis-passed entry point in the failed gate 3 attempt)
- src/public/score.wav (5.3 MB; the final video has no audio track)
- src/public/geist-latin.woff2 (font file in public; check `lib/fonts.ts` before removing)
- workflow-state.schema-v0.bak.json (backup of an old state schema)

Also likely older: renders/preview.mp4, renders/technical-report.json, docs/visual-qa.json, docs/DELEGATIONS.json, and src/scripts/synthesize_score.py. Nothing was deleted.

## Known limitations

- The glibc 2.34 warning from Remotion appears on every render and ffprobe call; it has been harmless so far.
- Screenshots are demo data from a throwaway database; the "Tampilan aplikasi asli · data demo" chip is shown in scenes S2-S7.
- No audio track.
- The 10 minor QA items above remain open.

## Suggested caption (from docs/COPYWRITING.md)

> Tim kecil, kerjaan banyak, status di mana-mana? Taruh semuanya di satu board: geser kartu, status ikut update, sprint kelihatan progresnya. KanbanKita gratis sampai 8 orang, tanpa kartu kredit. Coba di kanbankita.my.id
>
> #kanban #projectmanagement #agile #scrum #sprint #produktivitas #timkecil #startupindonesia
