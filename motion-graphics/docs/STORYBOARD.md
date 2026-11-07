# Storyboard: KanbanKita, "Dari chaos ke kolom"

1080x1920 · 30 fps · 900 frames (0-899) · `storyboard.json` is authoritative for frame ranges.

## Safe areas (all scenes)

- **Top unsafe:** y 0-219 (platform UI, username, search). Only background and decorative elements go here.
- **Bottom unsafe:** y 1500-1919 (caption, music ticker, CTA bars). Only background goes here.
- **Sides:** keep text 72 px in from each edge. The right-side action rail (TikTok/Reels icons) covers roughly x 960-1080, y 900-1500, so no text or key UI goes there. Content box for key elements: **x 72-1008, y 220-1500**, with the lower-right corner x > 940, y > 900 kept clear.
- **Text zone:** headlines live in y 260-560 (the "headline band"). Product UI lives in y 600-1460 (the "stage band").
- **Persistent demo chip:** "Tampilan aplikasi asli · data demo", 26 px, at x 72, y 236, 60 % opacity, frames 90-779.

## Scene table

| ID | Name | Start | End | Dur (f / s) | Composition | Camera move | Assets | On-screen text | Transition in | Transition out |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | hook | 0 | 89 | 90 / 3.0 | Deep forest stage. Background: blurred, darkened crop of the dark board (out of focus, 20 % opacity). Chat bubbles stack in the y 300-1350 band, alternating left/right like a team chat. Bubble 1 (display, 104 px) is the largest. | Micro-shake (2 px, 4 frames) on each bubble pop; from f66 a fast pull-back with the bubbles snapping into 5 vertical bars | `kanban-board-dark-1920x1080.png` (blurred bg only) | "Udah sampai mana?" / Siapa yang pegang? / Mana yang duluan? / Kok nyangkut terus? / Rapat status... lagi. | None. Frame 0 is the full poster | Bubbles collapse into 5 status-colored vertical bars (Backlog grey to Done green) |
| 2 | board-reveal | 90 | 209 | 120 / 4.0 | The light board as a tilted 3D plane in the stage band. Headline in the top band. At f150 the frame crops to the In Progress card ENG-31 with 4 callout chips. | Bars morph into the columns of the tilted board (rotateX 14, rotateY -18). Truck right-to-left across columns, f90-150. Push-in to ENG-31 and de-tilt, f150-209 | `kanban-board-light-1920x1080.png` | Semua kerjaan, / satu board. -> Siapa. Apa. Kapan. Sekali lihat. + chips Siapa / Apa / Prioritas / Kapan | Status bars become column backgrounds | Continuous push settles on the 2-column crop for S3 |
| 3 | drag-card | 210 | 359 | 150 / 5.0 | 2-column crop (In Progress + In Review), source x 910-1546, y 160-700, scaled 1.55 to about 986x837 at y 600-1437. Headline top band. | Locked, slow drift scale 1.00 to 1.04; the card itself carries the motion | `kanban-board-light`, `kanban-board-dragging-light`, `kanban-board-after-move-light` (all 1920x1080) | Geser kartu. / Status langsung ter-update. / Nggak perlu nunggu rapat status. + count tags 3->2, 2->3 | Match-cut from the S2 push | Push into the In Review header (count 3) |
| 4 | bottleneck-visible | 360 | 449 | 90 / 3.0 | Single In Review column, source x 1236-1536, y 160-620, scaled 1.8 to 540x828, centered at y 610-1438. From f390 a Workflow strip (source x 300-1450, y 185-315, scaled 0.8 to 920x104) rises to y 1330, in front of the column's lower part. | Push-in 1.0 to 1.12; crane up 60 px as the strip rises | `kanban-board-after-move-light`, `workflow-light` | Numpuk di review? / Langsung kelihatan. / Jumlah kartu per status tampil di board & Workflow. | Continuous push | The ENG-31 card in the column scales toward camera and becomes the detail panel |
| 5 | card-detail-ownership | 450 | 569 | 120 / 4.0 | Three crops from the task-detail dialog on separate z-planes: (A) title + fields grid, source x 420-1200, y 140-415, about 1.2x (936x330) at y 610; (B) Relations, source x 420-1200, y 735-840, 1.2x at y 990; (C) comment box, source x 1236-1503, y 850-935, 1.6x at y 1180, right-aligned to x 940. Chips point to the fields. | Dolly forward with parallax (A slowest, C fastest); orbit rotateY 8 to -4 | `issue-detail-light-1920x1080.png` | Satu kartu, semua konteks. + chips Penanggung jawab / Prioritas & tenggat / Blocks / blocked by / Diskusi pakai @mention | Card-expand from S4 | The "Sprint 1" pill in crop A scales up and wipes into the S6 header |
| 6 | sprint | 570 | 689 | 120 / 4.0 | Sprints crops stacked: (A) sprint selector + dates, source x 300-990, y 175-250, 1.35x; (B) Tasks + Progress, source x 980-1790, y 175-235, 1.15x; (C) In Sprint list, left part, source x 288-1220, y 580-865, 1.0x (932x285) at y 1080. Excludes the "Planning incomplete" panel (y 283-562). | Crane down 80 px; light glint over the progress bar f630-660 | `cycles-sprint-light-1920x1080.png` | Sprint terencana. / Progres terlihat. / Sprint 1 · 6-20 Nov / Atur task masuk & keluar sprint. | Sprint-pill wipe | The light stage dims to deep forest (theme shift) while pulling back |
| 7 | outcome | 690 | 779 | 90 / 3.0 | Full dark board (whole image, 1920 wide) as a hero plane, tilted (rotateX 18, rotateY -22, rotateZ 3), scaled so that 5 columns span about 1250 px of perspective depth, centered at y 1000. Display type stacked in the top band. | Slow orbit rotateY -22 to -14; mint light sweep across the column headers left to right f705-760, ending with a glow on Done | `kanban-board-dark-1920x1080.png` | Satu board. / Satu tim. / Sampai Done. / Semua orang lihat progres yang sama. | Dim crossfade from S6 | Done glow contracts into the brand mark |
| 8 | cta | 780 | 899 | 120 / 4.0 | Brand tile (green rounded square with the white three-bar BrandMark) at y 300, wordmark "KanbanKita" beside it. Headline y 470-640. Phone mockup (plain rounded device frame with `kanban-board-phone`, scaled 0.42 to 454x806) behind at the left, rotated -6 deg, at y 690-1496, 70 % opacity with DOF blur. Offer chip, button and URL stacked at the right/center x 300-940, y 860-1300. | Locked; phone parallax drift 20 px up; button "breathing" glow from f860 | `kanban-board-phone-1080x1920.png` | Squad agile Anda / siap sprint? / Mulai gratis di KanbanKita. / Gratis sampai 8 orang · Tanpa kartu kredit / [Mulai gratis] / kanbankita.my.id | Brand mark resolves from the Done glow | Final hold f860-899 (no exit animation) |

