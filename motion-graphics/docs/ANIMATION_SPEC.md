# Animation Spec: KanbanKita, "Dari chaos ke kolom"

30 fps · 900 frames · 1080x1920. Frame numbers are **absolute** unless marked `local` (relative to scene start). Implementation target: Remotion (`spring`, `interpolate`, `Easing`). The frame ranges come from `storyboard.json`.

## 1. Global system

### Easing tokens

| Token | Curve | Use |
|---|---|---|
| `easeOutExpo` | `Easing.bezier(0.16, 1, 0.3, 1)` | Entrances, camera arrivals |
| `easeInOutCubic` | `Easing.bezier(0.65, 0, 0.35, 1)` | Camera trucks, crossfades, orbit |
| `easeInQuart` | `Easing.bezier(0.5, 0, 0.75, 0)` | Exits (fast-out) |
| `easeOutBack` | `Easing.bezier(0.34, 1.56, 0.64, 1)` | Chip pops (max 6 % overshoot) |
| `linear` | none | Film grain and glint position only |

### Spring presets (Remotion `spring({fps:30, config})`)

| Token | Config | Settles in | Use |
|---|---|---|---|
| `cardLift` | `{damping: 18, stiffness: 140, mass: 0.9}` | ~22 f | Card lift, land, panel arrivals |
| `textRise` | `{damping: 26, stiffness: 180, mass: 1}` | ~16 f | Headline mask-rise |
| `chipPop` | `{damping: 14, stiffness: 220, mass: 0.6}` | ~12 f | Callout chips, count tags, bubbles |
| `buttonPop` | `{damping: 12, stiffness: 120, mass: 0.8}` | ~26 f | CTA button and brand tile |
| `cameraSoft` | `{damping: 30, stiffness: 60, mass: 1.2}` | ~40 f | Camera push / settle |

### Beat grid
120 BPM = 15 frames per beat. Scene boundaries (90, 210, 360, 450, 570, 690, 780) are all on beats. Headline line 1 lands at scene start + 9 f, and line 2 lands one beat (15 f) later.

### Kinetic typography (default `TextRise`)
- Per line: a mask container with overflow hidden. The text translates Y from 110 % to 0 % with `textRise`. Opacity 0 to 1 over the first 6 f. Letter-spacing goes from +1 % to -2 % over 14 f (`easeOutExpo`).
- Word stagger inside a line: 3 f. Line stagger: 15 f (one beat).
- Exit: the whole block translates Y -40 px and fades over 8 f (`easeInQuart`). It starts 10 f before scene end unless the scene's continuity rule says otherwise.
- Headlines: off-white on dark stages, ink on light stages, with a 0 0 40 px rgba(0,0,0,.25) text-shadow on dark.

### Depth layers (every scene)

| Layer | z (px, perspective 2200) | Parallax factor | Content |
|---|---|---|---|
| L0 background | -600 | 0.3 | Radial gradient (`#10241C` center to `#0B1F17` edges) or light stage `#EEF2F0` to `#F6F8F7`, film grain 2 %, vignette 18 % |
| L1 glow | -300 | 0.5 | Soft blurred color blobs (status color or mint), 240-400 px blur, 20-35 % opacity |
| L2 UI plane | 0 | 1.0 | Screenshot crops with radius 24 px, a 1 px border rgba(255,255,255,.08) on dark / rgba(0,0,0,.06) on light, and a contact shadow `0 40px 80px -20px rgba(6,24,17,.45)` |
| L3 callouts | +120 | 1.25 | Chips, leader lines, count tags, rings |
| L4 type | +200 | 1.4 | Headlines and body (never blurred) |

DOF: L0/L1 are always blurred. During S5 and S8 the back-most UI crop gets a 2-4 px blur.

### Screenshot handling
- Never upscale a 1920x1080 crop beyond **1.8x**. Apply `image-rendering: auto` plus a subtle unsharp mask filter (contrast 1.04) for upscaled crops.
- Pixel-align crops at rest (translate rounded to whole px when velocity < 0.5 px/f) to avoid shimmering text.
- No recoloring of UI pixels, except global brightness and dimming for focus (max -45 %).

### Persistent demo chip
"Tampilan aplikasi asli · data demo" fades in f90-102 (opacity 0 to 0.6) and out f770-779. It is static otherwise. It sits on L4 but does not take part in the parallax.

## 2. Per-scene choreography

