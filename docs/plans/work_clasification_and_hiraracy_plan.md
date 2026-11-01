# Moovit work classification and hierarchy — first release

## Summary and agreed scope

Introduce five fixed work types across three levels while preserving Moovit’s existing delivery workflows:

```text
Project (existing optional container)
└── Epic
    ├── User Story
    ├── Task
    └── Bug
        └── Subtask
```

Stories, Tasks, and Bugs can each contain Subtasks and can exist without an Epic. Projects remain optional; related work must share the same team and project, including an unset project.

Agreed decisions:

- Defer Feature, custom work types, and configurable hierarchy depth.
- Give Epics a lightweight planning workflow.
- Preserve deeper WBS scheduling as a separate structure.
- Migrate existing roots to Tasks and descendants to Subtasks. Preview deeper nesting changes for administrator review before applying them.
- Keep discovery, feedback, release management enhancements, and new velocity/burndown charts outside this release.

Success means teams can organize delivery work under Epics without losing existing data, changing delivery workflows, or double-counting estimates and completed work.

## 1. Product behavior and interface

### Work types and hierarchy

| Type | Allowed parent | Allowed children | Direct estimate | Direct sprint membership |
|---|---|---|---|---|
| Epic | None | Story, Task, Bug | No | No |
| User Story | Epic or none | Subtask | Yes | Yes |
| Task | Epic or none | Subtask | Yes | Yes |
| Bug | Epic or none | Subtask | Yes | Yes |
| Subtask | Story, Task, or Bug | None | No | No; inherited |

- Reject invalid relationships, self-parenting, cycles, and cross-team/project parents.
- Subtasks require a parent. Detaching one explicitly converts it to a Task.
- Children inherit the parent’s team/project when created. Assignees, priorities, and statuses remain independently editable.
- Preserve the existing ability for delivery items to belong to multiple cycles. Subtasks display their parent’s effective cycle memberships.
- Completing a parent does not automatically complete its children.

### Workflows

- Epics use fixed **Backlog, In Progress, Done, Cancelled** statuses.
- Epic status remains manually controlled. Warn when closing an Epic with unfinished delivery items, but allow explicit confirmation.
- Stories, Tasks, Bugs, and Subtasks retain existing team status choices and existing workflow-check behavior.
- Enterprise checklist templates apply to Stories, Tasks, and Bugs, including those under an Epic. Exclude Epics and Subtasks from automatic template seeding.
- Epics do not receive enterprise CR document requirements.
- Type or parent changes must not erase existing checklists, attachments, comments, or deliverable evidence.

### Screens and navigation

- Add labeled type icons to creation dialogs, details, lists, board cards, search results, and sprint rows.
- Default ordinary creation to Task. “Add child” under an Epic defaults to Story; under a delivery item it creates a Subtask.
- Add Type and Epic filters to URL-backed filters and saved views.
- Add a team Epics view with owner, status, project, child counts, progress, and rolled-up points.
- Epic details show linked delivery items and a create/link-existing action.
- Delivery details show the parent Epic and Subtasks; Subtask details show their delivery parent.
- Parent pickers offer only valid destinations.
- Keep Epics out of the normal delivery board and sprint picker; manage their statuses in the Epics view.
- Keep the default task list focused on delivery items. Provide explicit inclusion of Epics/Subtasks through filters; expose Subtasks beneath their parent and in My Tasks.
- Use existing descriptions and checklists for acceptance criteria; dedicated acceptance-criteria fields are deferred.

### Type changes, moves, and deletion

- Allow Story ↔ Task ↔ Bug changes without losing estimates, sprint membership, or children.
- Allow other conversions only when the resulting hierarchy is valid. Reject incompatible children rather than silently reparenting them.
- Conversion to Epic/Subtask requires estimates and allocations to be cleared explicitly. Remove direct sprint memberships only after a preview and confirmation.
- Switching to/from Epic uses an explicit destination status in the appropriate workflow.
- Moving a root to another project moves its work descendants together, matching existing behavior. A child must first be detached or moved with its parent.
- Deleting an Epic leaves its delivery items intact and unparents them.
- Deleting a delivery item promotes surviving Subtasks to Tasks, retaining their effective sprint memberships.
- Single and bulk deletion show affected items before submission; no cascading deletion of child work.

