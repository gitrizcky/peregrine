# Project schedules and WBS

Open **Projects → Schedule**, or choose **Create and draft WBS** when creating a project. The schedule uses existing KanbanKita tasks. A task keeps its ID, identifier, discussion, status, assignments, sprint membership, and history when scheduling changes.

## Draft, review, and Apply

Valid edits autosave to one private backend draft per user/project. Drafts can be recovered across sessions and devices while project access remains available. They do not change shared tasks. **Undo** restores up to 30 previous valid draft states. Invalid edits leave the preceding valid draft and chart intact.

**Apply schedule** previews new/updated/unlinked task counts and publishes all changes in one transaction. Scheduling warnings require acknowledgment. A failed Apply commits nothing and retains the draft. Existing task views, Timeline, and the mobile API then read the same task dates.

Changes to project start/calendar or task names, dates, hierarchy, membership, creation, and deletion advance the shared schedule revision. A stale draft cannot overwrite those changes. Compare or export the private draft, then discard/reload the current project. Competing saves from another tab are also rejected. Execution status and assignment changes do not invalidate drafts or get overwritten by Apply.

**Remove** unlinks an existing task from the project and detaches its root from any parent that remains; it does not delete its comments or history. Removing a summary unlinks its subtree. A new draft-only task removed before Apply is never created. Existing permanent task deletion promotes direct children to roots and removes associated scheduling links. Moving a root task to another project moves its subtree; detach a child before moving it independently.

## WBS and scheduling behavior

- Indent/outdent and move sibling rows to build a nested WBS. Summary rows derive their dates from descendants, with working duration measured over the resulting span, rather than summing parallel work. Summary status/progress remains KanbanKita's existing execution model.
- Dependencies connect executable tasks and milestones. Use milestones to represent phase handoffs; summary dependencies are rejected. A leaf with dependencies cannot become a summary until its incoming/outgoing scheduling links have been removed explicitly.
- Predecessor input supports `2FS`, `2SS+2d`, `3FF-4h`, `4SF+1d`, and comma-separated links. An omitted type means FS. Rows immediately resolve to task IDs. Collapsing branches preserves row numbers, and reordering updates displayed references.
- Automatic tasks start as early as dependencies allow, bounded by the project start. FS constrains successor start to predecessor finish; SS constrains start to start; FF constrains finish to finish; SF constrains finish to start. Lag/lead uses working time.
- Manual tasks preserve their fixed local start/finish. Editing duration keeps the start and calculates a new finish. Editing finish derives duration. A zero-duration milestone has identical start and finish. Nonworking manual boundaries and fixed dates before project start are preserved with warnings.
- A manual dependency conflict does not move a fixed commitment. The warning identifies the affected tasks; Apply requires acknowledgment. CPM/float is unavailable while dependency conflicts remain. For feasible plans, automatic-task total float uses a backward pass with manual anchors. Fixed manual tasks have no float/critical classification; summaries highlight when descendants are critical.
- The project target is the commitment, while forecast finish is calculated separately. An overrun is displayed without changing the target. The committed start cannot be after the target under KanbanKita's existing date constraint.

## Calendar and precision

There is one project calendar: Monday–Friday, 08:00–12:00 and 13:00–17:00, eight hours per working day. Add holiday dates in the calendar toolbar. No national holiday feed is assumed. Calendar arithmetic uses UTC solely as a timezone-independent date representation; scheduling times are local calendar labels, not UTC instants or execution timestamps.

Manual working durations are derived again when holidays change while fixed boundaries remain intact. A manual span entirely outside working time retains its nominal duration with a calendar warning.

Durations and lag use whole working minutes, displayed in working days (480 minutes). Fractional days and hour-based lag are supported. Automatic starts skip nonworking periods; a finish exactly at a workday boundary displays the preceding day's 17:00. A milestone following such a finish stays at that finish instant. Existing date-only task fields retain date projections; precise scheduling inputs remain in scheduling metadata.

The chart displays calendar dates, shades nonworking days, and shares vertical row positions with the grid. The grid and timeline can scroll horizontally. The timeline always shows a fixed window of 30 days, 12 Monday-based weeks, or 3 calendar months, independently of task duration. Previous/next controls move by a whole window; Project start returns to the initial window. Week and month windows align to the beginning of the project start week/month. Long task bars are clipped to the visible window, and the chart adapts to the available pane width. These are planned calendar dates, not actual execution dates.