Frame check: 90 + 120 + 150 + 90 + 120 + 120 + 90 + 120 = **900**. Ranges are contiguous: 0-89, 90-209, 210-359, 360-449, 450-569, 570-689, 690-779, 780-899.

## Scene notes

### S1 hook (0-89)
- Bubble geometry: 28 px radius, off-white `#F6F8F7` fill at 96 %, ink text. Bubble 1 is mint-outlined. Tails alternate left/right. Each bubble has a tiny avatar dot in a neutral grey. **No real names** and no fixture avatars are used here.
- Layout (centers): B1 (560, 420) display 104 px, two lines "Udah sampai" / "mana?"; B2 (380, 700); B3 (680, 860); B4 (400, 1020); B5 (640, 1180). All bubbles stay inside x 72-1008. B3 and B5 are right-aligned no further than x 940 and above y 1250, so they clear the action rail.
- The background board is blurred at 18 px with 20 % opacity, plus a vignette. It hints at "the answer" subliminally.

### S2 board reveal (90-209)
- The board plane uses the full 1920x1080 screenshot, **cropped to x 280-1860** (sidebar removed so focus stays on the columns), plane width about 1580 px at scale 0.95 in perspective, so it overflows the frame on purpose (cinematic). It sits in the y 600-1460 band.
- Column highlight sequence (status-colored top rim-light, 6 px) at f105 Backlog, f117 Ready, f129 In Progress, f141 In Review, f153 Done.
- Callout chips at f150-180 attach with 2 px mint leader lines to card ENG-31 elements in the source: avatar SW (1186, 368), title (1070, 408), "High" (974, 448) and "Oct 28" (1034, 448).

