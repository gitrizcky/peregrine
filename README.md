# Peregrine

Peregrine is a Linear-inspired project management MVP built as a modern full-stack Next.js app. It now uses PostgreSQL as the source of truth, manual email/password authentication, a three-panel workspace UI.

## Current Status

Last updated: May 10, 2026.

Implemented and verified:

- Next.js 16 App Router monorepo with Turborepo.
- Linear-style three-panel shell: sidebar, content panel, task detail panel, with switchable dark/light theme.
- Manual signup/login/logout using email as username and password auth with `scrypt`.
- HttpOnly cookie sessions stored as hashed tokens in PostgreSQL.
- Protected workspace routes.
- PostgreSQL-backed workspace data loading.
- Drizzle schema, migrations, seed script, and lazy DB client.
- Isolated PostgreSQL schema named `peregrine` to avoid collisions with existing public tables.
- Tasks list, filters, task detail, Tiptap description editor, comments, priority/status UI.
- Kanban board with drag-and-drop status changes.
- Projects, project progress, cycles, My Tasks, settings, saved filters.
- Command palette with `Cmd/Ctrl + K`.
- PostgreSQL-backed `/api/search` using ranked `tsvector` full-text search.
- Unit tests and Playwright smoke tests.
- Vercel readiness notes in `docs/DEPLOYMENT.md`.

Partially implemented:

- No email verification, password reset, invites, OAuth, or production billing/integration flows.

## 7-Day Plan Progress

The manual-auth implementation plan is now functionally complete for the MVP boundary.

### Phase 1: Foundation, Manual Auth, Database Wiring

- [x] Drizzle migration tooling and scripts
- [x] Lazy database client helpers
- [x] `sessions` table with hashed session tokens
- [x] Manual signup/login/logout
- [x] Protected workspace routes
- [x] First-signup workspace bootstrap with default team, statuses, labels, and starter cycle
- [x] Seeded local data for verification

### Phase 2: Persistent Product Workflows

- [x] PostgreSQL-backed workspace loading
- [x] Zustand reduced to UI and optimistic state
- [x] Server Actions for task, team, project, cycle, comment, saved-filter, and display-preference workflows
- [x] Immutable task identifiers and per-team task sequence handling
- [x] Persisted task comments, board moves, projects, cycles, filters, and preferences

### Phase 3: Search, Polish, Tests, Vercel Readiness

- [x] PostgreSQL-backed search endpoint
- [x] URL-backed filters and persisted saved filters
- [x] Command palette connected to persisted workspace data
- [x] Loading, empty, and error states across the core workspace routes
- [x] Keyboard shortcuts for command palette, task creation, and escape-close flows
- [x] Unit tests, integration-style coverage, and Playwright smoke tests
- [x] Vercel deployment notes
- [x] Tuned PostgreSQL full-text search with `tsvector`
- [x] Full admin CRUD screens for core settings workflows

## Stack

- Runtime/app: Next.js 16.2.6 App Router, React 19.2.4, TypeScript 5, Server Components, Server Actions, and Route Handlers.
- Monorepo/tooling: npm workspaces, Turborepo 2.6, `tsx`, ESLint 9, and Drizzle Kit.
- Styling/UI: Tailwind CSS v4, shadcn CLI, Radix UI primitives, Geist font, Lucide icons, switchable dark/light theme, `class-variance-authority`, `clsx`, `tailwind-merge`, and `tw-animate-css`.
- Client state/data: Zustand 5 for UI and optimistic state, TanStack Query 5 for interactive client surfaces, and URL query params for shareable filters.
- Product UI libraries: Tiptap 3 for task descriptions, `@dnd-kit` for board drag-and-drop, and `cmdk` for the command palette.
- Database: PostgreSQL, Drizzle ORM 0.45, `postgres` driver, `tsvector`/GIN search indexes, and an isolated `peregrine` schema.
- Auth: custom local email/password auth using Node `crypto.scrypt`, per-password salts, SHA-256 hashed session tokens, and HttpOnly cookies stored in PostgreSQL.
- Validation/types: Zod 4 in the shared `@peregrine/types` package.
- Testing/verification: Vitest 4, Playwright 1.59, TypeScript `--noEmit`, lint, and production `next build`.

## Project Structure

See [monorepo boundaries and isolated pipelines](docs/MONOREPO.md) for import rules, separate web/mobile/worker builds, and Render commands.

```text
.
├── apps/web
│   ├── src/actions              # Server Actions for auth and workspace mutations
│   ├── src/app                  # App Router routes
│   ├── src/components           # Workspace, task, board, project, command, auth UI
│   ├── src/lib/server           # Auth/session, DB-backed workspace loader
│   ├── src/lib/domain.ts        # Client-safe domain helpers
│   └── src/stores               # Zustand UI state
├── packages/database
│   ├── migrations               # Drizzle migrations
│   ├── scripts                  # Seed script
│   └── src                      # Schema, DB client
├── packages/types               # Shared Zod schemas and TypeScript types
├── tests/e2e                    # Playwright smoke tests
├── docs/DEPLOYMENT.md
├── drizzle.config.ts
└── docker-compose.yml
```

## Environment

Create `.env.local` in the repo root:

```bash
DATABASE_URL="postgres://peregrine:peregrine@localhost:5432/peregrine"
BETTER_AUTH_SECRET="replace-with-a-long-random-secret"
BETTER_AUTH_URL="http://localhost:3000"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

Notes:

- The app reads root `.env.local` for local development.
- The app creates tables under the `peregrine` PostgreSQL schema.

## Local Setup

Install dependencies:

```bash
npm install
```

Start PostgreSQL if using the included Docker setup:

```bash
docker compose up -d
```

Apply migrations:

```bash
npm run db:migrate
```

Seed local demo data:

```bash
npm run db:seed
```

Run the app:

```bash
npm run dev -w @peregrine/web
```

Open:

```text
http://localhost:3000/login
```

Seed login:

```text
maya@example.com / password123
```

## Scripts

```bash
npm run dev              # Turborepo dev
npm run build            # Production build
npm run lint             # ESLint / package checks
npm run typecheck        # TypeScript checks
npm test                 # Vitest unit tests
npm run e2e              # Playwright suite (builds and serves its own copy on port 3200)
npm run e2e:db           # Start the disposable E2E PostgreSQL on port 5433
npm run e2e:db:down      # Stop it
npm run db:generate      # Generate Drizzle migration
npm run db:migrate       # Apply Drizzle migration
npm run db:studio        # Open Drizzle Studio
npm run db:seed          # Seed demo workspace
```

## Verification

Latest verification completed successfully:

- `npm run db:migrate`
- `npm run db:seed`
- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run build`
- `npm run e2e`

### End-to-end tests

The Playwright suite never touches your development database or `next dev`:

1. `npm run e2e:db` starts a throwaway PostgreSQL (`docker-compose.e2e.yml`, port 5433, in-memory storage).
2. `npm run e2e` resets that database from the real migrations and seed, adds extra fixtures (`tests/e2e/seed-fixtures.ts`), builds into `.next-e2e`, and serves it on port 3200. A second copy on port 3201 points at an unreachable database to exercise the error state.
3. The `login` project signs in once as `maya@example.com` and shares the session with the `workspace` tests.

Override the defaults with `E2E_DATABASE_URL` (its database name must contain `e2e` or `test`) and `E2E_PORT`.

Coverage includes the auth pages and feature tour, navigation and theme persistence, task filtering, selection and bulk actions, task details, board quick add and drag-and-drop, projects, cycles, settings, command search, dialog focus handling, reduced motion, empty/loading/error states, and overflow checks at 1024, 768, and 320px.

## Implemented Feature Progress

### Account

- [x] Manual signup with name, email, password
- [x] Manual login/logout
- [x] Password hashing with per-password salt
- [x] HttpOnly session cookie
- [x] Workspace creation on signup
- [ ] Email verification
- [ ] Password reset
- [ ] OAuth providers

### Workspace and Team

- [x] Workspace/member schema
- [x] Team/member schema
- [x] Default Engineering team on signup
- [x] Team sidebar navigation
- [x] Server actions for team create/update/archive
- [x] Full admin UI for team management
- [ ] Invite-by-email flow

### Tasks

- [x] Task schema and PostgreSQL persistence
- [x] Immutable auto-incrementing identifiers per team
- [x] Create/update/delete server actions
- [x] Task list and detail panel
- [x] Comments
- [x] Priority, status, assignee, labels, due date fields
- [x] Optimistic client updates for key task flows
- [x] Full relation/sub-task UI
- [x] Bulk actions

### Projects and Cycles

- [x] Project schema and progress calculation
- [x] Project overview UI
- [x] Cycle schema and basic cycle view
- [x] Server actions for project/cycle creation and updates
- [x] Full project/cycle CRUD UI

### Views, Search, and Filters

- [x] My Tasks
- [x] List View
- [x] Board View
- [x] Basic Cycle View
- [x] URL-backed filters
- [x] Saved filter persistence action
- [x] Command palette
- [x] PostgreSQL-backed API search
- [x] Tuned full-text search with `tsvector`
- [x] Rich display preference UI

## Deployment

See `docs/DEPLOYMENT.md`.

Summary:

1. Configure required environment variables in Vercel.
2. Run migrations against the production database.
3. Deploy the Next.js app.
4. Smoke check login, tasks, board, projects, cycles, settings, and search.

## Project scheduling

Project Schedule adds nested WBS drafting, manual/automatic dates, working calendars, dependencies, Gantt, and private drafts applied to existing tasks. Run migration `0012_project_scheduling.sql` before deploying. See [scheduling behavior, JSON format, limits, and verification](docs/SCHEDULING.md).

## Android companion

The Expo/React Native companion is in `apps/mobile`, with versioned API endpoints in the existing web server and an independent notification worker. See [Android setup, API contract, and release runbook](docs/ANDROID.md) for migration, development, credential, offline-cache, and verification instructions. A physical-device push check and signed EAS build are required before pilot distribution.

See the [Android implementation checklist and agent handoff](docs/ANDROID_IMPLEMENTATION_CHECKLIST.md) for verified work and outstanding device/deployment gates.

Story points and developer capacity: see [setup, permissions, and reporting history](docs/STORY_POINTS.md). Run migration `0016_story_points_capacity.sql` before deploying this feature.
