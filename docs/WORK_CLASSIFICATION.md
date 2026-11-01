# Work classification and hierarchy

## Operator rollout

1. Deploy the version containing migration `0018_work_classification.sql` and run the normal `npm run db:migrate` workflow against the intended database. Existing workspaces keep their legacy behavior until reviewed activation.
2. Verify a current PostgreSQL backup and rehearse restoration into a separate database using the same application version. Retain the pre-migration backup until the pilot has been accepted.
3. A workspace Admin opens **Settings → Workspace → Work classification → Preview migration**. Review every changed parent and effective sprint membership. Invalid parents, cycles, cross-team/project links, descendant estimates, and inconsistent schedule references block activation.
4. Confirm the review and backup checkbox, then choose **Approve and activate classification**. Changes apply atomically. A changed inventory requires a fresh preview. Retrying a successful activation is harmless.
5. Smoke-check Epic creation, linked delivery work, sprint membership, estimates, reports and schedules. The activation timestamp and original parent/sprint relationships are retained in the migration audit.

For a backup rehearsal, use `pg_dump --format=custom` against the intended source and `pg_restore --exit-on-error --no-owner` against a **different, disposable destination database**. Compare workspace/issue identifiers and counts, comments, attachments, sprint links, schedule metadata/dependencies, and reporting-event history. Do not restore over a running workspace as a routine rollback.

After activation, old code that shares WBS and work parents is incompatible. Use forward fixes. If activation fails, its transaction rolls back. Restore the pre-change database only if a broader deployment failure requires recovery, while writes are stopped and with the compatible application version.

## Work structure

- Project is an optional existing container, not a work type.
- Epic groups Stories, Tasks and Bugs. Delivery items can also stand alone.
- Stories, Tasks and Bugs can contain Subtasks. Subtasks cannot contain children.
- All work relatives share a team and project (including no project).
- Epics use fixed Backlog, In Progress, Done and Cancelled statuses. Delivery retains the team's Simple or Enterprise workflow.
- Only delivery items carry direct points, allocations and sprint memberships. Subtasks inherit every sprint membership from their delivery parent.
- Epic progress excludes cancelled items; empty Epics show **No active work**. Missing estimates remain unestimated. Epic totals and Subtasks do not add delivery credit.
- Deleting an Epic leaves delivery items standalone. Deleting delivery work keeps its Subtasks as standalone Tasks, retaining inherited sprint memberships.

## WBS and API compatibility

`issues.parent_id` is the work-classification relationship after activation. `issues.wbs_parent_id` is independent scheduling structure, with arbitrary depth. Schedule v1 JSON continues to call its scheduling parent `parentId`; it maps only to the WBS field after activation. Indenting a schedule row never changes its work type.

A first project schedule is seeded from work relationships when no established WBS exists. Applied schedules retain their own grouping thereafter. New schedule rows are standalone Tasks. Removing scheduled work must include the complete linked work subtree or explicitly detach work relationships first.

Task create/patch accepts `workType` (`epic`, `story`, `task`, `bug`, `subtask`). It does not accept WBS edits. Creation without a type infers Task, Story under an Epic, or Subtask under delivery work. Updates preserve type unless an explicit conversion is submitted. Existing identifiers and URLs are unchanged.

## Historical reporting

New reporting snapshots include the work type. Historical snapshots without a type retain the original top-level-only interpretation. Work conversion, migration and reparenting do not fabricate completion transitions or change captured completion estimates. The Reports view displays the classification activation boundary.

## Verification

Normal checks: `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.

Database checks require a disposable database whose name contains `test` or `e2e`. Set `CLASSIFICATION_TEST_DATABASE_URL`, `ESTIMATION_TEST_DATABASE_URL`, and `SCHEDULE_TEST_DATABASE_URL` to that database before running web Vitest tests. Never point these variables at production or the ordinary development database.

Browser checks: `npm run e2e:db`, then `npm run e2e -- --workers=1`. Playwright resets only its guarded disposable E2E database, builds a separate production copy, and includes `tests/e2e/workspace/classification.spec.ts`.

For an isolated run of all web database suites, start the E2E PostgreSQL container and run `npm run test:classification`. This creates a uniquely named database, applies every migration, runs the tests with guarded database variables, and drops only that temporary database. It does not reset the shared E2E database.