### S1 hook (0-89)
- **f0:** B1 "Udah sampai mana?" is fully visible at scale 1.0 (no entrance, poster frame). The background board blur breathes (18 to 16 px) over 0-89.
- **f6-12:** B1 gets a tiny "received" nudge: translateY 0 to -6 to 0 px (`chipPop`), and a mint outline draws (stroke-dashoffset, 8 f).
- **Bubble pops:** B2 f18, B3 f30, B4 f42, B5 f54 (12 f stagger). Each uses scale 0.6 to 1 + translateY 40 to 0 (`chipPop`), with the tail growing last (4 f delay). On each pop the camera shakes 2 px for 4 f (translate noise, seeded) and earlier bubbles get pushed up 14 px (`cardLift`).
- **f54-65:** all bubbles jitter subtly (±1.5 deg rotation noise, 0.2 Hz). This is the tension hold.
- **f66-89 chaos-to-columns:** each bubble morphs (width to 120 px, height to 900 px, radius 24 to 16, text fades out in 6 f) into a vertical bar. Its fill tweens to a status color: B1 Backlog `#8B8D98`, B2 Ready `#6B8AFD`, B3 In Progress `#F2B84B`, B4 In Review `#B061F0`, B5 Done `#4CC38A`. The bars slide into evenly spaced x positions (180, 360, 540, 720, 900) using `cardLift`, staggered 3 f in bubble order. The camera pulls back (scale 1.08 to 1.0, `easeInOutCubic`).
- **Continuity:** the five bars hand off to S2 at f90 at exactly the projected positions of the board columns' top edges.

### S2 board reveal (90-209)
- **f90-104:** the bars widen and drop to 15 % opacity while the board plane fades in (0 to 1, 12 f) underneath, so the column backgrounds inherit the bar positions. The board starts at rotateX 14, rotateY -18, rotateZ 2, translateX +220, scale 0.95.
- **f90-150 truck:** translateX +220 to -260 (`easeInOutCubic`), rotateY -18 to -10.
- **Column rim-lights:** 6 px top rim in the status color, opacity 0 to 1 to 0.35 over 18 f, at f105 / f117 / f129 / f141 / f153 (Backlog to Done).
- **Headline:** "Semua kerjaan," lands f99, "satu board." lands f114 (`TextRise`).
- **f150-209 push-in:** the camera targets ENG-31 (source center 1070, 406). Scale 0.95 to 1.55, rotateX/Y/Z to 0 (`cameraSoft`), reaching the S3 2-column framing exactly at f209.
- **Callout chips** (L3) pop at f162 Siapa, f167 Apa, f172 Prioritas, f177 Kapan (`chipPop`, 5 f stagger). Leader lines draw in 6 f after each chip. The chips exit with a 6 f fade at f200-205.
- **f155-164:** the headline exits (8 f). **f165:** "Siapa. Apa. Kapan." lands (word stagger 4 f), and "Sekali lihat." follows at f180.

### S3 drag (210-359): the hero moment

| Local f | Abs f | Action | Motion |
|---|---|---|---|
| 0-15 | 210-225 | Settle framing; previous text exits at 210-217 | Scale 1.00 drifting to 1.04 over the whole scene (`linear`) |
| 12 | 222 | "Geser kartu." lands | `TextRise` |
| 16-30 | 226-240 | **Lift** ENG-31 | `cardLift`: scale 1 to 1.05, rotate 0 to 2.5 deg, shadow blur 8 to 40 px, y -10 px. The slot patch from the dragging capture is revealed underneath |
| 27 | 237 | "Status langsung ter-update." lands | `TextRise` |
| 31-75 | 241-285 | **Travel** to the overlay position (source 1310, 384) | Arc path: quadratic Bezier with a control point 90 px (output px) above the midpoint, progress eased `easeInOutCubic`. Rotation 2.5 to 1.5 deg. Motion blur: 2 samples, shutter 0.5 |
| 76-82 | 286-292 | Base crossfade light to dragging capture | Opacity 7 f `easeInOutCubic`. The card stays pixel-aligned with the captured DragOverlay |
| 83-100 | 293-310 | **Hover** | translateY sin bob ±4 px, one cycle; a mint glow (20 % opacity) on the In Review border |
| 90 | 300 | "Nggak perlu nunggu rapat status." | `TextRise`, mint underline draws in 10 f from 305 |
| 101-120 | 311-330 | **Drop** to the final slot (source 1246, 478) | `cardLift` spring position. Rotation to 0, scale to 1.0, shadow back to 8 px. Base crossfade dragging to after-move over f311-326. Card layer opacity 1 to 0 at f327-330 |
| 121-135 | 331-345 | Count pulses | Badge ring scale 1 to 1.6, opacity 0.8 to 0 (12 f). Mono tags "3 -> 2" (amber) over In Progress and "2 -> 3" (purple) over In Review pop with `chipPop`, 4 f stagger |
| 136-149 | 346-359 | Hold, then the camera begins the push toward the In Review header | Scale 1.04 to 1.10 (`easeInOutCubic`). The text block exits at 350-357 |

