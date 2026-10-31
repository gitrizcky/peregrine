# Remove the unlaunched mobile app (plan A: delete, keep in git)

## Context
The Expo/React Native companion app (`apps/mobile`) was never launched, but it still costs money,
exposes surface and needs maintenance:
- **Live API.** The web service exposes `/api/v1` (mobile REST API with its own login) in
  production, with no users.
- **Idle worker.** `peregrine-notifications` runs on Render Starter ($7/mo) with push disabled. It
  still queries the database every 60 s, which keeps the Neon compute awake 24/7 and uses up the
  free tier's compute hours.
- **Maintenance.** There is a mobile CI pipeline, Expo/React Native dependencies (most of the local
  `npm audit` noise), and mobile tests.

Note: the vulnerabilities reported **during Render deploys are not from mobile**. The deploys are
pruned by `scripts/prepare-build.mjs`. The web bundle's two "high" findings are dev-only tooling:
`shadcn` CLI → express → body-parser, and `vitest` → vite. Step 7 addresses those separately.

**Decision (user):** delete the mobile app, its API and the push worker from `main`, after tagging
the current state so it can be restored. Keep database tables for now (no destructive migration).

## What must stay (used by the web app)
- `apps/web/src/lib/server/mobile/tasks.ts` and `errors.ts` are the **core task service**, used by
  `workspace-actions.ts`, `checklist-actions.ts`, `workflow-actions.ts`, `clickup-import.ts`,
  `estimation.ts`, `workflow-templates.ts`, `workspaces.ts` and integration tests. They move to a
  better location (step 3) rather than being deleted.
- Task schemas in `packages/types/src/mobile.ts` used by web: `taskCreateSchema`,
  `taskPatchSchema`, `commentCreateSchema`, `idSchema`, `dateOnlySchema` and the
  `TaskCreate`/`TaskPatch` types.
- The `login_limits` table: web email verification and password reset use it for rate limiting.
  Today the worker deletes its expired rows; step 4 moves that cleanup.
- `comment_mentions` inserts (cheap; useful for future in-app notifications).
- All database tables and their definitions in `packages/database/src/schema.ts`. Removing them from
  the schema would make `drizzle-kit generate` emit DROP migrations.

The web notification bell (`workspace-topbar.tsx`) reads only client store state, not
`notification_outbox`. Nothing in the web app depends on the push pipeline.

## Steps

### 0. Preserve
- `git tag mobile-archive` on the current `main` and push the tag. Restoring later is then
  `git checkout mobile-archive -- apps/mobile packages/api-client apps/notification-worker …`.

### 1. Delete mobile-only packages and docs
- `apps/mobile/`, `packages/api-client/`, `apps/notification-worker/`.
- `docs/ANDROID.md`, `docs/ANDROID_IMPLEMENTATION_CHECKLIST.md`.
- `.github/workflows/mobile.yml`, `.github/workflows/worker.yml`, and the mobile-artifact upload
  step in `.github/workflows/app-checks.yml` (`if: inputs.target == 'mobile'`).
- Mobile entries in `.gitignore` (`.expo/`, `apps/mobile/*`).
- Run `npm install` to regenerate `package-lock.json` without the Expo/React Native tree.

### 2. Remove the mobile API from the web app
- Delete `apps/web/src/app/api/v1/[...path]/route.ts`, `lib/server/mobile/api.ts` and
  `lib/server/mobile/auth.ts`.
- In `lib/server/mobile/tasks.ts`:
  - drop `idempotent()` (only `api.ts` calls it);
  - drop the two `notificationOutbox` inserts (assignment notification helper and the mention
    recipients in `commentTx`);
  - keep the `commentMentions` insert.

### 3. Move shared server code out of the "mobile" folder
- `lib/server/mobile/tasks.ts` → `lib/server/tasks.ts`, and `lib/server/mobile/errors.ts` →
  `lib/server/errors.ts`. Update the ~12 imports (`@/lib/server/mobile/…` and `./mobile/…`).
