# Local load testing (Render Starter-sized)

> Lives on the `load-testing` branch only. Nothing here is merged to `main` or deployed.

## Context
Production runs one Render Starter instance (0.5 CPU, 512 MB RAM) with Neon Postgres. Today it
idles at about 36% memory and about 0% CPU. We want to know **where it breaks first** as teams
grow, and fix that before customers hit it. Testing production is off-limits: it would slow real
users and incur Neon compute charges. Plain local tests overstate capacity because the laptop
(8 cores, 16 GB) is far bigger than Starter.

**Goal:** relative, repeatable numbers on a Starter-sized setup, for example "a 5,000-task workspace
breaks at N concurrent users; after fix X it holds 3N". The goal is not to predict exact production
throughput.

## Findings from the code (what to probe)
1. **Workspace page loads fetch everything.** `apps/web/src/lib/server/workspace-data.ts` loads all
   issues, relations, comments and checklist items of every team in the workspace on each
   workspace layout render. Memory and response size grow with workspace size. This is the most
   likely first failure on 512 MB.
2. **Login is CPU-bound by design.** `apps/web/src/lib/server/auth.ts` uses `scrypt` per login. On
   0.5 CPU, bursts of logins queue up.
3. **Database pool.** 20 connections per instance (`packages/database/src/client.ts`). This matters
   with Neon's connection limits if the service ever runs more than one instance.
4. **Marketing pages** are mostly static and are expected to be cheap. Include them as a baseline.

## Environment constraint (verified 31 Oct 2026)
- Docker here is **rootless Podman** on WSL with cgroup v2. Only `memory` and `pids` are delegated
  to the user.
- `--memory=512m` is enforced (`memory.max` = 536870912).
- `--cpus=0.5` **fails**: `crun: controller 'cpu' is not available`.
- **One-time fix (user runs with sudo), then restart WSL (`wsl --shutdown` from Windows):**
  ```bash
  sudo mkdir -p /etc/systemd/system/user@.service.d
  printf '[Service]\nDelegate=cpu cpuset io memory pids\n' | sudo tee /etc/systemd/system/user@.service.d/delegate.conf
  sudo systemctl daemon-reload
  ```
- **Fallback without CPU delegation:** run the app with `--cpuset-cpus=0` if allowed, or otherwise
  `taskset -c 0` (1 full core), keep `--memory=512m`, and treat CPU-bound throughput (login,
  rendering) as roughly half of what is measured. The report must state which mode was used.

## Setup
All files live under `tests/load/` plus one compose file. They are not wired into CI.

1. **`docker-compose.load.yml`**
   - `postgres-load`: postgres:17-alpine on port 5434, tmpfs data, database name
     `peregrine_load`. Kept separate from e2e (5433) and local dev (5432).
   - `app`: `node:22-bookworm-slim` (glibc, matching the build host) running the standalone server
     from a read-only mount of `.deploy/web/apps/web/.next/standalone`, with `--memory=512m`,
     `--cpus=0.5` (or the fallback), `NODE_ENV=production` and `DATABASE_URL` pointing at
     `postgres-load`.
   - `k6`: the `grafana/k6` image, so nothing has to be installed. It runs on demand with scripts
     mounted, has no resource limits, and is on the same network.
2. **Build:** `npm run build:web`, the exact Render build.
3. **Migrate and seed:** `tests/load/seed.ts` (tsx). Bulk inserts through the existing Drizzle
   schema.
   - **Safety:** refuse to run unless `DATABASE_URL` contains `peregrine_load`.
   - **One large workspace:** 3 teams, 25 members, 5,000 tasks, 15,000 comments, 10,000 checklist
     items, projects and sprints.
   - **50 small workspaces:** 1 team, 5 members and 200 tasks each.
   - **Accounts and sessions:** every user shares one known password, hashed once with the app's
     `salt:hex` scrypt format. Sessions are pre-created with random tokens, stored hashed (sha256
     base64url, like `hashSessionToken`), and the raw tokens plus slugs and team IDs are written to
     `tests/load/.data/fixtures.json` (gitignored) for k6.
   - Sizes are set by environment variables (`LOAD_TASKS`, `LOAD_SMALL_WORKSPACES`, …) to compare
     growth.
4. **Monitor:** `tests/load/monitor.sh` samples `docker stats` (memory and CPU of `app`) every
   5 seconds to CSV during each run.

## k6 scenarios (`tests/load/*.js`)
All scenarios use the `peregrine_session` cookie from the fixtures (no login), except `login`. Each
scenario refuses to run unless `BASE_URL` is localhost or the compose network.

| Script | What a virtual user does |
| --- | --- |
| `marketing.js` | GET `/`, `/harga`, `/fitur`, a guide |
| `login.js` | GET `/login`, read the hidden `$ACTION_ID_…` field, POST the form (progressive-enhancement Server Action), expect a 303 redirect into the workspace |
| `workspace-small.js` | Small-workspace user: tasks list → board → My Tasks → a task, with think time |
| `workspace-large.js` | Same journey in the 5,000-task workspace |
| `mutations.js` | Create a task and add a comment through Server Actions: POST with `Next-Action: <id>` and a JSON argument body. Action IDs are read from the build's server reference manifest by a helper. **Spike first:** if the wire format proves brittle in Next 16, drop this scenario and measure mutations with a Node script calling the server functions directly. |
| `mixed.js` | Weighted mix approximating real use: 70% reads, 20% marketing, 7% mutations, 3% logins |

**Load profiles** (k6 `scenarios` with environment switches):
- **smoke:** 1 virtual user for 1 minute. Validates the scripts.
- **load:** ramp to the target (start at 20 virtual users) and hold 5 minutes.
- **stress:** step +10 virtual users every 2 minutes until a threshold breaks.
- **spike:** 0 → 100 virtual users in 10 s (the Monday 9am burst).
- **soak:** 20 virtual users for 30 minutes, to watch for memory growth or leaks.

**Thresholds (pass/fail):**
- p95 page response under 800 ms;
- p95 Server Action under 500 ms;
- error rate under 1%;
- app memory under 400 MB (80% of the limit).

## Outputs
- Each run writes `tests/load/results/<timestamp>-<scenario>/`: k6 `summary.json`, the
  `stats.csv` memory/CPU samples, and the CPU mode used. This directory is gitignored.
- `docs/load-testing/REPORT.md` holds a short template: breaking point per scenario, the first
  failing resource (CPU, memory or database), and the recommended fix.
- `package.json` scripts (branch only): `load:up`, `load:down`, `load:seed`, `load:run -- <script>
  <profile>`.

## Likely fixes to validate afterwards (separate changes)
- Load workspace data per team or paginate, instead of the whole workspace per layout render.
- Cache or trim the workspace payload (only fields the current view needs).
- Use Neon's pooled connection string before ever scaling past one instance.
- Upgrade to Render Standard only if memory or CPU, not code, is the limit.

## Verification of the harness itself
- The smoke profile passes for every script against a freshly seeded database.
- `docker stats` shows the app container capped at 512 MB, and at 0.5 CPU when delegation is
  enabled.
- A deliberate overload (spike to 200 virtual users) shows thresholds failing and memory climbing,
  proving the harness detects problems.
- `git diff main --stat` touches only `tests/load/`, `docker-compose.load.yml`,
  `docs/plans/load-testing_plan.md`, `docs/load-testing/`, `.gitignore` and `package.json`
  scripts.
