# Story points and developer capacity

Apply migration `0016_story_points_capacity.sql` through `npm run db:migrate`,
with `DATABASE_URL` configured for the target database, before starting the new
application version. Render's pre-deploy command runs this migration workflow.
Use the migration command rather than pasting the SQL file into Neon's editor:
the command also records successful migrations in `drizzle.__drizzle_migrations`.
It adds nullable task estimates and workspace job roles, JSON allocations, team
member defaults, and sprint capacity records. Existing access roles, tasks, and
task-count reports are preserved. Existing estimates, capacities, and job roles
start unset; no production data is inferred.

## Recovery after running 0016 manually

If 0016 was executed in Neon's SQL Editor but Drizzle's latest recorded timestamp
is `1793214495067` (migration 0015), the schema may already be installed while
Drizzle still considers 0016 pending. The tracking table's serial `id` is not the
migration filename number. Notices that the `drizzle` schema or tracking table
already exist are normal; look for subsequent errors to confirm deployment failure.

1. Cancel an in-progress Render deployment.
2. Open the exact Neon branch and database used by Render's `DATABASE_URL`.
3. Run the entire [recovery SQL](../scripts/sql/reconcile-0016-story-points.sql)
   in the SQL Editor. It checks columns, constraint definitions, function bodies,
   enabled history triggers, and task snapshots before adding the missing tracking
   row. It changes no application data or schema. Failed checks abort the recovery;
   inspect the reported mismatch before proceeding.
4. On success, the result contains `created_at = 1793274035277`. Redeploy Render;
   its normal migration command will skip 0016. Running the recovery again with
   the correct row already present makes no changes.

This script is specific to the checked-in versions of migrations 0015 and 0016;
it is not a general migration-baselining command.

## Setup

1. A workspace **Admin** opens **Settings → Members** and assigns job roles,
   including their own if they will manage estimation. The displayed access
   role is the stored workspace role, separate from the job-role dropdown.
2. **Project Managers**, **Solution Architects**, and **Tech Leads** can edit
   estimates, allocations, and capacity. Admin access by itself is insufficient.
3. **Tech Leads** and **Developers** receive point allocations. They must be
   assigned to the task and belong to its team. QA Lead and QA roles are available
   for member management but do not participate in point allocation.
4. Estimate a delivery task during creation or through **Edit story points** in its
   details. Allocate manually; for example, an 8-point task can be split 5/3.
   Subtasks are implementation steps and are not estimated separately.
5. Open **Sprints → Developer capacity** to set this sprint's capacity and a
   default for future sprints. Defaults are copied when a sprint is created.
   Changing a default never changes existing sprints, including those that
   predate this feature; set their capacity explicitly.
6. Use **Display → Story points** to show/hide the task-list property. Sprint
   rows show it by default. The capacity panel is responsive and includes task
   drilldowns and planning-gap lists.

## Meaning of the numbers

All values are nonnegative whole numbers. Blank estimates are **unestimated**,
not zero. Blank capacity is **not set**; zero capacity means **unavailable**.
Allocations may total less than the estimate, but never exceed it. Removing an
assignee, team membership, or eligible job role releases their share into
**Unallocated SP** without redistributing it.

For the selected team and sprint, planned points include allocated parent tasks
in all non-cancelled statuses. Completed points are the completed subset;
remaining points are planned minus completed. Each task is counted once in that
sprint. Utilization is planned divided by capacity: below 100% is under capacity,
100% is at capacity, and above 100% is over capacity. A developer with zero
capacity and positive allocation is over capacity, without a percentage.

Unestimated tasks and unallocated points are listed separately. **Planning
incomplete** means utilization reflects known allocations only. The panel shows
current planning values; it is not a historical velocity report and does not
combine overlapping sprints from different teams.

## History and compatibility

Task snapshots now include story points and allocations. Completion captures its
own point values so later re-estimation does not overwrite completion credit;
reopening clears the current completion credit and a subsequent completion
captures new values. Existing status, sprint-membership, cancellation, and
deletion history remains intact. Role and capacity changes are recorded in the
same reporting-event stream. Older events have unknown point values; the
migration adds a new observation without rewriting those events.

Web actions and mobile API mutations share the same authorization and validation.
Older clients can omit the new fields without clearing them. Mobile UI changes,
point-based velocity, and burndown charts are deferred.

## Verification

Use a disposable PostgreSQL database with `test` or `e2e` in its name. Set
`ESTIMATION_TEST_DATABASE_URL` and run the estimation integration and migration
tests in `apps/web/src/lib/server/`. Pure capacity calculations are tested in
`apps/web/src/lib/estimation.test.ts`. Browser coverage lives in
`tests/e2e/workspace/story-points.spec.ts` and uses the existing disposable E2E
setup. Never run these reset/migration tests against production Neon.

## Work classification compatibility

After migration 0018 and administrator-reviewed workspace activation, Stories, Tasks, and Bugs can carry direct estimates and allocations even when they belong to an Epic. Epics roll up those values; Subtasks remain implementation steps without separate estimates. Sprint capacity counts delivery items once and excludes Epic roll-ups and Subtasks. Unactivated workspaces retain the original parent-only estimation behavior. See [work classification](WORK_CLASSIFICATION.md) for rollout and conversion rules.