- Types:
  - Create `packages/types/src/tasks.ts` containing only the task schemas listed above.
  - Replace the `"./mobile"` export in `packages/types/package.json` with `"./tasks"`.
  - Update web imports from `@peregrine/types/mobile` to `@peregrine/types/tasks`.
  - Delete `packages/types/src/mobile.ts`. Its login, session, device, preferences, page and
    metadata schemas are mobile-only.

### 4. Replace the worker's housekeeping
- Of the worker's three cleanups, only `login_limits` still matters. `mobile_sessions` and
  `notification_outbox` stop receiving rows.
- Add an expired-row delete to the rate-limit code in `lib/server/email-verification.ts` and
  `lib/server/password-reset.ts`:
  `delete from login_limits where resets_at < now() - interval '1 day'`, run inside the existing
  transaction. Both files duplicate the same limit loop, so extract one `bumpLoginLimit(tx, …)`
  helper and put the cleanup there.

### 5. Build, boundary and deploy config
- `scripts/prepare-build.mjs`: `targets` keeps only `web`.
- `package.json`: drop `build:mobile` and `build:worker`.
- `scripts/check-boundaries.mjs`: remove the `@peregrine/mobile`, `@peregrine/notification-worker`
  and `@peregrine/api-client` rules and the mobile-specific import checks.
- `tests/tooling/boundaries.test.mjs`: remove the mobile cases. Keep a web/database case so the
  checker stays tested.
- `render.yaml`: remove the `worker` service.
- **Manual on Render:** removing a service from the Blueprint does not delete it. Suspend, then
  delete, `peregrine-notifications` in the dashboard (stops the $7/mo charge).

### 6. Tests and docs
- `tests/e2e/workspace/mobile-api.spec.ts`: delete.
- `tests/e2e/auth.spec.ts` (around lines 309 and 337): remove the `/api/v1/auth/login` assertions.
  Keep the web-login verification checks.
- `tests/e2e/workspace/story-points.spec.ts` (around lines 161–180): remove the API permission
  block. If no web-side test covers that permission rule, add one through the task detail UI.
- `lib/server/email-verification.integration.test.ts`: remove the `loginMobile`/`mobileActor`
  assertions (lines ~101–102 and 181–190).
- Docs:
  - `README.md`: remove the companion-app paragraph (~line 275) and the mobile/worker mentions
    (~line 79).
  - `docs/MONOREPO.md`: web, database, types and scheduling only.
  - `docs/DEPLOYMENT.md`: remove the worker sections and "mobile sessions are unaffected".
  - `docs/DEPENDENCY_SECURITY_REVIEW.md`: note the mobile removal.

### 7. Dev-tool audit findings (separate small change)
- Move `shadcn` out of `apps/web` devDependencies and use `npx shadcn@latest` when adding
  components. This removes the body-parser "high" finding from the web deploy.
- Upgrade `vitest` when a version with a fixed `vite` is available. The current finding only
  affects Windows (`launch-editor`).

## Later (not in this change)
- After a few weeks without needing mobile, add a migration that drops `mobile_sessions`,
  `mobile_devices`, `notification_preferences`, `notification_outbox`, `push_deliveries` and
  `api_idempotency`, and remove them from `schema.ts`. This is destructive, so confirm first and
  back up.

## Verification
- `npm run lint` (includes `check:boundaries`), `npm run typecheck` and `npm test`.
- `npm run test:boundaries`.
- Integration tests with the e2e Postgres: email verification, password reset, estimation,
  scheduling, workflow templates, members and workspaces.
- `npx playwright test` (full browser suite).
- `node scripts/build-deployment.mjs web` succeeds. `npm audit` in `.deploy/web` shows no
  Expo/React Native packages; after step 7 there is no high finding from `shadcn`.
- `grep -rn "api/v1\|@peregrine/types/mobile\|lib/server/mobile\|notification-worker\|api-client"`
  over `apps packages scripts tests .github render.yaml` returns nothing.
- After deploy:
  - `https://moovit.work/api/v1/auth/login` returns 404;
  - the Render dashboard has only `pmflow-web`;
  - Neon compute shows suspend periods (scale to zero) overnight.
