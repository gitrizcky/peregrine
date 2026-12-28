# Peregrine — Deployment Guide

Target domain: **kanbankita.my.id**

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Option A — Render + Neon (Recommended, $7/mo)](#2-option-a--render--neon-recommended-7mo)
3. [Option B — Render + Render PostgreSQL ($14/mo)](#3-option-b--render--render-postgresql-14mo)
4. [Option C — Deploy to Vercel](#4-option-c--deploy-to-vercel)
5. [Database Setup (shared)](#5-database-setup-shared)
6. [Run Migrations in Production](#6-run-migrations-in-production)
7. [Connect Custom Domain kanbankita.my.id](#7-connect-custom-domain-kanbankitawork)
8. [Smoke Test Checklist](#8-smoke-test-checklist)
9. [Environment Variable Reference](#9-environment-variable-reference)
10. [Local Development Setup](#10-local-development-setup)

---

## 1. Prerequisites

- Git repository pushed to GitHub (or GitLab/Bitbucket)
- A [Render](https://render.com) **or** [Vercel](https://vercel.com) account (free tier works)
- Access to the DNS settings for `kanbankita.my.id` (and for `moovit.work` and `rizcky.com`, whose old hosts keep redirecting to it)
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

   On Render, run migrations from the prepared web workspace: `cd .deploy/web && npm run db:migrate`. Use this same command if configuring Render's Pre-Deploy Command. The prepared workspace reads Render's `DATABASE_URL`; local environment files are not copied. Root-level migration commands elsewhere in this guide apply to a normal local checkout with dependencies installed.

   **Existing services using the original root build:** If your Build Command starts with `npm ci --include=dev && npm run build -w @peregrine/web`, use Pre-Deploy Command `npm run db:migrate` and Start Command `node apps/web/.next/standalone/apps/web/server.js`. That build does not create `.deploy/web`. Keep its existing static/public asset copy commands. When switching to the isolated build above, update all three commands (Build, Pre-Deploy, and Start) together.

   See [monorepo boundaries and isolated pipelines](MONOREPO.md) for CI and build isolation details.

4. **Do not deploy yet** — set environment variables first.

### 2.3 Set Environment Variables

In your Web Service → **Environment** tab, add:

| Key | Value |
|-----|-------|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Paste the Neon connection string from step 2.1 |
| `NEXT_PUBLIC_APP_URL` | `https://kanbankita.my.id` |
| `BETTER_AUTH_URL` | `https://kanbankita.my.id` |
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
| `NEXT_PUBLIC_APP_URL` | `https://kanbankita.my.id` |
| `BETTER_AUTH_URL` | `https://kanbankita.my.id` |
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
| `NEXT_PUBLIC_APP_URL` | `https://kanbankita.my.id` | Production |
| `NEXT_PUBLIC_APP_URL` | `https://<your-preview-url>.vercel.app` | Preview |
| `BETTER_AUTH_URL` | `https://kanbankita.my.id` | Production |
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

> **Migration `0020_issue_description_search_strip_html`** rebuilds `issues.search_vector`, a stored generated column. That rewrites the `issues` table under an exclusive lock and builds its search index without `CONCURRENTLY`, so task reads and writes wait until it finishes: seconds for thousands of tasks, longer for very large tables. Run it in a quiet window. The app works with either the old or the new search index, so it can be applied before or together with the deploy.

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

## 7. Connect Custom Domain kanbankita.my.id

The app was served at `pmflow.rizcky.com` (as PMFlow), then at `moovit.work` (as Moovit), and is now `kanbankita.my.id` (KanbanKita). Both old hosts must stay attached to the same service: `next.config.ts` permanently redirects every request on `pmflow.rizcky.com`, `moovit.work`, `www.moovit.work`, and `www.kanbankita.my.id` to the same path on `https://kanbankita.my.id` in a single hop, which moves indexed pages, bookmarks, and old invitation links over. Keep `moovit.work` registered and renewed; if it lapses, every invitation link already emailed breaks.

### 7.1 On Render

1. Render dashboard → your web service → **Settings** → **Custom Domains**
2. Click **Add Custom Domain** → enter `kanbankita.my.id`, then add `www.kanbankita.my.id` as well. Keep `moovit.work`, `www.moovit.work`, and `pmflow.rizcky.com` in the list.
3. In the DNS settings for `kanbankita.my.id`, add the records Render shows. Typically:

   | Type | Name | Value | TTL |
   |------|------|-------|-----|
   | `ALIAS`/`ANAME` (or the `A` record Render lists) | `@` | `pmflow-web.onrender.com` | 3600 |
   | `CNAME` | `www` | `pmflow-web.onrender.com` | 3600 |

   Leave the existing `pmflow` CNAME in the `rizcky.com` zone and the `moovit.work` records untouched. If the `.my.id` registrar's DNS does not support `ALIAS`/`ANAME` at the apex, use the `A` record Render lists instead.

4. Wait for DNS propagation (typically 5–30 minutes) and for Render to show **Certificate issued** for `kanbankita.my.id` and `www.kanbankita.my.id`

### 7.2 On Vercel

1. Vercel dashboard → your project → **Settings** → **Domains**
2. Add `kanbankita.my.id` and `www.kanbankita.my.id`, and keep `moovit.work`, `www.moovit.work`, and `pmflow.rizcky.com`
3. Add the DNS records Vercel shows for `kanbankita.my.id` (an `A` record for `@` and a `CNAME` to `cname.vercel-dns.com` for `www`)
4. Wait for DNS propagation — Vercel auto-provisions TLS

### 7.3 Verify DNS propagation

```bash
dig kanbankita.my.id +short
dig www.kanbankita.my.id CNAME +short
# Should return the targets you set
```

Or use [dnschecker.org](https://dnschecker.org) to check from multiple regions.

### 7.4 Update environment variables and deploy

Deploy the KanbanKita code only after `https://kanbankita.my.id` serves the app with a valid certificate; otherwise the redirects from `moovit.work` and `pmflow.rizcky.com` point at a domain that does not work yet. Also verify `kanbankita.my.id` as a Resend sending domain first (see `docs/seo/OPERATIONS.md`), or invitation, verification, and reset emails will fail. Then update these in your hosting dashboard:

```
NEXT_PUBLIC_APP_URL=https://kanbankita.my.id
BETTER_AUTH_URL=https://kanbankita.my.id
APP_URL=https://kanbankita.my.id
```

Then trigger a redeploy (push a commit, or use the "Redeploy" button). `NEXT_PUBLIC_*` values are build-time, so a rebuild is required.

### 7.5 Verify the move

```bash
curl -sI https://kanbankita.my.id/panduan/apa-itu-scrum | grep -i -e '^HTTP' -e '^location'
# HTTP/2 308, location: https://kanbankita.my.id/panduan/apa-itu-scrum
curl -s https://kanbankita.my.id/robots.txt   # Sitemap: https://kanbankita.my.id/sitemap.xml
```

Signed-in sessions do not carry over between domains; users sign in once on `kanbankita.my.id`. See `docs/seo/OPERATIONS.md` for the Search Console change of address.

---

## 8. Smoke Test Checklist

After deployment, verify these in order:

- [ ] `https://kanbankita.my.id/login` loads (no 500 error)
- [ ] Register a new account → redirects to workspace
- [ ] Create a team → team appears in sidebar
- [ ] Create a task → task appears in issue list
- [ ] Open task detail panel → properties editable, comments work
- [ ] Switch to Board view → kanban columns visible, drag-and-drop works
- [ ] Go to Projects → create a project
- [ ] Go to Cycles → create a cycle, assign tasks
- [ ] Go to Settings → team management loads
- [ ] `https://kanbankita.my.id/api/search?q=test` returns JSON (not 500)
- [ ] TLS is valid (padlock icon in browser, no mixed-content warnings)

---

## 9. Environment Variable Reference

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | ✅ Yes | PostgreSQL connection string. Format: `postgres://user:pass@host:port/dbname` |
| `NEXT_PUBLIC_APP_URL` | ✅ Yes | Full public URL of the app. Used for redirects and auth callbacks. Example: `https://kanbankita.my.id` |
| `BETTER_AUTH_URL` | ✅ Yes | Same as `NEXT_PUBLIC_APP_URL`. Must match the deployed URL exactly. |
| `BETTER_AUTH_SECRET` | ✅ Yes | Random 32-byte secret for signing session tokens. Generate: `openssl rand -base64 32` |
| `APP_URL` | For registration and invitations | Public origin used in verification and invitation links: `https://kanbankita.my.id`. Falls back to `NEXT_PUBLIC_APP_URL` if absent. |
| `EMAIL_ENCRYPTION_KEY` | ✅ Yes (production) | Base64 of 32+ random bytes. Encrypts stored email addresses and keys their lookup hash. Generate once: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. **Back it up and never change it**: without it every stored email is unreadable and nobody can sign in. The app refuses to run in production without it. |
| `RESEND_API_KEY` | For registration and invitations | Server-only Resend API key with sending access to the verified sending domain. |
| `EMAIL_FROM` | For registration and invitations | Sender on the verified domain: `KanbanKita <invites@kanbankita.my.id>`. |
| `NODE_ENV` | ⬜ Auto-set | Set to `production` by hosting platforms automatically. Affects DB pool size (20 in prod, 10 in dev). |

### Encrypted email addresses

Email addresses in `users` and `team_invitations` are stored encrypted (AES-256-GCM) next to a keyed lookup hash (`email_hash`, HMAC-SHA256 of the lowercased address). Login, registration, password reset and invitations find people by that hash; the plain address only exists in memory.

Rolling this out to a database that already has users takes two steps, both in the Pre-Deploy Command (`render.yaml` already runs them in this order):

1. `npm run db:migrate` applies `0024_email_blind_index` (adds `email_hash`, replaces the unique constraint on `users.email`).
2. `npm run db:encrypt-emails` converts every existing row. It is safe to repeat, changes nothing for rows already converted, and fails without touching a table if two addresses collide once lowercased.

Set `EMAIL_ENCRYPTION_KEY` **before** the first deploy with this change. Until step 2 has run, existing accounts cannot be found by email, so do not serve traffic in between. Local development and tests fall back to a fixed insecure key, so `npm run db:seed` and `next dev` work without configuration, but a local database must be re-seeded (or converted with `npm run db:encrypt-emails` using the same key) if you later set a real key. A follow-up migration can make `email_hash` `NOT NULL` once every environment has been converted.

### Founder dashboard

`/founder` shows revenue, plans ending soon, orders, vouchers and duplicate payments. Set `FOUNDER_EMAILS` in the web service's environment to the emails that may open it, separated by commas. Unset means nobody; everyone else gets a 404. The account must already exist with a verified email, and its login must be less than 12 hours old. Anyone who controls a listed account can mark orders paid, so protect that mailbox with 2-step verification. Changes made there are kept in `peregrine.founder_actions`.

### Registration email verification

Apply migration `0013_email_verification` through the web service's existing Pre-Deploy Command before running the updated application. It marks all accounts already in the database as verified, preserving their browser sessions. New accounts start unverified. The development seed explicitly verifies demo accounts.

Registration requires the same `RESEND_API_KEY`, `EMAIL_FROM`, and `APP_URL` configuration as invitations. Production links require HTTPS. Missing configuration blocks registration before an account is created. A delivery failure after account creation keeps the account and workspace pending, with no session, so the user can recover at `/verify-email` using their email and password.

Verification links expire after 24 hours. Opening a link displays a confirmation page; the user must select **Verify email**, then log in with their password. Each link works once. Pending accounts cannot log in and cannot use existing sessions. Accepting a delivered team invitation also verifies its email address.

The resend form requires the account's password. Requests are limited in the database to one attempt per minute and five per hour, including the initial verification email. Failed password checks and delivery attempts consume limits; requests blocked by the minute limit do not consume the hourly allowance. A successful resend replaces previous links; a failed send preserves the previous working link. Check spam folders and Resend logs when delivery is delayed. Provider acceptance does not guarantee inbox delivery.

After deployment, register with a controlled test inbox, confirm the verification email arrives with the correct `https://kanbankita.my.id/verify-email` link, and confirm login is blocked until the button is selected. Verify that the link cannot be reused and that a replacement email invalidates an older link. Check an existing account can still log in and accept a team invitation. Automated tests mock delivery or seed tokens and never send real email.

For database integration tests, point `EMAIL_VERIFICATION_TEST_DATABASE_URL` at a dedicated PostgreSQL database whose name contains `test` or `e2e`, then run `npm run test -w @peregrine/web -- src/lib/server/email-verification.integration.test.ts`. The role must be able to create databases: tests create and remove their own temporary database, apply the real migrations, and mock email delivery.

### Password reset

Apply migration `0017_narrow_johnny_storm` through the same Pre-Deploy Command; it adds the `password_resets` table. Reset uses the same `RESEND_API_KEY`, `EMAIL_FROM`, and `APP_URL` configuration as verification and invitations, and the same Resend sending domain.

From `/login`, **Forgot password?** leads to `/forgot-password`. Submitting an email always shows the same confirmation message, whether or not an account exists for it, so the response never reveals which emails are registered; requests are limited to one per minute and five per hour per email, same as verification resends. The link at `/reset-password?token=...` expires in 1 hour and can only be used once. Successfully resetting a password signs out every other browser session for that account.

For database integration tests, point `PASSWORD_RESET_TEST_DATABASE_URL` at a dedicated PostgreSQL database whose name contains `test` or `e2e`, then run `npm run test -w @peregrine/web -- src/lib/server/password-reset.integration.test.ts`. Same requirements as the email verification integration tests above.

### Removing workspace members

Workspace admins can remove anyone except themselves from **Settings → Members**. No migration is needed. Removal deletes the person's workspace membership and their memberships in that workspace's teams, and unassigns them (and clears their story point allocation) on that workspace's tasks that are not completed or cancelled. The account itself, other workspaces, completed task history, created tasks, and comments are kept, so the person can be invited again later.

For database integration tests, point `MEMBERS_TEST_DATABASE_URL` at a dedicated PostgreSQL database whose name contains `test` or `e2e`, then run `npm run test -w @peregrine/web -- src/lib/server/members.integration.test.ts`. Same requirements as the email verification integration tests above.

### Multiple workspaces

Anyone signed in can create their own workspace at `/workspaces/new`, reachable from the workspace switcher at the top of the sidebar (**Create workspace**). A new workspace gets the same starter "Engineering" team, workflow, labels, and "Sprint 1" as registration, with the creator as Admin. People who joined only by invitation, or who were removed from every workspace, are sent to that page after login instead of the homepage. The switcher lists every workspace the person belongs to; login reopens the workspace the browser used last (the `kanbankita_workspace` cookie), falling back to the oldest one. No migration is needed.

For database integration tests, point `WORKSPACES_TEST_DATABASE_URL` at a dedicated PostgreSQL database whose name contains `test` or `e2e`, then run `npm run test -w @peregrine/web -- src/lib/server/workspaces.integration.test.ts`. Same requirements as the email verification integration tests above.

### Team invitation email setup

The Resend sending domain is `kanbankita.my.id`, the same domain the application is hosted at. Use the sender `KanbanKita <invites@kanbankita.my.id>` with a Resend API key that has sending access to this domain. The integration uses Resend's HTTPS API.

In Render, select **pmflow-web → Environment**, add `RESEND_API_KEY`, `EMAIL_FROM`, and `APP_URL` from the table above, and save. Keep the API key in Render's environment settings; do not commit it. Set **Settings → Pre-Deploy Command** to match the build layout: `cd .deploy/web && npm run db:migrate` for the isolated build (as in the blueprint), or `npm run db:migrate` for the original root build. Deploy the updated code to apply migration `0010_team_invitations` and enable the invitation page.

Only team or workspace administrators can send invitations. Click **Invite** in the team's settings and wait for the sent confirmation. Invitees appear in the members list after accepting. Links expire after seven days and can be accepted once. New users create a password; existing users enter their current password. Accounts created by the previous invite implementation without a password can set one through a new invitation. Existing membership roles and passwords are preserved. Re-enter the person's details and invite them again to resend; this creates a new link.

If sending fails, the form shows the error and keeps the entered details. Check Resend's email logs for rejected, bounced, or delivered messages and confirm the API key can send from `kanbankita.my.id`. A sent confirmation means Resend accepted the request, not that the recipient's inbox has received it. Browser tests disable real email sending; verify real delivery with a test address after deployment.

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
