# Timeline and delivery reports

## Setup

Run `npm run db:migrate` against the intended database before starting the updated application. Migration `0007_charming_green_goblin.sql` adds planned dates, the workspace reporting timezone, and transactional reporting-history triggers. It also snapshots existing tasks and cycles. Migration `0008_narrow_shocker.sql` makes project target dates optional so undated projects can appear under Unscheduled.

The migration does not infer earlier status changes. Existing completed tasks have unknown completion dates, so historical views display **Partial history** for periods before tracking began. First-start durations are excluded when the actual start is unknown. Do not backdate baseline snapshots to manufacture historical delivery.

Workspace administrators can change **Settings → Workspace → Reporting timezone**. The default is `Asia/Jakarta`. Events remain in UTC; daily and weekly boundaries use this shared timezone, including daylight-saving changes.

## Timeline

Open **Timeline** in the sidebar. Projects, cycles, and tasks share a date axis, with Week, Month, and Quarter zoom. Filters, date, zoom, agenda mode, and cancelled visibility are preserved in the URL.

Tasks and projects can have an optional planned start. A single known date is a marker; two dates form a bar. Items with no dates appear under Unscheduled. Click tasks to edit their schedule in task details, or click a project/cycle to edit its dates. Use **Save dates** to persist both dates together. Dates in projects with an applied Schedule propagate through their scheduling dependencies. Unconfigured projects retain independent dates. See [project scheduling](SCHEDULING.md) for WBS, manual dates, private drafts, and supported calendar behavior.

## Report definitions

- **Current** health, project health, workload, and aging cards use live task state. The selected historical range does not change those cards.
- Delivery metrics count top-level tasks in legacy workspaces. After classification activation, they count Stories, Tasks, and Bugs, including those under Epics; Epics and Subtasks are excluded. Tasks are counted as completed when they are completed at the period cutoff and their latest actual completion occurred in the period. Reopening removes completion credit until the next completion.
- Lead time measures creation to completion. Time from first start measures the first recorded started transition to completion, not the planned start date. Percentiles use linear interpolation and display sample/exclusion counts.
- Cycle commitment is unfinished, non-cancelled membership immediately before cycle start. Later membership additions/removals are separate counts. Completion credit requires membership at completion and completed status at the cutoff.
- Removed work does not erase initial commitment. Work completed after cycle end does not become delivery within that cycle. Remaining unfinished membership at cycle end is carryover; reports never move tasks.
- Overlapping cycles can both receive credit for a task. Cycle totals are not additive. A shared task also appears under each assignee in workload; workspace totals deduplicate tasks.
- Administrative changes to workflow categories do not count as task completion. Actual transitions between statuses of the same category do not restart started time or create extra completion credit.
- Cycle schedule edits recalculate the cycle window and show a notice. Deleted-cycle history remains available in Reports.
- Click counts/chart elements for contributing tasks, paginated 25 at a time. Historical filters use attributes at the relevant cutoff; current cards use current attributes.

## Storage and verification

`peregrine.reporting_events` stores immutable task snapshots and cycle schedule events. Database triggers capture mutations in the same transaction as task and membership changes, including board moves, bulk changes, direct server actions, and deletion. Baseline and configuration events are distinct from actual transitions. No scheduled snapshot worker or external reporting service is needed.

Reporting queries retrieve the last snapshot before the requested window plus events within that window. Raw history stays on the server. Drilldowns return only the displayed page of tasks.

Run `npm run lint`, `npm run typecheck`, and `npm test`. The full `npm run e2e -- --workers=1` suite uses the dedicated E2E database and includes transactional history tests and Timeline/Reports browser coverage. It resets only the dedicated test database.

The deferred Discovery/AI feature is not part of this implementation.

## Classification boundary

Migration 0018 adds typed work snapshots. Old snapshots keep their original root-only interpretation; activation does not rewrite historical events or invent completion dates. Reports show the workspace activation date. Current totals use current work types, while historical totals use the type at their cutoff. Timeline can expand Epic → delivery item → Subtask relationships. See [work classification](WORK_CLASSIFICATION.md).
