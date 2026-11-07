# Motion refinement (KanbanKita promo, 1080x1920, 30 fps, 900 frames)

Scene frame ranges and total length are unchanged (read from `docs/storyboard.json`). `npx --no-install tsc --noEmit` is green. Stills used for review are in `previews/v1/` (before-state stills in `previews/v0/`): 0, 89/90, 96, 100, 105, 130, 190, 203, 209/210, 235, 240, 255, 270, 289, 300, 315, 320, 328, 345, 359/360, 449/450, 460, 500, 545, 560, 569/570, 689/690, 700, 745, 779, 780, 832, 899. No copy, metric, feature or UI state was added; no WIP-limit claims.

## Changes per scene

### S1 hook (0-89)
- Unchanged except that the bars it hands off are now the exact start shapes for S2 (see S2).

### S2 board reveal (90-209)
- Bars to columns handoff is now exact. The five S1 bars are SVG quads whose four corners are interpolated (spring, 2 f stagger) toward the projected corners of the real board columns under the live camera (`project(cam, ...)`), so they land on the tilted columns frame by frame and then fade (f106-124) as the board resolves. Previously they were unrelated rectangles.
- Callouts (Siapa, Apa, Prioritas, Kapan) are anchored in board space, so they ride the camera push, and scale with the push (0.78-1.0). Leaders now run only through card whitespace: avatar from above, title from the right, priority and due date from below; the earlier leaders cut diagonally through card text.
- Added a spotlight: the non-ENG-31 board dims and blurs 2 px (f160-206) through an even-odd hole built from the projected card corners, with mint rings on each target. Callouts leave f197-203 with a small scale-down.

### S3 drag (210-359) - rebuilt
- Ghost removed. The old scene cross-faded the full `dragging` and `after` screenshots (f286-292, f311-326), which left a faint duplicate trailing the card and ghost text in the neighbouring cards. The scene now cross-fades no screenshots. The board is the `light` capture plus small crops of it, so there is one image of every card at every frame (checked at 289 and 328).
- Real layout motion: when the card leaves, ENG-35 and "Add task" glide up 134 px; on drop the In Review gap opens and its "Add task" glides down (staggered springs). The In Progress and In Review count pills crop-cross-fade 3 to 2 and 2 to 3 from the real `after` pills, with a pop. The existing "3 → 2 / 2 → 3" tags are kept.
- Drop-target highlight (tinted column plus brand-green border) uses the colours sampled from the `dragging` capture, fading in as the card enters In Review and out as it lands.
- Right edge no longer clipped. The dragged card is rendered above the window (not clipped by it) and its hover pose moved from x=1310 to x=1254, so its right edge stays on screen. The clip collapses to the window edge from f322-338 so S4 f360 matches S3 f359.
- Hover motion: while held over the column (f286-311) the card floats (about 3 px bob, 1.2 degree sway, shadow breathing), then drops with a spring settle (scale 1.03 to 1, shadow to 0). Travel has a slight blur at peak speed instead of the ghost copy. The board content micro-follows the card (parallax, up to about 12 px) and releases before the S4 push.

### S4 bottleneck (360-449)
- Untouched; the S3 end frame now matches its first frame.

### S5 card detail (450-569)
- Leaders no longer cross text. Penanggung jawab reaches the assignee row from below through the gap between labels and fields; Prioritas & tenggat has two routes (title row's blank right side for priority, the right-edge channel for the due date, which now has its own leader and ring); Blocks / blocked by and Diskusi use short, whitespace-only leaders. A polyline leader was added (`PolyLeader`).
- Planes B and C moved down 40 px so the callout chip sits in the gap between planes.
- The 3D stack is scaled to 0.94 so the dolly and parallax keep planes inside the 72 px side margins. The Sprint 1 pill handoff coordinates were adjusted; S5 f569 and S6 f570 pills coincide.
- Back-plane blur: not applied. B and C carry readable text (relation controls, comment placeholder) and any blur large enough to read as depth made them less legible. They keep depth through z offset, shadow and orbit parallax.

### S6 sprint (570-689)
- No change.

### S7 outcome (690-779)
- Board scale kept low and corrected, not raised to 0.9-0.98. The five columns span 1564 source px, so 0.9-0.98 is about 1,400-1,530 px wide and cannot fit a 936 px safe width. Scale is now 0.58 to 0.625 (was 0.62 to 0.68, which clipped the Done column at f779), and the camera is moved 60 px lower so the board no longer touches the sub-line. All five columns are visible at f700, 745 and 779.
- The end-of-scene dim floor was raised from 0.2 to 0.38 so the last frames before the CTA are not near-black.

### S8 CTA (780-899)
- The back-depth phone no longer touches the "Mulai gratis di KanbanKita." line (moved down 78 px) and has a slow continuous float (position and rotation) so it keeps moving to the end. Slightly brighter and less blurred. The lower-right stays clear.

### Global
- Subtle film grain (`components/Grain.tsx`): animated feTurbulence, new seed every 2 frames, overlay blend, 7 percent on the dark stage and 4 percent on the light stage. It is drawn above the demo chip; at this opacity it does not affect legibility.

## Checked frames
Mid-motion (130, 240, 270, 460, 700, 779), boundaries (89/90, 209/210, 359/360, 449/450, 569/570, 689/690, 779/780) and final frame 899 were rendered with `remotion still` and viewed. No double image at 289 or 328; frame 899 is the CTA with the URL, button and offer fully visible.

## Remaining issues
- S3 window (x 47-1033) and some 3D-pushed planes in S5 slightly exceed the 72 px side safe margin by up to about 25 px at their edges (frame-matched with S2/S4; text inside stays within). S5 B/C text at plane edges is about 70 px from the sides.
- The S8 phone mock extends below y 1500 as a dimmed back-depth element; no text sits there.
- Grain cost: full-frame feTurbulence adds render time per frame (not measured on a full render; stills render in about 2-3 s).
- No full video render was done in this pass; verification was by stills.

Status: complete