### S3 drag (210-359): built from real captures only
1. f210-225: base = `kanban-board-light` crop. The camera settles.
2. f226-240 **lift**: the ENG-31 card crop (source x 930-1211, y 344-469 from `kanban-board-light`) becomes a separate layer. Its original slot is covered by the same rect cropped from `kanban-board-dragging-light`, which shows the empty gap. The card scales 1.0 to 1.05, rotates 0 to 2.5 deg, and its shadow grows.
3. f241-285 **travel**: the card moves on an arc to the DragOverlay position in the dragging capture (source x 1310-1591, y 384-509).
4. f286-292: the base crossfades to `kanban-board-dragging-light`, revealing the real green In Review drop-target highlight. The moving card is pixel-aligned with the captured overlay, so the swap is invisible.
5. f293-310 **hover**: a small 4 px hover bob.
6. f311-330 **drop**: the card settles from (1310, 384) to its final slot (1246, 478) while the base crossfades to `kanban-board-after-move-light`. The card layer fades out on the last 3 frames, exactly over the real captured card.
7. f331-345: the count badges pulse (In Progress 3 to 2, In Review 2 to 3) with mono tags floating above them.

### S4 bottleneck (360-449)
- The "3" badge on In Review gets a purple `#B061F0` ring pulse (2 pulses, 15 frames apart).
- The Workflow strip highlights the IN REVIEW node with a mint outline. Other nodes drop to 55 % brightness. Footnote: none (the body line carries the meaning).

### S5 detail (450-569)
- The dimmed page behind the dialog is excluded. Only the dialog regions are cropped.
- Leader-line targets in the source: Assignees "Sari Wibowo" (590, 255); Priority "High" (1047, 214) and Task due date (1118, 312); Relations heading (476, 748); comment box text "type @ to mention" (1369, 872).
- The empty description and comments in the fixture are **not** shown (the crops skip y 430-730).

### S6 sprint (570-689)
- The progress bar stays at the captured 25 %. Only a light glint passes over it; the value is never animated.
- Crop C shows the IDs and titles of the 4 in-sprint tasks (ENG-32, ENG-31, ENG-35, ENG-37). ENG-31 is highlighted with a mint left-edge bar to continue the protagonist thread.

### S7 outcome (690-779)
- The captured dark board is shown as is (ENG-31 in In Review, Done = 2). No fabricated "everything done" state.
- The mint light sweep travels along the column headers, and the Done header dot blooms (glow radius 0 to 60 px).

### S8 CTA (780-899)
- BrandMark geometry from `brand-mark.tsx`: 24x24 viewBox, three rounded bars at x = 3 / 9.5 / 16, heights 16 / 11 / 14, rx 1.5, white on a `#087F5B` tile (radius 22 % of the tile). The tile is 120 px.
- Button: 640x112, `#087F5B` fill, white "Mulai gratis" at 44 px / 600, radius 28, at x 220-860, y 1080-1192.
- URL: Geist Mono 40 px `#45D29E` with an underline draw, at y 1240.
- Offer chip row at y 960. Optional micro chips (browser HP · Tanpa instalasi) at y 1310, 30 px. They are dropped if any element crosses y 1500.
- Everything key ends above y 1400. The final frames 860-899 are static except the button glow (loop-safe).
