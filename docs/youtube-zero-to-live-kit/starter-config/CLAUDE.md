# CLAUDE.md — Project Rules & Multi-Model Orchestration Protocol

## 1. Project Overview
This repository is **OpenKanban**, a modular, single-package Next.js App Router project management application (ClickUp-inspired 3-panel UI) with:
- Local email/password authentication (`scrypt` + SHA-256 hashed session tokens in HttpOnly cookies)
- PostgreSQL + Drizzle ORM persistence + PostgreSQL `tsvector` full-text search
- **Workflow Gates** (team custom fields & deliverables evaluated on forward status transitions)
- **One-Click Migration Importers** (ClickUp CSV + Trello JSON with preview, validation, transactional write, and idempotent re-import protection)
- Production deployment target: **Vercel + Neon/Supabase PostgreSQL**

Authoritative specs:
- `PRD.md` — Product requirements, HLA, LLD, Data Models, UI/UX Plan, Mermaid diagrams, and Roadmap
- `IMPLEMENTATION_PLAN.md` — Vertical-slice checklist and verification gates

---

## 2. Architecture & Folder Boundaries
Keep modules strictly separated inside the single Next.js app:
- `src/db/` — Drizzle schema, lazy DB client (must NOT throw during `next build` if `DATABASE_URL` is unset at build time), migrations, and seed script
- `src/types/` — Shared Zod schemas and TypeScript domain types
- `src/lib/workflow/` — Pure Workflow Gate evaluation engine (`evaluateEntryRequirements`) — zero DB/React imports, 100% unit-tested
- `src/lib/importers/` — Pure ClickUp CSV and Trello JSON parsers, date/markdown normalizers, and sanitizers — zero DB/React imports, 100% unit-tested
- `src/lib/server/` — Auth/session helpers, authorization guards, workspace loaders, and transactional server services
- `src/actions/` — Next.js Server Actions (validate input with Zod, check auth/workspace membership first, never trust client workspace/team IDs)
- `src/components/` — Client/Server UI components (Tailwind CSS v4 + shadcn/ui + Tiptap + `@dnd-kit` + `cmdk`)
- `src/stores/` — Lightweight Zustand store for UI/optimistic state only (PostgreSQL is always the source of truth)

---

## 3. Multi-Model Workflow (Opus Orchestrator → Sonnet Implementer)

### Main Session (Opus — Architect, Orchestrator & Reviewer)
1. Own architecture, `PRD.md`, `IMPLEMENTATION_PLAN.md`, security review, and git checkpoints.
2. Delegate slice execution to the `implementer` subagent (`.claude/agents/implementer.md`, pinned to **Sonnet**).
3. Pass a **focused Slice Brief** to `implementer`: only the slice goal, target files, relevant `PRD.md` sections, and test requirements. Never dump the full PRD unnecessarily.
4. After `implementer` finishes, inspect `git diff --stat` and review critical files (auth checks, SQL queries, sanitization, gate logic).
5. Run verification gates before marking a slice done. Only step in to edit code directly if `implementer` fails the same issue twice.

### Subagent (`implementer` — Sonnet)
1. Execute ONLY the assigned vertical slice. No drive-by refactors or unrelated file edits.
2. Follow strict **TDD** (failing Vitest test first → minimal implementation → refactor) for:
   - `src/lib/workflow/**` (Workflow Gate evaluation)
   - `src/lib/importers/**` (ClickUp CSV & Trello JSON parsers/normalizers)
   - `src/lib/server/auth*` (password hashing & session verification)
3. Run focused tests + `npm run typecheck` before reporting back.

---

## 4. Non-Negotiable Engineering Rules
- **Security:** Every Server Action and Route Handler MUST verify the authenticated session and workspace/team membership before reading or mutating data.
- **Sanitization:** Always sanitize converted HTML from Tiptap, ClickUp CSV, and Trello JSON before persistence/rendering. Reject non-HTTPS or unsafe URLs.
- **Transactions & Concurrency:** Per-team task sequence increments and ClickUp/Trello batch imports MUST run inside a PostgreSQL transaction with row/team locking and unique external-source constraints for idempotency.
- **Vercel Compatibility:**
  - Use a lazy Drizzle/Postgres client so static build analysis never crashes.
  - Set `experimental.serverActions.bodySizeLimit: "4mb"` in `next.config.ts` to handle 2 MB Trello JSON exports cleanly.
- **Zero External Auth/Email Keys:** Keep local `scrypt` auth self-contained so the app runs live with only `DATABASE_URL` and `NEXT_PUBLIC_APP_URL`.

---

## 5. Verification Commands (Quality Gates)
Run after every vertical slice:
```bash
npm run typecheck
npm run lint
npm test
```

Run at major milestones and before deploy:
```bash
npm run build
npm run e2e
```

After each passing milestone, commit cleanly and create a checkpoint tag (`git tag phase-XX-name`).
