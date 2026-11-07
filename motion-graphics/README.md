# KanbanKita promo video ("Dari chaos ke kolom")

A 30-second vertical promo for KanbanKita (kanbankita.my.id), in Bahasa Indonesia, aimed at small agile squads. It runs from chat-bubble chaos to one Kanban board: drag a card, see the bottleneck, open the card detail, plan a sprint, then a "Mulai gratis" call to action. It is built with Remotion (React). The finished file is `renders/final-promo-30s.mp4`.

- Composition: `PromoVideo`, entry `src/src/index.ts`
- Format: 1080x1920, 30 fps, 900 frames (30.0 s), H.264 MP4, no audio track
- Style: premium cinematic SaaS. Targets: Instagram Reels, TikTok, YouTube Shorts.

## Folder layout

```
motion-graphics/
  README.md                this file
  workflow-state.json      workflow gates and status (managed by the workflow; do not edit by hand)
  renders/
    final-promo-30s.mp4    final deliverable
    preview.mp4, technical-report.json   earlier-run leftovers
  docs/
    DELIVERY_SUMMARY.md    start here: file facts, gates, open QA items
    PRODUCT_ANALYSIS.md, CREATIVE_DIRECTION.md, STORYBOARD.md, storyboard.json,
    COPYWRITING.md, ANIMATION_SPEC.md, MOTION_REFINEMENT.md, QA_REPORT.md,
    RENDER_REPORT.md, UI_ASSET_MANIFEST.md, assets.json, DISCOVERY.json, FAILURE_LOG.md
  src/                     Remotion project (own package.json, run commands from here)
    remotion.config.ts     sets entry point ./src/index.ts
    video-config.json
    public/                assets as loaded by staticFile() (screenshot copies, fonts)
    scripts/synthesize_score.py   legacy score generator (not used by the final video)
    src/
      index.ts             registerRoot
      Root.tsx             registers composition PromoVideo
      PromoVideo.tsx       sequences the 8 scenes
      scenes/S1Hook ... S8Cta.tsx   one file per scene
      components/          DemoChip, Grain, Stage, Text, UI
      lib/                 anim.ts, camera.ts, fonts.ts, tokens.ts (design tokens)
  assets/                  source screenshots (1920x1080 desktop, 1080x1920 phone)
  tools/capture-kanban.ts  Playwright script that captured the screenshots (run from the repo root: `npx tsx motion-graphics/tools/capture-kanban.ts`; it uses a throwaway E2E database)
  previews/                still frames: qa/ (QA inspection), render/ (8 stills from the MP4), ffprobe.json
  frames/, logs/           working output from earlier steps
```

## Preview

```bash
cd /home/rframadh/peregrine/motion-graphics/src
npm install            # first time only
npx remotion studio    # opens the Remotion Studio; pick PromoVideo
```

## Re-render

```bash
cd /home/rframadh/peregrine/motion-graphics/src
npx --no-install remotion render PromoVideo --codec=h264 --pixel-format=yuv420p --output=../renders/final-promo-30s.mp4
```

This takes about 1.5 minutes on the dev machine. A single frame can be checked with `npx --no-install remotion still PromoVideo --frame=359 --output=/tmp/f359.png`.

Note: Remotion prints "Rendering videos requires glibc 2.35 or higher ... Your system has glibc 2.34." on this machine. It has been harmless so far: renders, stills and `remotion ffprobe/ffmpeg` all complete correctly. If rendering ever starts failing, upgrade the OS or render elsewhere. Also, the output is reported by ffprobe as `yuvj420p` (full-range) even with `--pixel-format=yuv420p`; it plays fine in browsers and phones.

## Editing

- Copy: final on-screen text is in `docs/COPYWRITING.md`. The text itself lives in the scene files, `src/src/scenes/S1Hook.tsx` to `S8Cta.tsx`. Change the string there and keep the doc in step.
- Timing and scene structure: `docs/storyboard.json` (and `docs/STORYBOARD.md`) are the plan, with start/end frames per scene. The runtime timing is the `<Sequence>` frames in `src/src/PromoVideo.tsx` plus the frame constants inside each scene. If you change a scene length, update both, and the total frame count (`frames`: 900) in `src/video-config.json`, which `Root.tsx` reads.
- Motion: easing and camera helpers are in `src/src/lib/anim.ts` and `camera.ts`; colors, type sizes and safe-area values are in `lib/tokens.ts`. Spec: `docs/ANIMATION_SPEC.md`.
- Assets: put images in `src/public/` and reference them with `staticFile("name.png")`. The source of truth for screenshots is `assets/`, copied into `src/public/`. Keep headlines inside the safe area (x 72-1008, y 220-1500).
- Scenes: S1 hook (0-89), S2 board reveal (90-209), S3 drag card (210-359), S4 bottleneck (360-449), S5 card detail (450-569), S6 sprint (570-689), S7 outcome (690-779), S8 CTA (780-899).

## Asset sources

The screenshots in `assets/` are real captures of the KanbanKita app taken with `tools/capture-kanban.ts` (files `kanban-board-*`, `issue-detail-*`, `workflow-*`, `cycles-sprint-*`, etc.). Metadata is in `docs/assets.json` and `docs/UI_ASSET_MANIFEST.md`. All data shown is demo data (names such as Sari Wibowo, Acme Product, ENG-xx) from a throwaway database; no real customer data. The video carries the chip "Tampilan aplikasi asli · data demo" over the app scenes. The font is Geist (via `lib/fonts.ts` and `public/geist-latin.woff2`).

## Resuming the workflow

Progress is tracked in `workflow-state.json` (gates 1-7: discovery, creative, implementation, refinement, rendering, QA, delivery). To rerun a stage, restart the motion-graphics workflow from the app root and resume from the failing gate; do not hand-edit the state file. Failure history is in `docs/FAILURE_LOG.md`.

## Notes

- `src/node_modules` is git-ignored (`src/.gitignore` lists `node_modules/`).
- Several leftover files from earlier runs are flagged in `docs/DELIVERY_SUMMARY.md`; they are not part of the current video.
