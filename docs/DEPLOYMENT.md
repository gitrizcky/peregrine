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
   | **Build Command** | `node scripts/build-deployment.mjs web` |
   | **Start Command** | `node .deploy/web/apps/web/.next/standalone/apps/web/server.js` |
   | **Health Check Path** | `/login` |
   | **Plan** | Hobby ($7/mo) |

   Run this build command from the repository root (leave Render's Root Directory unset):

   ```bash
   node scripts/build-deployment.mjs web
   ```

   The script prunes the monorepo to the web app and its shared packages before installing dependencies. It checks import boundaries, builds Next.js, and copies `.next/static` and `public` beside the standalone server so CSS, JavaScript, fonts, and public assets are served correctly. The bootstrap uses the Turbo version pinned in the lockfile. If the service was configured manually, update **both Build Command and Start Command** in Render Settings before redeploying.

   For the notification worker, use Build Command `node scripts/build-deployment.mjs worker` and Start Command `cd .deploy/worker && npm run start -w @peregrine/notification-worker`.

   On Render, run migrations from the prepared web workspace: `cd .deploy/web && npm run db:migrate`. Use this same command if configuring Render's Pre-Deploy Command; the worker does not own migrations. The prepared workspace reads Render's `DATABASE_URL`; local environment files are not copied. Root-level migration commands elsewhere in this guide apply to a normal local checkout with dependencies installed.

   **Existing services using the original root build:** If your Build Command starts with `npm ci --include=dev && npm run build -w @peregrine/web`, use Pre-Deploy Command `npm run db:migrate` and Start Command `node apps/web/.next/standalone/apps/web/server.js`. That build does not create `.deploy/web`. Keep its existing static/public asset copy commands. When switching to the isolated build above, update all three commands (Build, Pre-Deploy, and Start) together.

   See [monorepo boundaries and isolated pipelines](MONOREPO.md) for CI, mobile builds, and build isolation details.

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
| `APP_URL` | For invitations | Public origin used in invitation links: `https://pmflow.rizcky.com`. Falls back to `NEXT_PUBLIC_APP_URL` if absent. |
| `RESEND_API_KEY` | For invitations | Server-only Resend API key with sending access to the verified sending domain. |
| `EMAIL_FROM` | For invitations | Sender on the verified domain: `PMFlow <invites@send.rizcky.com>`. |
| `NODE_ENV` | ⬜ Auto-set | Set to `production` by hosting platforms automatically. Affects DB pool size (20 in prod, 10 in dev). |

### Team invitation email setup

The Resend sending domain is `send.rizcky.com`; the application is hosted at `https://pmflow.rizcky.com`. These serve different purposes and do not need to match. Use the sender `PMFlow <invites@send.rizcky.com>` with a Resend API key that has sending access to this domain. The integration uses Resend's HTTPS API.

In Render, select **pmflow-web → Environment**, add `RESEND_API_KEY`, `EMAIL_FROM`, and `APP_URL` from the table above, and save. Keep the API key in Render's environment settings; do not commit it. Set **Settings → Pre-Deploy Command** to match the build layout: `cd .deploy/web && npm run db:migrate` for the isolated build (as in the blueprint), or `npm run db:migrate` for the original root build. Deploy the updated code to apply migration `0010_team_invitations` and enable the invitation page.

Only team or workspace administrators can send invitations. Click **Invite** in the team's settings and wait for the sent confirmation. Invitees appear in the members list after accepting. Links expire after seven days and can be accepted once. New users create a password; existing users enter their current password. Accounts created by the previous invite implementation without a password can set one through a new invitation. Existing membership roles and passwords are preserved. Re-enter the person's details and invite them again to resend; this creates a new link.

If sending fails, the form shows the error and keeps the entered details. Check Resend's email logs for rejected, bounced, or delivered messages and confirm the API key can send from `send.rizcky.com`. A sent confirmation means Resend accepted the request, not that the recipient's inbox has received it. Browser tests disable real email sending; verify real delivery with a test address after deployment.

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
```


### Public site, SEO, and analytics

The public homepage and Indonesian resource pages are included in the web deployment. The existing workspace routes remain authenticated and have `noindex` metadata. There is no SEO database migration. Optional Render variables: `GOOGLE_SITE_VERIFICATION` for Search Console HTML verification and `NEXT_PUBLIC_GA_MEASUREMENT_ID` for consent-based GA4. Rebuild after changing either value. Disable GA4 Enhanced Measurement before enabling the measurement ID. See [SEO operations](seo/OPERATIONS.md) for owner-account setup, measurement limits, and the six-month editorial/research schedule.

### ClickUp task import

Before deploying the importer, apply migration `0011_clickup_import_and_checklists` using the service's existing Pre-Deploy Command. It adds source-ID duplicate protection and persistent checklist items. The feature is under **Settings → Import**; see [ClickUp import](CLICKUP_IMPORT.md) for mappings, date formats, flattening rules, and document-link behavior. The supplied sample CSV is not imported automatically or included in public assets.
