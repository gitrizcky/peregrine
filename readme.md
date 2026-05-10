# Peregrine

Peregrine is a Linear-inspired project management MVP built as a modern full-stack Next.js app. It now uses PostgreSQL as the source of truth, manual email/password authentication, a three-panel workspace UI, and an idempotent one-time Linear import.

## Current Status

Last updated: May 10, 2026.

Implemented and verified:

- Next.js 16 App Router monorepo with Turborepo.
- Linear-style three-panel shell: sidebar, content panel, issue detail panel, with switchable dark/light theme.
- Manual signup/login/logout using email as username and password auth with `scrypt`.
- HttpOnly cookie sessions stored as hashed tokens in PostgreSQL.
- Protected workspace routes.
- PostgreSQL-backed workspace data loading.
- Drizzle schema, migrations, seed script, and lazy DB client.
- Isolated PostgreSQL schema named `peregrine` to avoid collisions with existing public tables.
- Issues list, filters, issue detail, Tiptap description editor, comments, priority/status UI.
- Kanban board with drag-and-drop status changes.
- Projects, project progress, cycles, My Issues, settings, saved filters.
- Command palette with `Cmd/Ctrl + K`.
- PostgreSQL-backed `/api/search` using ranked `tsvector` full-text search.
- One-time Linear import via `LINEAR_API_KEY`, split into low-complexity GraphQL queries.
- Unit tests and Playwright smoke tests.
- Vercel readiness notes in `docs/DEPLOYMENT.md`.

Partially implemented:

- No email verification, password reset, invites, OAuth, or production billing/integration flows.

## 7-Day Plan Progress

The manual-auth and Linear-import implementation plan is now functionally complete for the MVP boundary.

### Phase 1: Foundation, Manual Auth, Database Wiring

- [x] Drizzle migration tooling and scripts
- [x] Lazy database client helpers
- [x] `sessions` table with hashed session tokens
- [x] Manual signup/login/logout
- [x] Protected workspace routes
- [x] First-signup workspace bootstrap with default team, statuses, labels, and starter cycle
- [x] Seeded local data for verification

### Phase 2: Persistent Product Workflows and Linear Import

- [x] PostgreSQL-backed workspace loading
- [x] Zustand reduced to UI and optimistic state
- [x] Server Actions for issue, team, project, cycle, comment, saved-filter, and display-preference workflows
- [x] Immutable issue identifiers and per-team issue sequence handling
- [x] Persisted issue comments, board moves, projects, cycles, filters, and preferences
- [x] One-time idempotent Linear import from `LINEAR_API_KEY`
- [x] External Linear IDs stored for repeat-safe imports

### Phase 3: Search, Polish, Tests, Vercel Readiness

- [x] PostgreSQL-backed search endpoint
- [x] URL-backed filters and persisted saved filters
- [x] Command palette connected to persisted workspace data
- [x] Loading, empty, and error states across the core workspace routes
- [x] Keyboard shortcuts for command palette, issue creation, and escape-close flows
- [x] Unit tests, integration-style coverage, and Playwright smoke tests
- [x] Vercel deployment notes
- [x] Tuned PostgreSQL full-text search with `tsvector`
- [x] Full admin CRUD screens for core settings workflows

## Stack

- Runtime/app: Next.js 16.2.6 App Router, React 19.2.4, TypeScript 5, Server Components, Server Actions, and Route Handlers.
- Monorepo/tooling: npm workspaces, Turborepo 2.6, `tsx`, ESLint 9, and Drizzle Kit.
- Styling/UI: Tailwind CSS v4, shadcn CLI, Radix UI primitives, Geist font, Lucide icons, switchable dark/light theme, `class-variance-authority`, `clsx`, `tailwind-merge`, and `tw-animate-css`.
- Client state/data: Zustand 5 for UI and optimistic state, TanStack Query 5 for interactive client surfaces, and URL query params for shareable filters.
- Product UI libraries: Tiptap 3 for issue descriptions, `@dnd-kit` for board drag-and-drop, and `cmdk` for the command palette.
- Database: PostgreSQL, Drizzle ORM 0.45, `postgres` driver, `tsvector`/GIN search indexes, and an isolated `peregrine` schema.
- Auth: custom local email/password auth using Node `crypto.scrypt`, per-password salts, SHA-256 hashed session tokens, and HttpOnly cookies stored in PostgreSQL.
- Validation/types: Zod 4 in the shared `@peregrine/types` package.
- Import/integration: Linear GraphQL API through the repeat-safe `linear:import` script.
- Testing/verification: Vitest 4, Playwright 1.59, TypeScript `--noEmit`, lint, and production `next build`.