## 2. Data model, services, and scheduling

### Public types and interfaces

Extend shared types and validation with:

- `workType`: `epic | story | task | bug | subtask`.
- `parentId`: exclusively the work-classification parent.
- `wbsParentId`: exclusively the scheduling parent, writable through scheduling operations.
- Status workflow scope: delivery or Epic.
- Derived response fields for effective sprint membership and Epic roll-ups.

Keep existing identifiers and task URLs. Use the existing issue records rather than introducing a separate Epic entity.

For compatible callers:

- Creation without `workType` defaults to Task without a parent, Story under an Epic, or Subtask under a delivery item.
- Updates omitting `workType` retain the existing type.
- Invalid legacy parent changes return an actionable validation error; updates do not silently change classification.
- Update every active mutation path, import, bulk action, serializer, search response, and client store.

### Shared validation and integrity

- Centralize type, hierarchy, workflow, and effective sprint rules in the server domain layer.
- Apply the same rules to ordinary edits, scheduling, imports, and bulk operations.
- Add database constraints for valid type values, estimate eligibility, parent existence, and status scope; enforce cross-record hierarchy rules transactionally with appropriate locking.
- Reuse existing permissions and archived-team restrictions. Classification adds no new role.
- Retain existing job-role restrictions for estimates and allocations.
- Scope every parent, sprint, project, and linked-item lookup to authorized team/workspace data.

### Separate WBS scheduling

- Store scheduling relationships in `wbsParentId`; schedule reads and writes must stop modifying work `parentId`.
- Preserve the scheduling engine’s arbitrary-depth hierarchy, dependencies, calendars, summary dates, and private drafts.
- Keep the existing schedule JSON `parentId` as a scheduling-only field, documenting its meaning and mapping it to `wbsParentId`.
- Seed a new project schedule from its work hierarchy once. Subsequent changes in either hierarchy do not automatically reorganize the other.
- New rows created through scheduling become standalone Tasks; indentation changes only WBS grouping.
- Existing rows show their work-type badge without making WBS position imply a work type.
- Removing scheduled rows from a project must preview and validate any resulting work-hierarchy conflict. Reject partial removal of a linked work subtree; support removing the complete subtree together.
- Project moves and deletions detach affected WBS edges and dependencies transactionally, preserving internal edges when the entire relevant group moves.
- Preserve existing draft revision checks and reject stale drafts with a refresh message.

## 3. Estimation, reporting, and migration

### Estimates and roll-ups

Replace “has no parent” checks with explicit delivery-type eligibility throughout capacity calculations, reports, workflow templates, and project progress.

- Stories, Tasks, and Bugs can carry points and allocations whether standalone or under an Epic.
- Epics and Subtasks cannot carry direct points or allocations.
- Epic point totals sum non-cancelled direct delivery children once.
- Show unestimated-child counts; never treat missing estimates as zero.
- Epic progress is completed non-cancelled delivery children divided by all non-cancelled delivery children.
- Empty or entirely cancelled Epics display “No active work,” not 100%.
- Project delivery totals exclude Epics and Subtasks.
- Sprint totals count delivery items once. Subtask completion does not independently earn delivery credit.

### Reporting history

- Include work type in new reporting snapshots and retain the type applicable at the historical cutoff.
- For older snapshots without a type, preserve the previous interpretation: roots counted as delivery work, parented items excluded.
- Migration, type changes, and reparenting must not manufacture completion events or reset actual start times.
- Preserve recorded completion estimates and existing reopening behavior.
- Historical reports retain historical classification; current views use current classification.
- Add a reporting note for the classification migration boundary where interpretation changes.

### Migration and compatibility

Implement an idempotent, administrator-reviewed migration workflow:

1. Add the new schema and migration-preview capability before enabling classification.
2. Inspect hierarchy depth, missing parents, cycles, cross-project relationships, estimates, sprint memberships, schedules, and drafts.
3. Present a deterministic preview:
   - Existing roots become Tasks.
   - Existing descendants become Subtasks directly under their original root.
   - Preserve original nesting as WBS relationships and in a migration audit record.
   - Subtasks adopt their root’s effective sprint memberships.
   - Existing historical events remain unchanged.
4. Show changed work parents and sprint memberships explicitly. Block on corrupt or ambiguous references; do not guess repairs.
5. After administrator approval, apply the reviewed changes transactionally. Reject a stale preview if affected data changed.
6. Record activation state per workspace and enable the new interface only after successful conversion.

Preserve IDs, titles, descriptions, ownership, dates, comments, attachments, existing statuses, and valid estimates. Do not infer Epics or Stories from labels or names.

Update ClickUp import to keep its existing parent-based Task/Subtask mapping; explicit import of additional types is deferred. Validate imports against the same hierarchy rules.

## 4. Implementation sequence and rollout

1. **Foundation:** shared types, status scopes, hierarchy helpers, database additions, and integrity tests.
2. **Scheduling separation:** migrate schedule relationships, adapt draft/apply flows, and verify date/dependency parity.
3. **Domain integration:** creation, editing, conversions, deletion, sprint inheritance, imports, and workflow behavior.
4. **Reporting:** type-aware estimates, capacity, progress, historical snapshots, and roll-ups.
5. **Interface:** type selection, hierarchy navigation, Epic view, filters, conversion previews, and migration review.
6. **Pilot and activation:** test on a representative workspace copy, review migration results, then activate workspace by workspace.

Use the existing Next.js/React conventions and local framework guidance before implementing UI changes. Document the classification rules, WBS distinction, migration process, and reporting behavior.

Before activation, verify a backup and restoration procedure. After activation, do not roll back to code that treats WBS and work parents as the same field. Prefer forward fixes; restoration is the fallback for a failed migration before normal use resumes.

## 5. Validation and acceptance criteria

### Automated coverage

- All permitted and forbidden type/parent combinations, including concurrent reparenting.
- Cross-workspace references, archived teams, invalid status scopes, and estimation permissions.
- Story/Task/Bug conversions, Subtask promotion, Epic conversion, subtree moves, and single/bulk deletion.
- Direct sprint assignment rejection for Epics/Subtasks; inherited membership follows parent changes.
- Simple and Enterprise workflows, including checklist seeding for Stories under Epics.
- Roll-ups with mixed completion states, cancellations, missing estimates, zero points, and empty Epics.
- Historical reporting before/after migration, reopening, re-estimation, and later reclassification.
- Migration with flat, two-level, deeper, corrupt, and concurrently modified data; repeated application and failure rollback.
- WBS indentation never changes classification; work reparenting never changes established WBS.
- Scheduling imports, drafts, dependency calculations, dates, and project moves remain consistent.

### End-to-end acceptance

A user can:

1. Create an Epic and attach a Story, Task, and Bug.
2. Estimate and assign those delivery items to a sprint.
3. Break a Story into Subtasks and see inherited sprint membership.
4. Use the existing enterprise delivery workflow without imposing it on the Epic.
5. Complete delivery items and see accurate Epic/project/sprint totals without double-counting.
6. Reorganize WBS independently of work classification.
7. Convert or delete work with a clear preview and no silent loss of child records.
8. Filter, search, and navigate types on desktop/mobile, with keyboard access and both themes.

Run lint, type checks, unit/integration tests, relevant Playwright coverage, and the production build. Run migration and database tests only against disposable test databases. Deployment is accepted after a pilot migration preserves record counts, identifiers, historical reports, and schedule results.


## 6. Technical implementation tracker and agent handoff

Last updated: 2026-11-01. Implementation and local verification are complete in the working tree. No application/production database migration or real-workspace activation has been performed.

### Implementation map

