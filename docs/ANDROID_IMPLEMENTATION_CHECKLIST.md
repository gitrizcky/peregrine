# Android implementation checklist and agent handoff

Last updated: 2026-10-21 (Asia/Jakarta). Status: core implementation complete and local automated checks passing; **not pilot-release ready**. All changes are currently uncommitted. Read this file together with `docs/ANDROID.md`. Preserve the user's Android-first, later-iOS scope, cached reading only, launch push notifications, and private existing-team pilot.

## Implemented

- [x] Expo SDK 55 / React Native 0.83 / TypeScript mobile workspace with Expo Router, npm workspaces, and Turborepo integration.
- [x] Native login, four tabs, workspace/team selection, task lists/filters/search, task create/edit, assignees/labels/dates, project/cycle browsing, task relations/subtasks, comments and explicit mention selection.
- [x] Shared Zod mobile contracts and typed HTTP client in `packages/types/src/mobile.ts` and `packages/api-client`.
- [x] `/api/v1` REST dispatcher and Next.js catch-all Route Handler.
- [x] Shared task/comment transaction services used by web Server Actions and mobile API; bulk web updates use the same task service.
- [x] Workspace access checks, reference/date validation, primary/multiple assignee normalization, paginated reads, JSON errors, and idempotent task/comment POSTs.
- [x] Separate hashed mobile sessions with 30-day expiry, SecureStore credentials, database-backed login throttling, logout/device cleanup.
- [x] Query persistence scoped by backend/account/workspace, 24-hour read-cache limit, connection-aware saves, foreground/reconnect refresh, offline logout revocation retry.
- [x] Explicit mention IDs from web and mobile; transactional assignment/mention outbox.
- [x] Node notification worker, per-device delivery records, Expo receipt handling, retry/backoff, invalid-token disabling, access/preferences checks, leases, and pause switch.
- [x] Additive Drizzle migration `0009_mobile_companion.sql` and matching schema snapshot generated.
- [x] Render worker blueprint, EAS profiles, environment example, runbook, Maestro smoke/offline flows.
- [x] API integration tests, mobile login/cache-policy tests, and worker policy tests written.

## Verification completed

- [x] `npm run typecheck`: all six workspaces pass.
- [x] `npm run lint`: all six workspaces pass without warnings.
- [x] `npm test`: web, mobile, worker, API client, and shared-package checks pass. Current suites: 16 web tests, 8 mobile tests, 8 worker tests, 4 API client tests (36 total).
- [x] Android production JS/Hermes bundle export passes with Expo SDK 55.
- [x] Expo native dependency validation passes using the installed SDK map. React 19.2.4 is intentionally excluded from exact-version checking to share the patched React version with web; SDK 55's baseline is 19.2.0. Online validation remains advisable when preparing EAS builds.
- [x] Full `E2E_WEBPACK=1 npm run e2e -- --workers=1`: **82 passed**, including all new mobile API cases and existing web workflows.
- [x] Migration applies to the disposable E2E database; reference/date validation, concurrent idempotency, reporting-history preservation, assignees, mentions, pagination, throttling, and logout/device cleanup pass integration tests.
- [x] Worker transport tests cover skipped/revoked access, send tickets, restart receipt lookup, invalid tokens, and temporary provider failure.
- [x] Worker startup/heartbeat SQL smoke check passes against E2E PostgreSQL with `PUSH_ENABLED=false`; no notifications sent.
- [x] Lifecycle review: serialized cache writes prevent post-logout re-persistence; saved selection restores before screens mount; project/cycle/task navigation carries workspace scope; unauthorized reads display errors; filter controls scroll on small screens.
- [x] Native HTTP client uses AbortController plus a timer, because React Native's AbortSignal lacks the browser timeout helper. Non-JSON auth failures still trigger credential cleanup.
- [x] Task edits compare against the form's original values so background refreshes cannot cause untouched fields to be overwritten.
- [x] New code formatted; `git diff --check` passes.
- [x] Dependency audit reviewed. Residual advisories remain in the installed Expo/Jest/build toolchain and existing web tooling; broad automated downgrade recommendations were not applied. See Remaining engineering/release work below.

