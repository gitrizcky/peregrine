# UI asset manifest

Captured 2026-11-06 by running the real app (Next.js dev server on :3300) against a disposable local PostgreSQL (docker-compose.e2e.yml, tmpfs, torn down afterwards) seeded by the repo's E2E fixtures. No production system, credentials or customer data involved. The drag/move shots modified only that throwaway DB. Capture script: `motion-graphics/tools/capture-kanban.ts`.

| File | Shows | Resolution | Data |
|---|---|---|---|
| `assets/cycles-sprint-light-1920x1080.png` | Sprints page (UI label 'Sprints'): sprint dates, 25% progress, developer capacity warning, In Sprint / Outside Sprint lists. | 1920x1080 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/issue-detail-light-1920x1080.png` | Task detail dialog for ENG-31: status, priority, assignees, project, sprint, labels, dates, story points, description, sub-tasks, relations, checklist, attachments, activity/comments with @mention. | 1920x1080 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/issues-list-light-1920x1080.png` | Tasks list grouped by status with priority, labels, due date, comment count, assignee. | 1920x1080 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/issues-list-phone-1080x1920.png` | Tasks list, mobile 9:16. | 1080x1920 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/kanban-board-after-move-light-1920x1080.png` | Board after dropping ENG-31 into In Review (In Review count 3). | 1920x1080 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/kanban-board-dark-1920x1080.png` | Same board, dark theme. | 1920x1080 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/kanban-board-dragging-light-1920x1080.png` | Mid-drag: card ENG-31 lifted (DragOverlay) over the In Review column, which is highlighted as drop target. Captured by real pointer drag in throwaway DB. | 1920x1080 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/kanban-board-light-1920x1080.png` | Kanban board (Backlog, Ready, In Progress, In Review, Done), cards with ID, assignee avatar, priority, due date, label. Light theme. | 1920x1080 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/kanban-board-phone-1080x1920.png` | Board on a 540x960 @2x mobile viewport (9:16 native); columns scroll horizontally, only Backlog fully visible. | 1080x1920 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/kanbankita-board-light.png` | Homepage marketing screenshot of the board (copied from apps/web/public/screenshots/board-light.png), labeled demo data. | 1440x960 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/projects-light-1920x1080.png` | Projects list for the Engineering team. | 1920x1080 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/reports-light-1920x1080.png` | Reports overview: open/in progress/overdue/unassigned tiles, weekly completed bars, filters, partial-history notice. | 1920x1080 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/timeline-light-1920x1080.png` | Timeline view (projects, sprints, tasks on a date axis). | 1920x1080 | Demo (fictional 'Acme Product' workspace, English fixture data) |
| `assets/workflow-light-1920x1080.png` | Workflow diagram of statuses with task counts and transitions. | 1920x1080 | Demo (fictional 'Acme Product' workspace, English fixture data) |

Limits: app UI strings are English (Board, Backlog, In Progress, ...); card titles are English fixture text. Replace/overlay with Indonesian copy in video, or note as demo. Card detail shows an empty description/comments (fixture). The Sprints page shows a 'Planning incomplete' warning because the fixture has no job roles; crop or avoid it.