| Subsystem | Implementation and interfaces |
|---|---|
| Shared domain | `packages/types/src/index.ts`: `WorkType`, labels, allowed parent relationships, delivery eligibility, Epic roll-ups; optional activation/status-scope/derived fields retain legacy compatibility. `tasks.ts` accepts classification edits but never WBS edits. |
| Persistence | `0018_work_classification.sql`, its Drizzle snapshot/journal, and `schema.ts`: nullable preactivation types, independent WBS parents, status scopes, workspace activation, migration audit, estimate constraints, deferred hierarchy/deletion checks, deferred parent foreign keys (NOT VALID for existing legacy rows so corrupt links can be reviewed), sprint integrity, protected Epic statuses, typed reporting snapshots. |
| Migration review | `apps/web/src/lib/server/classification.ts` and classification actions: administrator authorization, deterministic inventory hash, reference validation, sorted team locks, stale-preview rejection, transactional flattening, fixed Epic statuses, idempotent activation/audit. |
| Work mutation | `server/work-hierarchy.ts`, `server/tasks.ts`, workspace/conversion actions: shared hierarchy validation, type inference, existing permissions, explicit conversion preview/confirmation, deletion promotion, retained inherited sprints, cross-project subtree moves. |
| Scheduling | `server/scheduling.ts`: schedule JSON `parentId` maps to WBS; classified indentation does not edit work parents; internal dependencies move with complete work subtrees; partial work removals are rejected; schedule-created Tasks receive delivery checklists. |
| Reporting | Type-aware estimation, capacity, workflow template seeding, project/Epic progress and historical filters. Older snapshots retain root-only semantics. Reports display the activation boundary. |
| Interface | Type selection/badges, Epic and Type URL filters, expandable Subtasks, inherited sprint display, conversion editor, delete preview, Epics route/sidebar, Settings migration review. Pending optimistic items show a saving state until they have persisted IDs. |
| Verification | `npm run test:classification` creates a unique temporary PostgreSQL database, migrates it, runs every web database suite, then drops only its database. New unit/integration/browser coverage supplements existing regressions. |

### Code checklist

- [x] Five work types and fixed three-level work hierarchy.
- [x] Compatible nullable legacy state until reviewed activation.
- [x] Independent WBS hierarchy and legacy schedule preservation.
- [x] Migration inventory includes tasks, projects, statuses, cycles, memberships, schedule metadata/dependencies, and private drafts.
- [x] Admin review, stale-preview protection, atomic activation, audit and idempotent retry.
- [x] Create/edit/type conversion, parent selection, subtree moves, single/bulk deletion, sprint authorization and inheritance.
- [x] New-team Epic statuses and protected fixed Epic workflows; delivery template replacement/reordering preserves Epic statuses.
- [x] ClickUp import uses delivery statuses and avoids direct sprint assignment to classified Subtasks.
- [x] Delivery estimates/allocations under Epics and roll-ups without double-counting.
- [x] Historical work types, completion evidence preservation, and visible migration boundary.
- [x] Creation/list/board/search/sprint/detail type labels; Epic list/details and navigation.
- [x] URL/saved-view filtering and nested Subtask navigation.
- [x] Server-action errors returned as reviewable messages for migration/conversion.
- [x] Persisted sprint updates prevent refresh/optimistic membership races.
- [x] Saving state prevents editing temporary optimistic IDs.
- [x] Operator documentation in `docs/WORK_CLASSIFICATION.md` and README links.

### Verification checklist