Earlier failures were resolved: Jest renderer hoisting, Babel's nested Expo Router detection, API fixture deletion order, and an existing reporting-timezone test matching unrelated status regions. The timezone test now scopes its locator to the timezone form. These are no longer open debugging tasks.

## External release gates (not completed)

- [ ] Configure an actual Expo/EAS organization/project and environment IDs.
- [ ] Configure Firebase Android app, Google services file, FCM credentials, and Expo push security token if used.
- [ ] Deploy migrations/backend/worker to staging; enable `PUSH_ENABLED` only after configuration.
- [ ] Create and install a signed EAS development/preview APK.
- [ ] Run Maestro on an Android emulator/device. Android SDK/adb/Maestro were not found in the shell during initial inspection.
- [ ] Verify physical-device push from web/mobile assignments and mentions, denied permission, foreground/background/terminated taps, invalid tokens, worker restart/recovery, logout/account switching.
- [ ] Verify accessibility, large fonts, small screens, Android back/keyboard behavior, dark/light themes, and interrupted saves.
- [ ] Distribute to private pilot after all acceptance gates pass. iOS and public Play launch are deferred.

## Commands and environment notes

- `npm run typecheck`; `npm run lint`; `npm test`.
- `EXPO_PUBLIC_API_URL=https://example.com npm run build -w @peregrine/mobile` checks bundle generation only; example.com is not a real backend.
- `npm run e2e:db` starts only the disposable database; never reset the development/production database.
- `E2E_WEBPACK=1 npm run e2e -- --workers=1` uses the same production app/tests with Webpack. Turbopack failed opening its internal socket even outside the sandbox. The optional flag was added to `tests/e2e/serve.mjs`.
- npm network installation and container commands required sandbox escalation. No automatic approval rejection occurred. Do not print `.env.local` or credential files.
- `apps/mobile/.env.example` is intentionally includable despite root environment-file ignore rules; ensure it appears in the final diff.
- Notification delivery is at least once. Cached data uses AsyncStorage, not app-level encryption. Offline logout clears local data immediately but remote session/device revocation necessarily waits for reconnection.

## Remaining engineering/release work and next-agent steps

1. Read `docs/ANDROID.md` for environment setup, HTTP endpoints, cache/session behavior, worker operation, and EAS build commands. All implementation is present in the working tree and uncommitted; do not recreate the app or migration.
2. Configure EAS/Firebase/staging credentials, run an actual Android development/preview build, and complete the external acceptance gates above. No signed APK was created and no real push was sent during this session.
3. Execute Maestro smoke/offline flows and physical-device checks. Unit and bundle checks do not prove device lifecycle, accessibility, or push delivery. Add regression tests for any issues discovered there.
4. Resolve or explicitly track current dependency advisories before release. `npm audit` identified unpatched `braces` and `node-forge` chains in CLI/build tooling and existing Vite/tooling advisories. The registry's suggested fixes include incompatible downgrades; do not run `npm audit fix --force`. Consider a coordinated Node/Expo SDK upgrade if patched supported versions require it.
5. Consider splitting the REST dispatcher by resource as the API grows. The current centralized handler uses shared services and is covered by integration tests; a large architecture rewrite is not required for the pilot.
6. Keep this checklist updated with actual EAS/device results, any bugs, and deployment state. Backend/production migrations have **not** been deployed.

## Latest local verification artifacts

- `/tmp/peregrine-final-e2e.log`: full browser/API suite, 82 passed.
- `/tmp/peregrine-final-all-tests.log`: final combined unit run, 36 tests passed across all workspaces.
- `/tmp/peregrine-final-export.log`: final successful Android bundle export after native lifecycle, filtering, and HTTP compatibility fixes.
- `/tmp/peregrine-final-lint.log`: successful workspace lint.
- `/tmp/peregrine-audit.json`: audit details; contains dependency metadata, not application credentials.
- `/tmp/peregrine-worker-smoke.log`: worker startup/heartbeat check with push disabled against E2E PostgreSQL.

Temporary logs may not survive another environment. The durable result is this checklist and the committed-test definitions; rerun commands if logs are absent.
