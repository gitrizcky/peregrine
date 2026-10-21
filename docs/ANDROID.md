# Peregrine Android companion

The native app lives in `apps/mobile`; the existing Next.js server provides `/api/v1`. PostgreSQL remains the source of truth. Web and mobile task creation, task updates (including bulk web updates), and comments share transaction services. Migration `0009_mobile_companion` is additive and preserves reporting triggers.

## Local development

Use Node 20.19.4 or newer within the Node 20 line and npm 10. Expo SDK 55 is pinned to fit this repository's Node runtime. React is aligned with the web workspace at 19.2.4 (intentionally excluded from Expo’s exact 19.2.0 baseline check); native modules use SDK 55-compatible versions. Install from the repository root with `npm ci`.

1. Start the normal development database and run `npm run db:migrate` against the intended development database, then `npm run dev -w @peregrine/web`.
2. Copy `apps/mobile/.env.example` to `apps/mobile/.env.local`. An Android emulator reaches the host server at `http://10.0.2.2:3000`. Physical devices need a reachable LAN address or HTTPS staging URL.
3. Run `npm run dev -w @peregrine/mobile`. Use a development build (`npm run android -w @peregrine/mobile`) with Android Studio/SDK installed, or use EAS development builds. Android push requires a development/release build and a physical device; Expo Go is insufficient.
4. Sign in with an existing Peregrine account. Account provisioning, password recovery, administration, and planning remain web responsibilities.

## API contract

All protected endpoints require `Authorization: Bearer <opaque session token>`. Web cookies do not authenticate mobile API calls. Errors use `{ error: { code, message } }`; auth failures are 401, workspace denials 403, missing resources 404, invalid input 400, conflicting retry keys 409, and throttled login 429.

| Endpoint | Methods | Purpose |
| --- | --- | --- |
| `/api/v1/auth/login` | POST | Existing email/password → token, user, expiry |
| `/api/v1/auth/logout` | POST | Revoke session and cascade-delete device registrations |
| `/api/v1/workspaces` | GET | User's accessible workspaces |
| `/api/v1/workspaces/:id` | GET | Workspace, teams, members, statuses, labels |
| `/api/v1/tasks` | GET, POST | Paginated task list or task creation |
| `/api/v1/tasks/:id` | GET, PATCH | Detail, subtasks/relations, or changed fields |
| `/api/v1/tasks/:id/comments` | GET, POST | Paginated comments or comment with explicit mention IDs |
| `/api/v1/projects`, `/api/v1/cycles` | GET | Paginated browsing |
| `/api/v1/projects/:id`, `/api/v1/cycles/:id` | GET | Detail |
| `/api/v1/search` | GET | Scoped full-text task/project search |
| `/api/v1/devices` | PUT, DELETE | Register Expo push token or unlink this session's devices |
| `/api/v1/preferences` | GET, PUT | Assignment/mention toggles |

Collection reads require `workspaceId`; optional `teamId` narrows the scope. Task filters include `mine=true`, `statusId`, `priority`, `assigneeId`, `labelId`, `projectId`, `cycleId`, `parentId`, and `q`. Pages contain `{ items, nextCursor }`, with at most 50 items and an opaque-to-clients cursor. Ordering includes a unique ID tie-breaker; concurrent inserts can shift offset pages. The app deduplicates task rows by ID and refreshes on foreground.

Task/comment POSTs require an `Idempotency-Key` of 16–128 ASCII letters, digits, `_` or `-`. The client retains the same key while retrying the same submitted payload. A transaction advisory lock serializes duplicate requests; committed responses remain associated with the account. Reusing a key for another payload fails. Changes to the same task field use the last accepted write. Unchanged fields are omitted from PATCH.

Date-only fields use `YYYY-MM-DD`; event timestamps use UTC ISO strings. Multiple assignees are canonical; the first is mirrored to the legacy primary assignee. Existing primary-only tasks are normalized in API responses.

## Offline and sessions