- [x] Final repository type checks and lint passed.
- [x] Root unit suites passed (107 web unit tests plus package tests; database suites intentionally skip without their guarded variables).
- [x] All web unit/database suites passed: **174 tests, 27 files, zero skipped**, using the isolated runner.
- [x] Drizzle schema generation reports no schema drift after 0018.
- [x] Disposable migration/activation pilot preserves original reporting-event prefix, legacy WBS plan, identifiers and work relationships.
- [x] Database tests cover invalid raw writes, concurrent parent conversion/attachment, cross-workspace access, archived teams, project moves/dependency retention, and classified schedule creation/checklists.
- [x] Fresh-build browser classification flow passes, including activation, hierarchy creation, sprint inheritance, Story → Bug conversion, deletion/promotion, filters and mobile layout.
- [x] Final focused Playwright run: **35 passed**, covering classification, planning, task editing, scheduling, reporting and responsive layouts.
- [x] Backup/restore rehearsal passed using only disposable PostgreSQL databases; all ten selected table counts and data digests matched.
- [x] Final root unit suites, lint, typecheck, isolated production build, schema-drift check and `git diff --check` passed.
- [ ] Real deployment: apply migration to the intended application database, verify its backup, then have an administrator review/activate each real workspace. This is an operator rollout step, not something agents should perform automatically.

### Verification evidence and continuation

Implementation is complete; the remaining unchecked item is real-environment rollout. A later agent should inspect `git status --short`, read `apps/web/AGENTS.md` and `docs/WORK_CLASSIFICATION.md`, and preserve unrelated marketing/auth/proxy/route-access/tsconfig changes and the load-testing plan. No commits were created.

| Check | Result | Local evidence |
|---|---|---|
| Every web unit/database suite | 174 passed, 27 files, zero skipped | `/tmp/classification-all-db-tests.log`; rerun `npm run test:classification` |
| Focused fresh-build browser suite | 35 passed | `/tmp/classification-e2e-verified.log` |
| Broader browser regression run | 107 passed before the final temporary-ID fix; its only failing case now passes in the focused suite | `/tmp/classification-e2e-final.log` |
| Root default unit suites | Passed; DB tests skip intentionally without guarded variables | `/tmp/classification-unit.log`; `npm test` |
| Type checks and lint | Passed across all four packages | `/tmp/classification-types.log`, `/tmp/classification-lint.log` |
| Final production build | Passed with `NEXT_DIST_DIR=.next-e2e` and disposable DB configuration | `/tmp/classification-build.log` |
| Drizzle snapshot consistency | No schema changes detected | `/tmp/classification-schema-check.log` |
| Backup/restore rehearsal | All ten selected table counts and digests matched | `/tmp/classification-restore.log` |
| Patch formatting | `git diff --check` passed | Rerun directly |

The backup rehearsal compared workspaces, teams, issues, comments, attachments, sprint links, schedule metadata/dependencies, reporting history and migration audit after restoration. The temporary restored database was removed; `/tmp/moovit-classification-e2e.dump` contains test-only data. Temporary all-suite databases are also removed by the verification runner.

To rerun the affected browser suite with a fresh isolated production build:

```bash
npm run e2e:db
npm run e2e -- tests/e2e/workspace/classification.spec.ts tests/e2e/workspace/planning.spec.ts tests/e2e/workspace/tasks.spec.ts tests/e2e/workspace/scheduling.spec.ts tests/e2e/workspace/timeline-reports.spec.ts --workers=1
```

To run every database suite independently of the shared browser-test database:

```bash
npm run test:classification
```

The runner creates a unique temporary database, applies every migration, enables all guarded suites and drops only that database. Supported variables are `CLASSIFICATION_TEST_DATABASE_URL`, `ESTIMATION_TEST_DATABASE_URL`, `SCHEDULE_TEST_DATABASE_URL` (not SCHEDULING), `WORKFLOW_TEST_DATABASE_URL`, `WORKSPACES_TEST_DATABASE_URL`, `MEMBERS_TEST_DATABASE_URL`, `EMAIL_VERIFICATION_TEST_DATABASE_URL` and `PASSWORD_RESET_TEST_DATABASE_URL`.

**Operator next steps:** verify the intended database and its backup, apply migration 0018 through `npm run db:migrate`, deploy the compatible application, then review and activate each workspace through Settings. New deferred parent foreign keys enforce future writes; existing legacy links remain unvalidated globally so the workspace preview can identify corrupt legacy records without silently repairing them. Activation is deliberately administrator-reviewed. Do not point test-reset commands at application/production databases or expose `.env.local` credentials.
