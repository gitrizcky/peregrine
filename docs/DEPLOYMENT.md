# Peregrine — Deployment Guide

Target domain: **pmflow.rizcky.com**

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Option A — Render + Neon (Recommended, $7/mo)](#2-option-a--render--neon-recommended-7mo)
3. [Option B — Render + Render PostgreSQL ($14/mo)](#3-option-b--render--render-postgresql-14mo)
4. [Option C — Deploy to Vercel](#4-option-c--deploy-to-vercel)
5. [Database Setup (shared)](#5-database-setup-shared)
6. [Run Migrations in Production](#6-run-migrations-in-production)
7. [Connect Custom Domain pmflow.rizcky.com](#7-connect-custom-domain-pmflowrizckycom)
8. [Smoke Test Checklist](#8-smoke-test-checklist)
9. [Environment Variable Reference](#9-environment-variable-reference)
10. [Local Development Setup](#10-local-development-setup)

---

## 1. Prerequisites

- Git repository pushed to GitHub (or GitLab/Bitbucket)
- A [Render](https://render.com) **or** [Vercel](https://vercel.com) account (free tier works)
- Access to your domain registrar for `rizcky.com` to add a DNS record
- Node.js 18+ installed locally for running migration commands

> **Cost comparison:**
>
> | Option | Web Service | Database | Total |
> |--------|-------------|----------|-------|
> | **A — Render + Neon** ⭐ | Render Hobby $7/mo | Neon free tier | **$7/mo** |
> | **B — Render + Render DB** | Render Hobby $7/mo | Render Starter $7/mo | **$14/mo** |
> | **C — Vercel + Neon** | Vercel free (Hobby) | Neon free tier | **$0/mo** |

---

## 2. Option A — Render + Neon (Recommended, $7/mo)

Use Render for the web service and Neon for a free PostgreSQL database.

### 2.1 Create the Neon Database

1. Sign up at [neon.tech](https://neon.tech) (free, no credit card required)
2. Click **Create Project** → set:

   | Field | Value |
   |-------|-------|
   | **Project name** | `pmflow` |
   | **PostgreSQL version** | 17 |
   | **Region** | Closest to your Render region |

3. After creation, go to **Dashboard** → **Connection Details**
4. Select **Connection string** tab → copy the URL — it looks like:
   ```
   postgres://pmflow_owner:<password>@ep-xxx.ap-southeast-1.aws.neon.tech/pmflow?sslmode=require
   ```
5. Keep this — it is your `DATABASE_URL`

> **Important:** Neon free tier pauses compute after 5 minutes of inactivity. The first request after a pause takes ~1–2 seconds to resume (cold start). This is acceptable for low-traffic use. Upgrade to Neon Launch ($19/mo) to disable auto-pause.

### 2.2 Create the Render Web Service

1. Log in to [render.com](https://render.com) → **New** → **Web Service**
2. Connect your GitHub repository
3. Render will detect `render.yaml` at the repo root — click **Apply** to auto-configure, OR configure manually:

   | Field | Value |
   |-------|-------|
   | **Name** | `pmflow-web` |
   | **Runtime** | Node |
   | **Build Command** | `npm ci && npm run build -w @peregrine/web` |
   | **Start Command** | `node apps/web/.next/standalone/apps/web/server.js` |
   | **Health Check Path** | `/login` |
   | **Plan** | Hobby ($7/mo) |

4. **Do not deploy yet** — set environment variables first.

### 2.3 Set Environment Variables

In your Web Service → **Environment** tab, add:

| Key | Value |
|-----|-------|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Paste the Neon connection string from step 2.1 |
| `NEXT_PUBLIC_APP_URL` | `https://pmflow.rizcky.com` |
| `BETTER_AUTH_URL` | `https://pmflow.rizcky.com` |
| `BETTER_AUTH_SECRET` | Generate with: `openssl rand -base64 32` |

### 2.4 Deploy

Click **Save Changes** then **Deploy**. Build takes ~5 minutes on first deploy.

---

## 3. Option B — Render + Render PostgreSQL ($14/mo)

Everything in one dashboard. No external service needed.

### 3.1 Create the PostgreSQL Database

1. In Render dashboard → **New** → **PostgreSQL**
2. Set:

   | Field | Value |
   |-------|-------|
   | **Name** | `pmflow-db` |
   | **PostgreSQL Version** | 17 |
   | **Plan** | Starter ($7/mo) — 256 MB RAM, 1 GB storage |
   | **Region** | Same region as your web service |

3. Click **Create Database**
4. Once created, go to the database page → copy the **Internal Database URL**
   - Use **Internal URL** in the web service environment (no egress cost)
   - Use **External URL** when running migrations from your local machine (section 6)

### 3.2 Create the Web Service

Same as Option A step 2.2 — create a Web Service named `pmflow-web`.

### 3.3 Set Environment Variables

| Key | Value |
|-----|-------|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Paste the **Internal Database URL** from step 3.1 |
| `NEXT_PUBLIC_APP_URL` | `https://pmflow.rizcky.com` |
| `BETTER_AUTH_URL` | `https://pmflow.rizcky.com` |
| `BETTER_AUTH_SECRET` | Generate with: `openssl rand -base64 32` |

---

## 4. Option C — Deploy to Vercel

### 4.1 Create a PostgreSQL Database (Neon — recommended)

Vercel does not include managed PostgreSQL. Use [Neon](https://neon.tech) (free tier: 0.5 GB, up to 10 branches):

1. Sign up at [neon.tech](https://neon.tech)
2. Create a new project → name it `peregrine`
3. Select **PostgreSQL 17**
4. After creation, go to **Dashboard** → **Connection String** → copy the `postgres://...` URL
5. Keep this URL — you will need it for `DATABASE_URL`

> **Alternatives:** [Supabase](https://supabase.com) (free tier), [Railway](https://railway.app) ($5 credit/month), or any standard PostgreSQL host.

### 4.2 Import Project to Vercel

1. Log in to [vercel.com](https://vercel.com) → **Add New** → **Project**
2. Import your GitHub repository
3. Configure:

   | Field | Value |
   |-------|-------|
   | **Framework Preset** | Next.js (auto-detected) |
   | **Root Directory** | `apps/web` |
   | **Build Command** | *(leave default — uses `next build`)* |
   | **Output Directory** | *(leave default)* |
   | **Install Command** | `npm ci` |

   > **Important:** Set **Root Directory** to `apps/web`. Vercel must build from the Next.js app, not the monorepo root.

4. **Do not deploy yet** — add environment variables first.

### 4.3 Set Environment Variables

In Vercel project → **Settings** → **Environment Variables**, add:

| Key | Value | Environments |
|-----|-------|--------------|
| `DATABASE_URL` | Your Neon/Supabase connection string | Production, Preview |
| `NEXT_PUBLIC_APP_URL` | `https://pmflow.rizcky.com` | Production |
| `NEXT_PUBLIC_APP_URL` | `https://<your-preview-url>.vercel.app` | Preview |
| `BETTER_AUTH_URL` | `https://pmflow.rizcky.com` | Production |
| `BETTER_AUTH_URL` | `https://<your-preview-url>.vercel.app` | Preview |
| `BETTER_AUTH_SECRET` | Output of `openssl rand -base64 32` | All |

> **Tip:** For `DATABASE_URL` on Neon, use the **pooled** connection string (port 5432 via pgbouncer) for production to avoid connection exhaustion under load.

### 4.4 Deploy

Click **Deploy**. Vercel builds and deploys in ~3 minutes.

---

## 5. Database Setup (Shared)

### 5.1 Schema: What gets created

The app uses a dedicated PostgreSQL schema called `peregrine` (not `public`). Migrations create:

- `peregrine.users`, `peregrine.sessions`, `peregrine.workspaces`
- `peregrine.teams`, `peregrine.team_members`, `peregrine.statuses`, `peregrine.labels`
- `peregrine.issues`, `peregrine.comments`, `peregrine.issue_relations`
- `peregrine.projects`, `peregrine.cycles`, `peregrine.cycle_issues`
- `peregrine.attachments`, `peregrine.saved_filters`, `peregrine.display_preferences`
- All necessary indexes and enum types

### 5.2 Configure local `.env.local` for running migrations

Create `.env.local` at the **repo root** (next to `package.json`):

```env
DATABASE_URL="postgres://<user>:<password>@<host>:<port>/<database>"
```

For **Render**, use the **External Database URL** from the Render dashboard.  
For **Neon**, use the direct (non-pooled) connection string for migrations.

---

## 6. Run Migrations in Production

Migrations must be run **once** before the app can serve traffic, and again after each schema change.

### 6.1 Run from your local machine

```bash
# 1. Make sure your .env.local has the production DATABASE_URL
#    (External URL for Render, direct URL for Neon)

# 2. From the repo root:
npx drizzle-kit migrate
```

Expected output:
```
[✓] migrations applied successfully!
```

### 6.2 Verify migrations applied

Connect to your database and check:

```sql
-- Should show all 7 migrations applied
SELECT * FROM drizzle.__drizzle_migrations ORDER BY created_at;

-- Should show all tables in the peregrine schema
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'peregrine'
ORDER BY table_name;
```

### 6.3 (Optional) Seed with demo data

```bash
npm run db:seed
```

Creates a demo workspace with:
- User: `maya@example.com` / `password123`
- Engineering team with default statuses and labels
- 6 sample tasks

> Only run seed on a fresh database. It is **not** idempotent and will fail on an already-seeded database.

### 6.4 Running migrations on future schema changes

Any time the Drizzle schema changes, generate and apply:

```bash
# Generate migration SQL (stop dev server first if running locally)
npx drizzle-kit generate

# Apply to production (using prod DATABASE_URL in .env.local)
npx drizzle-kit migrate
```

---

## 7. Connect Custom Domain pmflow.rizcky.com

### 7.1 On Render

1. Render dashboard → your web service → **Settings** → **Custom Domains**
2. Click **Add Custom Domain** → enter `pmflow.rizcky.com`
3. Render shows a **CNAME target** (e.g. `pmflow-web.onrender.com`)
4. In your domain registrar (DNS settings for `rizcky.com`), add:

   | Type | Name | Value | TTL |
   |------|------|-------|-----|
   | `CNAME` | `pmflow` | `pmflow-web.onrender.com` | 3600 |

5. Wait for DNS propagation (typically 5–30 minutes)
6. Render automatically provisions a free TLS certificate via Let's Encrypt

### 7.2 On Vercel

1. Vercel dashboard → your project → **Settings** → **Domains**
2. Enter `pmflow.rizcky.com` → **Add**
3. Vercel shows the required DNS record:

   | Type | Name | Value |
   |------|------|-------|
   | `CNAME` | `pmflow` | `cname.vercel-dns.com` |

4. Add this record in your domain registrar for `rizcky.com`
5. Wait for DNS propagation — Vercel auto-provisions TLS

### 7.3 Verify DNS propagation

```bash
dig pmflow.rizcky.com CNAME +short
# Should return the CNAME target you set
```

Or use [dnschecker.org](https://dnschecker.org) to check from multiple regions.

### 7.4 Update environment variables after domain is live

Once the domain resolves, update these in your hosting dashboard:

```
NEXT_PUBLIC_APP_URL=https://pmflow.rizcky.com
BETTER_AUTH_URL=https://pmflow.rizcky.com
```

Then trigger a redeploy (push a commit, or use the "Redeploy" button).

---

## 8. Smoke Test Checklist

After deployment, verify these in order:

- [ ] `https://pmflow.rizcky.com/login` loads (no 500 error)
- [ ] Register a new account → redirects to workspace
- [ ] Create a team → team appears in sidebar
- [ ] Create a task → task appears in issue list
- [ ] Open task detail panel → properties editable, comments work
- [ ] Switch to Board view → kanban columns visible, drag-and-drop works
- [ ] Go to Projects → create a project
- [ ] Go to Cycles → create a cycle, assign tasks
- [ ] Go to Settings → team management loads
- [ ] `https://pmflow.rizcky.com/api/search?q=test` returns JSON (not 500)
- [ ] TLS is valid (padlock icon in browser, no mixed-content warnings)

---

## 9. Environment Variable Reference

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | ✅ Yes | PostgreSQL connection string. Format: `postgres://user:pass@host:port/dbname` |
| `NEXT_PUBLIC_APP_URL` | ✅ Yes | Full public URL of the app. Used for redirects and auth callbacks. Example: `https://pmflow.rizcky.com` |
| `BETTER_AUTH_URL` | ✅ Yes | Same as `NEXT_PUBLIC_APP_URL`. Must match the deployed URL exactly. |
| `BETTER_AUTH_SECRET` | ✅ Yes | Random 32-byte secret for signing session tokens. Generate: `openssl rand -base64 32` |
| `LINEAR_API_KEY` | ⬜ Optional | Raw Linear API token (no `Bearer` prefix). Only needed for one-time Linear data import. |
| `NODE_ENV` | ⬜ Auto-set | Set to `production` by hosting platforms automatically. Affects DB pool size (20 in prod, 10 in dev). |

---

## 10. Local Development Setup

```bash
# 1. Install dependencies
npm install

# 2. Copy and fill in environment variables
cp .env.example .env.local
# Edit .env.local — set DATABASE_URL to your local PostgreSQL

# 3. Start local PostgreSQL (Docker)
docker compose up -d

# 4. Apply migrations
npx drizzle-kit migrate

# 5. (Optional) Seed demo data
npm run db:seed

# 6. Start the development server
npm run dev -w @peregrine/web
```

Dev server runs at: **http://localhost:3000**

Seed login credentials:
```
Email:    maya@example.com
Password: password123
```

### Useful dev commands

```bash
# Open Drizzle Studio (visual DB browser)
npx drizzle-kit studio

# Typecheck all packages
npm run typecheck

# Run unit tests
npm test

# Run e2e tests (requires dev server running)
npm run e2e

# Generate a new migration after schema changes
npx drizzle-kit generate

# One-time Linear data import
npm run linear:import
```

### Linear Import Notes

The Linear import is idempotent (safe to run multiple times). It stores Linear IDs on all imported entities so re-runs skip already-imported records.

API keys must be passed as the raw `Authorization` header value — **do not add a `Bearer ` prefix**.
