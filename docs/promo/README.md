# Moovit promotional reels

The latest reel is `moovit-enterprise-sdlc-30s.mp4`: a 30-second, 1080 × 1920,
30 fps portrait MP4 with H.264 video, AAC stereo audio, and Indonesian copy.
Its instrumental music is synthesized specifically for the reel; no third-party
recording, stock music, or voice-over is used.

`pmflow-reel-30s.mp4` and its original source remain available as the previous version.

## Latest reel

| Time | Content |
| --- | --- |
| 00–03 | Change requests, scattered documents, delayed release |
| 03–06 | Moovit: tasks, boards, sprints, progress |
| 06–11 | Apply the Enterprise Change Request template |
| 11–17 | Design → Development → Internal QA → Customer Testing → Release → RFC |
| 17–22 | Custom fields, deliverable readiness/signatures, 14-step checklist |
| 22–26 | Board, Timeline, Reports |
| 26–30 | Brand close and moovit.work call to action |

The feature names and counts come from
`apps/web/src/lib/workflow/templates.ts`: 8 statuses (including Backlog and
Cancelled), 7 deliverables, 3 custom fields, and 14 checklist items. The visuals
are promotional UI recreations with illustrative task IDs, references, and
metrics, rather than recordings of customer data. Document requirements are
described as reminders, not enforced approval gates. The security testing
document is shown for a Normal CR, matching the template's condition.

## Preview and render

Open `source/enterprise.html` in a browser for a looping preview. Click to pause
or resume. This preview is silent; the render script generates the soundtrack.

With the repository's npm dependencies and Playwright Chromium installed:

```bash
node docs/promo/source/render-enterprise.mjs --preview
FFMPEG_PATH=/path/to/ffmpeg node docs/promo/source/render-enterprise.mjs
```

The renderer uses `ffmpeg` from PATH if `FFMPEG_PATH` is omitted. It writes the
MP4, a JPEG poster, and a seven-scene storyboard to this directory. The renderer
checks browser errors and title overflow before encoding. Soundtrack generation
is deterministic, and temporary WAV files are removed after encoding.

No app server or database connection is needed. Existing application builds and
deployment configuration are unaffected.