Sound sync markers: lift whoosh f226, drop click f326, count tick f331.

### S4 bottleneck (360-449)
- **f360-390:** continue the push to the single In Review column crop (final 1.8x of source), `cameraSoft`. Neighbor columns drop to 45 % brightness and get a 3 px blur.
- **Headline:** "Numpuk di review?" lands f366, "Langsung kelihatan." f381. Body at f396 (opacity plus a 20 px rise, `easeOutExpo` 12 f).
- **"3" badge ring pulses** (purple `#B061F0`) at f372 and f387: scale 1 to 1.8, opacity 0.7 to 0, 14 f each.
- **f390-420 Workflow strip:** rises from y 1560 to 1330 (`cardLift`) with a 2 deg forward tilt resolving to 0. The camera cranes up 60 px (parallax: column 1.0, strip 1.25). The IN REVIEW node gets a mint outline draw (10 f) at f412. Other nodes dim to 55 %.
- **f436-449 transition out:** the ENG-31 card within the column (after-move source x 1246-1527, y 478-603) is lifted as a layer: scale to 1.25, z +200 (`easeInQuart`). Everything else falls back (scale 0.92, brightness to 30 %). The text exits f438-445.

### S5 card detail (450-569)
- **f450-464:** the ENG-31 card layer crossfades (6 f) into crop A (detail fields). Its rect morphs from the card rect to crop A's rect (`cameraSoft`, position, size and radius 12 to 24). The light stage background lifts in.
- **Crops B and C** arrive at f466 and f478 (`cardLift`, from y +160, rotateX 10 to 0). Final z: A 0, B +60, C +120.
- **Camera:** dolly z 0 to +80 over 450-569 (`easeInOutCubic`). Orbit rotateY 8 to -4. Parallax factors A 1.0, B 1.15, C 1.3.
- **Headline:** "Satu kartu, semua konteks." lands f459 (two lines: "Satu kartu," / "semua konteks." at f474).
- **Chips** (L3, `chipPop`, 12 f stagger): f480 Penanggung jawab, f492 Prioritas & tenggat, f504 Blocks / blocked by, f516 Diskusi pakai @mention. Each draws a 2 px mint leader line to its target (STORYBOARD.md S5 targets) over 6 f, and the target gets a 2 px mint focus ring (radius 10) for 18 f.
- **f550-569 transition out:** a mint focus ring appears on the "Sprint 1" pill in crop A (source about 552, 303). The pill crop scales up (1 to 4) and its white fill wipes the frame top-to-bottom like a column panel (`easeInQuart`, 14 f) into S6. The text exits f556-563.

### S6 sprint (570-689)
- **f570-584:** the wipe resolves. Crop A (selector + dates) is revealed under it, and the "Sprint 1" text matches the size of the expanding pill (match-cut).
- **Crop B** (Tasks + Progress) slides in from the right at f582 (`cardLift`, x +240 to 0). **Crop C** (In Sprint list) rises at f600 (`cardLift`, y +200 to 0), with its rows staggered 4 f each via clip reveals (top to bottom).
- **Camera:** crane down 80 px over 570-689 (`easeInOutCubic`). Parallax: A 1.0, B 1.1, C 1.25.
- **Headline:** "Sprint terencana." f579, "Progres terlihat." f594. Mono tag "Sprint 1 · 6-20 Nov" pops at f615 next to crop A. Body "Atur task masuk & keluar sprint." at f630.
- **Progress bar glint:** a 60 px wide white-to-transparent diagonal gradient travels across the bar region (`linear`, f630-660, opacity 0.6) on L3 over crop B. The bar value is unchanged.
- **The ENG-31 row** in crop C gets a mint left-edge bar (4 px) that grows 0 to full height in 8 f at f620.
- **f672-689 transition out:** the stage dims (light stage brightness 1 to 0.15, `easeInOutCubic`) and the crops scale 1 to 0.9 and fade, while the S7 dark board fades in behind from f680. The text exits f674-681.

