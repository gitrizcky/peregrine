# Peregrine Deployment Notes

## Required Environment Variables

- `DATABASE_URL`: PostgreSQL connection string.
- `BETTER_AUTH_SECRET`: retained for future auth compatibility; manual auth does not currently depend on it.
- `BETTER_AUTH_URL`: app URL, for example `http://localhost:3000` locally.
- `LINEAR_API_KEY`: optional; required only for one-time Linear import.
- `NEXT_PUBLIC_APP_URL`: public app URL.

## Local Setup

```bash
npm install
npm run db:migrate
npm run db:seed
npm run dev -w @peregrine/web
```

Seed login:

```text
maya@example.com / password123
```

## Linear Import

Linear API keys must be sent as the raw `Authorization` header value, not as `Bearer <token>`.

```bash
npm run linear:import
```

The import is idempotent. It stores Linear IDs on imported teams, statuses, labels, projects, issues, comments, and users.

## Vercel Readiness Checklist

1. Add all required environment variables to the Vercel project.
2. Run `npm run db:migrate` against the production database.
3. Optionally run `npm run linear:import` once against the production database.
4. Deploy the Next.js app from `apps/web`.
5. Smoke check `/login`, signup/login, issues, board, projects, cycles, settings, and `/api/search?q=command`.
