# Product analysis: KanbanKita (Kanban-centric refocus, 2026-11-06)

Supersedes the earlier Schedule/Reports pass. This pass ran the real app (local Next.js dev server on a disposable seeded Postgres) and captured authenticated screens. See "Limitations" for honesty notes.

## Product summary, audience, value proposition, positioning

- Product: KanbanKita (domain kanbankita.my.id; formerly Moovit/PMFlow; internal package name "peregrine"). Web app for task, Kanban board, sprint, project, timeline and report management, openable in a mobile browser, no install.
- Audience: small teams ("tim kecil", up to ~8, scaling to 100) in Indonesia, especially agile product/engineering squads; people who already use English PM terms (Board, Sprint, Backlog) and may be moving from ClickUp/Trello.
- Value proposition (site copy): "Aplikasi project management untuk tim kecil." Tasks, Kanban board and sprints in one workspace, familiar PM terms, no complex setup. Hero eyebrow: "Project lebih jelas, tim lebih terarah". Check-list: "Gratis sampai 8 orang", "Bisa dibuka di browser HP", "Tanpa instalasi", "Panduan berbahasa Indonesia".
- Positioning: simple, affordable alternative to per-seat tools. Pricing is per team size, not per person: Gratis 1-8 anggota (Rp 0, no credit card), Tim 9-15 Rp 299.000/bln, Tumbuh 16-30 Rp 549.000, Skala 31-50 Rp 849.000, 50+ 51-100 Rp 1.499.000 (annual = 10 months). All features included in every tier. (Source: apps/web/src/app/(marketing)/harga/page.tsx.)

## PM problems -> verified feature mapping

| Common PM problem | KanbanKita answer | Evidence |
|---|---|---|
| Work and status are invisible, buried in chat/spreadsheets | Board with one column per status, live card counts, cards show ID, assignee, priority, due date, label | components/board/kanban-board.tsx; assets/kanban-board-light-1920x1080.png |
| Status updates are tedious | Drag card to another column = status change (dnd-kit, `moveIssue`) | kanban-board.tsx onDragEnd; assets/kanban-board-dragging-light-1920x1080.png, kanban-board-after-move-light-1920x1080.png |
| Bottlenecks hidden (everything "in review") | Column counts make pile-ups visible; Reports show aging open work and flow time; Workflow diagram shows tasks per status | kanban-board.tsx header counts; lib/server/reports.ts (aging, workload); workflow-diagram.tsx; assets/workflow-light, reports-light |
| Unclear ownership | Assignee avatar on every card, "Unassigned" flagged in Reports, workload by assignee | kanban-board.tsx (UserAvatar "Unassigned"); reports.ts; assets/reports-light |
| Missed priorities / deadlines | Priority icon + due date on cards (Urgent..Low), "Overdue" tile in Reports | kanban-board.tsx PriorityIcon; reports.ts "Overdue" |
| Scattered communication / unclear scope | Task detail: description, sub-tasks, checklist, comments with @mention, blocks/blocked-by relations | issue-detail-panel.tsx (relationTypes); assets/issue-detail-light |
| Sprints without capacity awareness | Sprints page: dates, progress %, developer capacity in story points, In Sprint vs Outside Sprint | components/projects/cycle-view.tsx, sprint-capacity.tsx; assets/cycles-sprint-light |
| Cost / complexity for small teams | Free to 8 members, all features | harga/page.tsx |

## Verified Features

