# Creative Direction: KanbanKita, "Dari chaos ke kolom"

30 s · 30 fps · 900 frames · 1080x1920 (9:16) · Bahasa Indonesia · Premium cinematic SaaS · Reels / TikTok / Shorts

Supersedes the earlier Schedule/Reports direction. This cut is Kanban-first.

## 1. Concept

**"Dari chaos ke kolom."** Every squad knows the noise: chat pings asking "udah sampai mana?", tasks nobody owns, priorities that change by the hour, work stuck in review, and yet another status meeting. The film opens inside that noise and resolves it into one visual idea: **five columns**. Pain-point chat bubbles snap into five status-colored bars, the bars become the real KanbanKita board, and from then on everything moves the way a card moves. It lifts, travels and lands.

The product demo *is* the story. One real card (ENG-31) carries the narrative. We see it on the board, drag it from In Progress to In Review, watch the In Review count rise (bottleneck visible), open it for ownership and context, follow it into its sprint, and finally see the whole board as one shared picture that runs all the way to **Done**.

Objective framing: a successful project is the *destination the squad works toward*, shown as "Sampai Done". The film never promises that the tool delivers success, on-time delivery or any percentage improvement.

## 2. Hook (first second)

Frame 0 is a fully composed poster frame, with no fade from black. A large chat bubble on deep forest green reads **"Udah sampai mana?"** over an out-of-focus, dark-theme board. Within 2 seconds four more bubbles pop in, one per beat, each a common PM pain:

| Bubble | Problem it names |
|---|---|
| "Udah sampai mana?" | lost visibility |
| "Siapa yang pegang?" | unclear ownership |
| "Mana yang duluan?" | chaotic priorities |
| "Kok nyangkut terus?" | stuck work |
| "Rapat status... lagi." | status meetings |

The viewer recognises their own team chat instantly. That recognition is the scroll-stopper.

## 3. Narrative arc (problem -> board -> drag -> sprint/ownership/detail -> outcome -> CTA)

| # | Frames | Beat | Problem answered | Verified feature shown |
|---|---|---|---|---|
| 1 | 0-89 | Hook: chat chaos | all five | none (pure type) |
| 2 | 90-209 | Board reveal: "Semua kerjaan, satu board." / "Siapa. Apa. Kapan." | visibility, ownership, priority | Kanban board, per-status columns with counts, cards with ID, assignee, priority, due date, label |
| 3 | 210-359 | Drag ENG-31 In Progress -> In Review | status updates, status meetings | Drag-and-drop status change (real dragging + after-move captures) |
| 4 | 360-449 | Bottleneck: In Review count 3 | stuck work | Column counts and Workflow diagram task counts (no WIP limit claim) |
| 5 | 450-569 | Card detail | ownership, scattered context | Task detail: assignee, priority, sprint, due date, labels, relations, @mention comments |
| 6 | 570-689 | Sprint | priorities and timebox | Sprints page: Sprint 1 dates, tasks in sprint, progress bar |
| 7 | 690-779 | Outcome: "Satu board. Satu tim. Sampai Done." | shared visibility | Same board (dark theme), flow Backlog -> Done |
| 8 | 780-899 | CTA for agile squads | cost and complexity | Free up to 8 people, no credit card, /register via kanbankita.my.id |

## 4. Mood

Calm control after noise. The first 3 seconds are tight, a little claustrophobic and rhythmic. From the board reveal on, the space opens up with deep negative space, slow confident camera, and soft studio light on floating UI planes. The mood is focused, competent and quietly satisfying, like hearing a card click into place. There is no hype, no exclamation marks and no fake urgency.

## 5. Palette

Derived from `apps/web/src/app/globals.css` and the captured UI.

| Role | Color | Use |
|---|---|---|
| Stage / deep forest | `#0B1F17` | Background for S1, S7, S8; vignette edges |
| Stage gradient top | `#10241C` | Radial highlight behind UI planes |
| Brand green | `#087F5B` | CTA button, brand tile, active highlights on light UI |
| Mint (dark-theme primary, approx. oklch(0.78 0.15 163)) | `#45D29E` | Light sweeps, glows, focus rings, URL underline |
| Off-white | `#F6F8F7` | Headlines on dark, light stage for S2-S6 |
| Ink | `#18211D` | Headlines on light stage |
| Muted | `#5B6B63` | Sub-lines, footnotes |
| Status: Backlog / Ready / In Progress / In Review / Done | `#8B8D98` / `#6B8AFD` / `#F2B84B` / `#B061F0` / `#4CC38A` | S1 to S2 column bars, count-badge pulses, workflow highlights |
| Priority: Urgent / High | `#E5484D` / `#F76B15` | Small accent ticks on priority callouts only |

Rule: color carries meaning. Status colors appear only where they mean that status. Mint means "resolved / your squad's path". Red is never used for decoration.