Sessions last 30 days and store only hashed tokens on the server. SecureStore holds credentials. Ordinary query data uses AsyncStorage and is **not encrypted by this app**. Cache keys include backend and account; queries include workspace scope. Successful reads expire after 24 hours. Read screens show the last update time; uncached or expired content needs a connection. Saving is disabled offline and task mutations are never queued or replayed.

Logout clears the visible session and account cache immediately. If offline, a revocation credential is retained only in SecureStore and submitted on reconnection; server revocation cannot happen while disconnected. Push previews contain no task titles or comment bodies. Session expiry requires a new login. Revocation/access denial is enforced at the next server contact; the app cannot discover a remote revocation while offline.

## Notifications and operations

Configure `EXPO_PUBLIC_EAS_PROJECT_ID` for the mobile build, register Android FCM credentials in the EAS project, and supply `GOOGLE_SERVICES_JSON` as an EAS file environment variable. Never commit credential files or service-account keys. `EXPO_PUBLIC_API_URL` is bundled configuration, not a secret; release bundles reject non-HTTPS URLs.

The Render blueprint adds `peregrine-notifications`. Set its `DATABASE_URL` to the same database as the web app. `PUSH_ENABLED=false` is the default; switch it to `true` after migrations, credentials, and real-device checks. Optionally set `EXPO_ACCESS_TOKEN` when Expo push access-token security is enabled.

The worker expands transactional outbox events into per-device deliveries. It checks current session, workspace membership, preferences, and token validity before sending. Row leases allow recovery after interruption and concurrent workers. Expo ticket receipts are checked after 15 minutes. Temporary errors back off up to one hour; deliveries stop after 30 attempts or after the event becomes 24 hours old. Invalid devices are disabled. Events older than seven days are purged. Task writes succeed even if the provider is unavailable.

Push is at least once: a crash after provider acceptance but before saving the ticket can cause a duplicate. Receipt success means the push provider accepted delivery, not proof a user saw the notification. No server task data is trusted from notification payloads: taps reauthorize the task first.

Monitor `mobile_api_failure`, `push_worker_heartbeat`, `push_delivery_retry`, and `push_worker_failure`. Heartbeats include queue size, oldest queued event, outstanding deliveries, failed deliveries, and attempts. Investigate absent heartbeats for over two minutes or growing queue age. Disable `PUSH_ENABLED` and restart/redeploy the worker to pause sends; task operations continue.

## Builds and release

- Run `npx eas-cli login` and `npx eas-cli init` from `apps/mobile` using the intended organization. Confirm the Android package identifier `com.peregrine.mobile` before the first distributed build.
- Configure development, preview, and production EAS environments with separate backend URLs and the corresponding Firebase configuration.
- `npx eas-cli build --platform android --profile preview` creates a signed APK for the private pilot. Use EAS access controls for distribution links. Production builds produce an AAB for a later store release.
- Apply the additive database migration, deploy the backend, and start the worker before distributing the APK. Keep `/api/v1` backward compatible with installed clients. Do not roll back by dropping tables with live sessions or queued events.
- A real EAS build requires account/signing/FCM credentials. The local bundle export does not create a signed APK and does not prove physical-device push delivery.

## Verification

```bash
npm run typecheck
npm run lint
npm test
EXPO_PUBLIC_API_URL=https://your-staging-host npm run build -w @peregrine/mobile
npm run e2e:db
npm run e2e -- --workers=1
```

For environments where Turbopack cannot bind its internal build socket, use `E2E_WEBPACK=1 npm run e2e -- --workers=1`; this keeps the same production app and test cases with Next's Webpack build mode.

Run `maestro test -e PEREGRINE_EMAIL=... -e PEREGRINE_PASSWORD=... apps/mobile/.maestro/smoke.yaml` against a disposable staging account. Then sign back in and run `apps/mobile/.maestro/offline.yaml`. The smoke flow creates a task/comment. Never use production credentials in committed flows.

Before pilot distribution, manually verify on a physical Android device: assignment/mention notifications from both clients, denied permissions, background/terminated notification taps, logout and account switching, invalid device tokens, larger fonts, screen-reader labels, small screens, Android back navigation, dark/light mode, keyboard visibility, and connectivity loss during a save. iOS implementation shares the app but has not passed a release acceptance gate.