- Drag-and-drop Kanban board: columns per status, drag a card to another column to update its status (dnd-kit PointerSensor, `moveIssue` in workspace store; page copy "Drag cards between columns to update their status."). Seen live: real pointer drag moved ENG-31 into In Review. Assets: kanban-board-light-1920x1080.png, kanban-board-dragging-light-1920x1080.png, kanban-board-after-move-light-1920x1080.png, kanban-board-dark-1920x1080.png, kanban-board-phone-1080x1920.png.
- Rich cards with visible work: task ID (ENG-xx), assignee avatar (or unassigned), priority icon and label, due date, colored label, per-column task count, "Add task" per column (components/board/kanban-board.tsx lines ~113-195). Seen in kanban-board-light-1920x1080.png.
- Customizable per-team workflow statuses: board columns come from team statuses sorted by position (kanban-board.tsx), editable via Settings ("Edit statuses", components/settings/status-order.tsx); Workflow page diagrams statuses and transitions with task counts. Seen in workflow-light-1920x1080.png (Backlog, Ready, In Progress, In Review, Done, Cancelled).
- Task detail with collaboration: status, priority, multiple assignees, project, sprint, labels, planned start/due date, story points, description (rich text), sub-tasks, relations (blocks, blocked_by, duplicate, related), checklist, attachments (SharePoint link), activity feed and comments with @mention (components/issues/issue-detail-panel.tsx, mention-textarea.tsx). Seen in issue-detail-light-1920x1080.png.
- Sprints (UI label "Sprints", code "cycles"): date range, task count, progress bar (25% in demo), developer capacity vs planned story points, In Sprint / Outside Sprint lists with add/remove (components/projects/cycle-view.tsx, sprint-capacity.tsx; docs mention in /fitur). Seen in cycles-sprint-light-1920x1080.png.
- Reports for visibility and bottlenecks: Overview (open, in progress, overdue, unassigned tiles; completed per week; project health; workload by assignee/priority; aging), Sprints and Flow tabs, with honest "Partial history" notice (lib/server/reports.ts, app/(workspace)/[workspace]/reports/page.tsx, docs/TIMELINE_AND_REPORTS.md). Seen in reports-light-1920x1080.png.
- Projects and Timeline: tasks grouped into projects with target dates; Timeline plots projects, sprints and tasks on a week/month/quarter axis (components/planning/timeline-view.tsx). Seen in timeline-light-1920x1080.png, projects-light-1920x1080.png. (Project Schedule/Gantt with WBS and dependencies also exists: docs/SCHEDULING.md, components/scheduling/*; source-verified only, not captured.)
- Small-team onboarding: free up to 8 members, /register path, email invitations, ClickUp CSV import (max 500 tasks per batch), usable on mobile browser (harga/page.tsx, fitur/page.tsx, components/import/clickup-import-panel.tsx). Phone layout seen in kanban-board-phone-1080x1920.png and issues-list-phone-1080x1920.png.

## Unverified / Claimed (do not state in the video)

- WIP limits: no code found enforcing column limits. The /fitur page says "batas pekerjaan berjalan merupakan kesepakatan manual tim". Do not claim WIP limits; "bottleneck visible" must come from card counts piling up in a column.
- Guarantees of "successful project", on-time delivery or percentage improvements: no source. Phrase outcomes as visibility ("tim melihat alur kerja sampai selesai").
- Cloud file upload: "segera hadir" per pricing page; only SharePoint links work today.
- Swimlanes, board column drag-reorder, card drag within column ordering: not found.
- Gantt/Schedule screens: source-verified only (no authenticated capture of /schedule).
- Real production metrics/customers: none in repo; no testimonials.

## Recommended Kanban demonstration arc (30 s, 9:16)

1. 0-3 s Hook/problem (Indonesian kinetic type): "Kerjaan tim berantakan? Status entah di mana?" (invisible work).
2. 3-8 s Reveal board: kanban-board-light (crop/zoom to columns Backlog > Ready > In Progress > In Review > Done); labels showing assignee, priority, due date answer "siapa, apa, kapan".
3. 8-15 s Move cards: use dragging/after-move frames (or rebuild the drag as motion with the real UI): card ENG-31 lifts and drops into In Review; counts update.
4. 15-20 s Bottleneck visible: In Review/In Progress piling up (In Review goes to 3, shown in after-move and workflow diagram); callout "Hambatan langsung terlihat". Optionally Reports tile (Overdue 3, Unassigned 1) as demo values.
5. 20-25 s Collaboration/detail + sprint: issue-detail (assignee, priority, sprint, comment @mention, blocks/blocked_by) then sprints progress bar.
6. 25-27 s Outcome: cards land in Done column, sprint progress; "Proyek selesai, tim tetap sinkron" (visual, no numeric guarantee).
7. 27-30 s CTA (see below).

## CTA recommendation for agile squads

- Primary: "Mulai gratis untuk squad Anda" / "Gratis sampai 8 orang. Tanpa kartu kredit." with URL "kanbankita.my.id" and button text "Buat akun" or "Mulai gratis" (the real CTA path is /register; site buttons read "Mulai dengan tim Anda", "Mulai gratis", "Buat akun").
- Supporting chips (all verified): Gratis sampai 8 orang, Bisa dibuka di browser HP, Tanpa instalasi, Panduan berbahasa Indonesia.
- Squad framing: "Sprint, board, dan prioritas di satu tempat." Avoid comparative price claims in the video; the site's comparison table is date-stamped (31 Oct 2026) and may change.

## Branding

- Name: KanbanKita. Logo: no image file; inline SVG BrandMark in apps/web/src/components/marketing/brand-mark.tsx (three rounded vertical bars of different heights, 24x24 viewBox, bars x=3/9.5/16, heights 16/11/14, rx 1.5), shown white on a green tile (.mk-logo). Also apps/web/public/apple-icon.png, favicon.ico, social-preview.png.
- Colors (apps/web/src/app/globals.css): primary green #087f5b (light), background #f6f8f7, primary-foreground #ffffff; dark theme primary oklch(0.78 0.15 163) (mint), background oklch(0.158 0.004 265). Status colors seen in UI: Backlog grey, Ready blue, In Progress amber, In Review purple, Done green, Cancelled red. Priority: Urgent red, High orange.
- Fonts: Geist (sans) and Geist Mono (IDs/numbers) per globals.css.
- Tone: friendly, practical, plain Indonesian addressing small teams ("tim kecil", "Anda"), English PM terms kept (Board, Sprint, Backlog, Task). No hype.

## Asset inventory

See UI_ASSET_MANIFEST.md and assets.json for the full list with hashes. Summary (all demo data, fictional "Acme Product" workspace):

| File | Shows | Resolution |
|---|---|---|
| kanban-board-light-1920x1080.png | Full board | 1920x1080 |
| kanban-board-dark-1920x1080.png | Board, dark theme | 1920x1080 |
| kanban-board-dragging-light-1920x1080.png | Card mid-drag into In Review | 1920x1080 |
| kanban-board-after-move-light-1920x1080.png | Board after move | 1920x1080 |
| kanban-board-phone-1080x1920.png | Mobile board | 1080x1920 |
| issues-list-light-1920x1080.png / issues-list-phone-1080x1920.png | Tasks list | 1920x1080 / 1080x1920 |
| issue-detail-light-1920x1080.png | Task detail dialog | 1920x1080 |
| cycles-sprint-light-1920x1080.png | Sprints | 1920x1080 |
| workflow-light-1920x1080.png | Workflow diagram | 1920x1080 |
| reports-light-1920x1080.png | Reports overview | 1920x1080 |
| timeline-light-1920x1080.png, projects-light-1920x1080.png | Timeline, Projects | 1920x1080 |
| kanbankita-board-light.png | Legacy homepage board screenshot | 1440x960 |

Desktop shots are 1920x1080 (landscape): in a 1080x1920 frame use them as tilted/cropped UI cards or zoom into the board columns (text remains sharp at 2x crop only partially; for hero crops prefer the phone captures, which are native 1080x1920 at DPR 2). Fonts render as Geist.

## Language notes (Bahasa Indonesia)

- Video copy in Indonesian; keep established English PM terms as the site does: Board, Kanban, Sprint, Backlog, Task, Workflow. Suggested: "Alur kerja", "hambatan", "prioritas", "penanggung jawab".
- The app UI itself is English (columns, buttons, "Drag cards between columns...") with English fixture card titles. Do not present these as Indonesian; overlay Indonesian captions/callouts rather than editing screenshots, or rebuild illustrative UI clearly mirroring the real design with Indonesian card titles (label as illustrative).
- Pricing numbers use Indonesian format: Rp 299.000.

## Limitations and assumptions

- No real/demo production instance or credentials were available (no env files). I ran the app locally against a throwaway Postgres (podman/docker, tmpfs, torn down after) using the repo's E2E seed fixtures; its demo login lives in tests/e2e/env.ts and was not recorded here. The drag/move mutated only that throwaway DB.
- Data is fixture data: English titles, fictional people. Some demo dates are in the past relative to today (2026-11-06), so Overdue = 3; Sprints shows a "Planning incomplete" capacity warning (no job roles in fixture); the detail dialog description/comments are empty.
- Reports show "Partial history" and mostly zero throughput bars; avoid using them as success proof.
- Card ordering inside columns is not user-controlled; drag only changes column.
- Capture tooling lives in motion-graphics/tools/capture-kanban.ts (reuses repo test seed; reads no app source changes). The dev run created build cache apps/web/.next-e2e (gitignored build artifact), no source files modified.