### S7 outcome (690-779)
- **Board plane:** the full dark board (sidebar included, a real product context shot), tilt rotateX 18, rotateY -22, rotateZ 3. Orbit rotateY -22 to -14 and scale 0.9 to 0.98 over 690-779 (`easeInOutCubic`).
- **Display lines** (L4, 104 px): "Satu board." f699, "Satu tim." f714, "Sampai Done." f729, with "Done" in mint `#45D29E` and a glow (text-shadow 0 0 30 px, 40 %). Body "Semua orang lihat progres yang sama." at f744.
- **Light sweep:** a mint gradient beam (200 px wide, 35 % opacity, additive blend) travels along the column header row from Backlog to Done, f705-760 (`easeInOutCubic`). As it passes each column header, that column's status dot blooms (glow radius 0 to 24 px, 10 f).
- **f755-779:** the Done header dot glow grows to 60 px and then contracts to a point (`easeInQuart`, from f768) as the board dims to 20 %. Text exits f768-775.

### S8 CTA (780-899)
- **f780-795:** the glow point expands into the brand tile (`buttonPop`, scale 0 to 1). The three white bars rise in from the tile bottom with a 3 f stagger (heights per BrandMark: 16 / 11 / 14 units). The wordmark "KanbanKita" mask-reveals left to right (12 f, `easeOutExpo`) at f792.
- **Headline:** "Squad agile Anda" f790, "siap sprint?" f805 (`TextRise`). h2 "Mulai gratis di KanbanKita." f805+6 = f811 (fade + 20 px rise).
- **Phone mockup:** fades in f790-810 (opacity 0 to 0.7) at z -200 with a 3 px blur. It drifts translateY +20 to 0 over the whole scene (`linear`). The phone screen shows `kanban-board-phone` at native scale inside a plain rounded frame (radius 64, 14 px bezel `#0E1A15`).
- **Offer chip row** "Gratis sampai 8 orang · Tanpa kartu kredit" pops at f820 (`chipPop`).
- **Button** "Mulai gratis" at f835 (`buttonPop`, scale 0.8 to 1). From f860 a looping glow breathes: box-shadow 0 0 0 0 to 0 0 0 18 px rgba(69,210,158,.35), period 30 f (sin). It is loop-safe at f899.
- **URL** "kanbankita.my.id" types on at f845 (2 f per character, 16 chars, done at f877) with a mint underline drawing f850-870.
- **Micro chips** (browser HP · Tanpa instalasi) fade in at f855, if they fit above y 1500.
- **f878-899:** everything is static except the button glow. This is the final readable frame.

## 3. Transitions and continuity summary

| Cut | Abs frames | Technique | Continuity anchor |
|---|---|---|---|
| S1 to S2 | 66-104 | Morph: bubbles to status bars to board columns | 5 bars to 5 column positions |
| S2 to S3 | 150-225 | Continuous camera push | Card ENG-31 stays at screen center |
| S3 to S4 | 346-390 | Continuous push | In Review column header and count badge |
| S4 to S5 | 436-464 | Card-expand (shared element) | ENG-31 card rect to detail crop rect |
| S5 to S6 | 550-584 | Pill zoom + column-panel wipe | "Sprint 1" pill |
| S6 to S7 | 672-699 | Theme dim (light to dark) | Brightness curve, board as context |
| S7 to S8 | 755-795 | Glow-to-logo | Done status dot to brand tile |

Rules:
- Never hard-cut a UI plane in and out. Every UI plane enters via a camera move, a shared element or a wipe.
- No two hero motions at once: the camera stays near-still while the card travels (S3), and the chips never pop while the camera is in a push (S2 chips start at f162, once the `cameraSoft` push has covered most of its distance. If it reads as busy, shift all four chips +8 f).
- Text never overlaps the dragged card's path. In S3 the text stays in the y 260-520 band and the card path stays below y 600.

## 4. Render and QA notes for implementation

- Keep all key text and UI inside x 72-1008, y 220-1500, and the lower-right zone x > 940, y 900-1500, clear. Verify with the safe-area overlay at frames 0, 120, 300, 420, 520, 640, 740 and 890.
- Check legibility: every Indonesian line must be at least 32 px (the demo chip is the 26 px exception) and meet contrast 4.5:1 against its local background (add a 40 % scrim behind text over UI if needed).
- Pixel-alignment checkpoints for the S3 swap: at f286-292 the moving card's top-left must equal the DragOverlay's top-left (source 1310, 384) after the crop transform. At f327 it must equal the after-move ENG-31 slot (source 1246, 478). Verify with stills at f289 and f328 (no double image).
- Honesty: no Reports asset, no WIP-limit language, no numeric success claims, and the progress value stays at the captured 25 %.