## 6. Type system

- **Geist** (the app's sans). Headlines 600 (SemiBold), tight tracking -2%, leading 1.02.
- **Geist Mono** for task IDs, counts, dates and the URL, echoing the app's mono IDs (ENG-31).

| Token | Size / weight | Use |
|---|---|---|
| `display` | 104 px / 600 | Hook bubble 1, S7 outcome lines |
| `h1` | 84 px / 600 | Scene headlines |
| `h2` | 52 px / 500 | Second lines ("Status langsung ter-update.") |
| `body` | 38 px / 500 | Sub-lines and the CTA micro-copy |
| `chip` | 32 px / 600 | Callout chips (Siapa / Apa / Kapan, detail chips) |
| `mono` | 34 px / 500 Geist Mono | IDs, counts, URL |
| `micro` | 26 px / 500 | Persistent demo chip only |

Minimum on-screen text is 26 px, used only for the demo chip. Everything a viewer must read is at least 32 px. Max 2 headline lines, max ~28 characters per line.

## 7. Motion language: "card physics"

Everything behaves like a Kanban card:
1. **Lift**: scale 1.00 to 1.04, a 2-3 deg tilt, and the shadow grows from 8 px to 40 px blur.
2. **Travel**: on a slight arc. Nothing moves in a straight linear line.
3. **Land**: a spring settle with one tiny overshoot, plus a soft "tick" accent (count-badge pulse or a mint ring).

Supporting rules:
- **Columns as transitions.** Scene changes use vertical panel wipes or column-shaped reveals, so the board's grammar becomes the edit grammar.
- **Depth, not slides.** Screens are floating planes in 3D space (perspective 2200 px) with 2-4 parallax layers: background glow, UI plane, callout plane and type plane. The camera moves through space. Screens never just fade in and out.
- **Continuity.** One hero object (ENG-31) is tracked from S2 to S5. Every cut is a match-cut or a continuous camera move, so the film plays as a single shot.
- **Kinetic type is choreographed to the beat** (120 BPM = one beat every 15 frames). Words enter on beats with a mask-rise. The second line always lands on the following beat.
- **Restraint.** One primary motion at a time. Callouts never animate while the hero card is moving.

## 8. Pacing

120 BPM grid. Every scene boundary sits on a beat (multiples of 15 frames).

- 0-3 s: staccato. A new bubble on every beat (12-frame spacing inside the hook for urgency).
- 3-12 s: board and drag. This is the longest dwell, because the drag is the core demo moment and must read clearly.
- 12-23 s: three 3-4 s feature beats (bottleneck, detail, sprint), each with one idea and one headline.
- 23-26 s: the outcome slows down, with wide shots and longer holds.
- 26-30 s: the CTA holds for at least 2 s fully legible (frames 840-899), so viewers can read the URL and screenshot it.

## 9. What makes this premium cinematic SaaS, not a slideshow

- **One continuous camera** through a 3D space instead of cut-to-cut screenshots. The board is a physical surface we fly over, tilt and push into.
- **Real UI, real interaction.** The drag is built from three genuine captures (before, mid-drag with the In Review drop highlight, after), stitched with a real-pixel card crop that physically travels. That is product proof, not mock-up.
- **A single protagonist.** Card ENG-31 gives the viewer something to follow.
- **Lighting.** Soft top-key gradients, contact shadows under UI planes, a mint rim-light on focus objects, a subtle film grain (2 % opacity) and vignette, and depth-of-field blur on background planes.
- **Typography as choreography**, not captions. Mask reveals, beat-synced, with the hierarchy held strictly.
- **Sound design hooks** (for the audio pass): chat pings in the hook, a low swell at the board reveal, a tactile "lift" whoosh and "drop" click on the drag, and a resolved chord on "Sampai Done".

## 10. Honesty guardrails (binding for all downstream phases)

- Only the captured assets in `motion-graphics/assets/` are used for product UI. Everything else is abstract (bubbles, bars, light, brand mark from the BrandMark SVG geometry in `brand-mark.tsx`, and a plain device frame for the phone).
- The app UI is English, with English fixture card titles. Indonesian appears only as overlays. A persistent micro-chip reads "Tampilan aplikasi asli · data demo" from frame 90 to 779.
- **Not claimed:** enforced WIP limits (bottlenecks are shown only as card counts), guaranteed or on-time success, any metric or percentage improvement, cloud file upload, Gantt or Schedule screens, testimonials or customer logos.
- The Reports screenshot is **not used** (its history is partial and must not stand in as proof of success).
- The Sprints crop excludes the "Planning incomplete" warning and the capacity panel.
- The S7 outcome shows the captured dark board as it is. No invented "all done" state is rendered.
- Pricing claims are limited to "Gratis sampai 8 orang" and "Tanpa kartu kredit" (source: `/harga`). There are no price comparisons.