## Project Structure

```text
.
├── apps/web
│   ├── src/actions              # Server Actions for auth and workspace mutations
│   ├── src/app                  # App Router routes
│   ├── src/components           # Workspace, issue, board, project, command, auth UI
│   ├── src/lib/server           # Auth/session, DB-backed workspace loader
│   ├── src/lib/domain.ts        # Client-safe domain helpers
│   └── src/stores               # Zustand UI state
├── packages/database
│   ├── migrations               # Drizzle migrations
│   ├── scripts                  # Seed and Linear import scripts
│   └── src                      # Schema, DB client, Linear mapping helpers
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
LINEAR_API_KEY=""
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

Notes:

- The app reads root `.env.local` for local development.
- Linear API keys must be sent as the raw `Authorization` header value, not `Bearer <token>`.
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

## Linear Import

After setting `LINEAR_API_KEY` in `.env.local`:

```bash
npm run linear:import
```

The importer is idempotent and stores external Linear IDs on imported users, teams, statuses, labels, projects, issues, and comments.

Imported users are matched by Linear ID first and email second. Users imported from Linear without passwords are local placeholder users until they sign up or are given credentials later.

## Scripts

```bash
npm run dev              # Turborepo dev
npm run build            # Production build
npm run lint             # ESLint / package checks
npm run typecheck        # TypeScript checks
npm test                 # Vitest unit tests
npm run e2e              # Playwright smoke tests
npm run db:generate      # Generate Drizzle migration
npm run db:migrate       # Apply Drizzle migration
npm run db:studio        # Open Drizzle Studio
npm run db:seed          # Seed demo workspace
npm run linear:import    # One-time Linear import
```

## Verification

Latest verification completed successfully:

- `npm run db:migrate`
- `npm run db:seed`
- `npm run linear:import`
- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run build`
- `npm run e2e`

Playwright currently covers:

- Manual login opens the persisted issue workspace.
- Board, projects, and command palette render after login.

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

### Issues

- [x] Issue schema and PostgreSQL persistence
- [x] Immutable auto-incrementing identifiers per team
- [x] Create/update/delete server actions
- [x] Issue list and detail panel
- [x] Comments
- [x] Priority, status, assignee, labels, due date fields
- [x] Optimistic client updates for key issue flows
- [x] Full relation/sub-issue UI
- [x] Bulk actions

### Projects and Cycles

- [x] Project schema and progress calculation
- [x] Project overview UI
- [x] Cycle schema and basic cycle view
- [x] Server actions for project/cycle creation and updates
- [x] Full project/cycle CRUD UI

### Views, Search, and Filters

- [x] My Issues
- [x] List View
- [x] Board View
- [x] Basic Cycle View
- [x] URL-backed filters
- [x] Saved filter persistence action
- [x] Command palette
- [x] PostgreSQL-backed API search
- [x] Tuned full-text search with `tsvector`
- [x] Rich display preference UI

### Linear Import

- [x] Validated API-key connection
- [x] One-time import script
- [x] Idempotency via external IDs
- [x] Team, workflow state, label, project, issue, comment, and user mapping
- [ ] Two-way sync
- [ ] Conflict-resolution UI

## Deployment

See `docs/DEPLOYMENT.md`.

Summary:

1. Configure required environment variables in Vercel.
2. Run migrations against the production database.
3. Optionally run `npm run linear:import` once.
4. Deploy the Next.js app.
5. Smoke check login, issues, board, projects, cycles, settings, and search.