## Existing projects and JSON

Scheduling is inactive until the project's first Apply. Merely opening Schedule or saving a private draft does not reschedule existing work. Dated tasks seed manual rows; missing endpoints seed a one-day range. Undated leaves seed one working day, including existing same-day tasks rather than inferring milestones. Existing parents become summary rows in the preview. Cross-project parent links require explicit detachment or task moves before Apply. Choose a project start before calculation.

Export downloads KanbanKita scheduling JSON version 1: project ID, project start, holiday calendar, task IDs/names, hierarchy/order, scheduling mode, duration, manual boundaries, and stable dependency links. Draft exports identify new, unapplied rows. Comments, statuses, assignees, and attachments are excluded.

Same-project restore requires IDs present in the current schedule, replaces matching scheduling inputs, and retains additional current tasks. Missing/deleted IDs require template import instead of silently resurrecting a task. Template import appends newly created tasks with remapped hierarchy and dependency IDs, preserving the destination project's start/calendar. Import preview requires confirmation and remains private until Apply. JadwalLab's sandbox JSON is not the KanbanKita import format.

Limits: 1,000 rows, including summaries; 500 KB JSON import; 0–3,650 working days per leaf and ±3,650 working days per lag; 10,000 working-day calculation horizon. Representative 200-task schedules are covered in engine and browser tests.

## Storage, migration, and release

Migration **0012_project_scheduling.sql** adds nullable project calendar settings, schedule revisions, task metadata, project-scoped dependency foreign keys, and owner-scoped private drafts. It adds revision/membership cleanup triggers without backfilling calculated dates or activating old projects. Existing reporting triggers continue recording transactional task history. Draft and schedule permissions follow workspace membership; archived teams are read-only.

Apply the migration with the existing backend release process (`npm run db:migrate`) before deploying the updated web app. The Render pre-deploy migration command already handles this. No production database or hosting changes are made by local verification. Retain additive tables/columns during application rollback; do not drop populated scheduling data. Nested tasks require the updated server validation, so prefer a forward fix after the feature is in use.

The pure `@peregrine/scheduling` package is adapted from JadwalLab commit `75f8531`. Browser preview and the server use the same calculation and validation functions. Shared backend task services also reconcile active schedules after normal web/mobile changes; CSV imports and bulk changes recalculate once per affected project.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run test:boundaries`. PostgreSQL integration tests run only when `SCHEDULE_TEST_DATABASE_URL` explicitly names a dedicated test database:

```bash
DATABASE_URL="$SCHEDULE_TEST_DATABASE_URL" npm run db:migrate
npm run test --workspace @peregrine/web -- src/lib/server/scheduling.integration.test.ts src/lib/server/scheduling-migration.integration.test.ts
```

The migration compatibility test creates and drops a temporary database named `schedule_upgrade_test_*` on that test PostgreSQL server; its role needs database creation permission. It upgrades a populated 0011 schema and verifies that original task/project data remains unchanged.

For production-built browser verification, set `E2E_DATABASE_URL` to a disposable test database and run `E2E_WEBPACK=1 npm run e2e -- --workers=1`. The harness resets that database, applies all migrations, seeds fixtures, and builds/serves an isolated `.next-e2e` output. The Web CI workflow runs these database and browser checks automatically.

## Boundaries

This release does not include baselines, resource leveling, per-task/resource calendars, configurable work shifts, summary dependencies, earned value, execution-driven remaining-duration calculation, or Microsoft Project file import/export. Board status changes do not rewrite the planned schedule. No full Microsoft Project compatibility is claimed: independent fixtures are tested, but licensed desktop reference-plan verification remains outstanding.

## Independent work hierarchy

After classification activation, `issues.parent_id` represents Epic/delivery/Subtask relationships and `issues.wbs_parent_id` represents arbitrary-depth WBS grouping. Schedule v1 JSON retains its `parentId` key as the WBS parent. Applying a draft never changes work types or work parents. New schedule rows become standalone Tasks; work-subtree removal must include all linked relatives or first detach the work relationship. See [work classification](WORK_CLASSIFICATION.md) for migration and rollout.
