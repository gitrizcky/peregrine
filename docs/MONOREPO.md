# Monorepo boundaries and isolated pipelines

Peregrine keeps one npm workspace repository and one lockfile. The deployable app gets a prepared build tree containing only that app and the packages it declares as dependencies.

| App | Included shared packages | Output |
| --- | --- | --- |
| `apps/web` | `database`, `types`, `scheduling` | Next.js standalone server with static/public assets |

The Expo mobile companion, its API client, the `/api/v1` mobile REST API and the push-notification worker were removed on 31 October 2026 before launch. Their last state is preserved in the git tag `mobile-archive`. Database tables they used remain in `packages/database/src/schema.ts` until a separate migration drops them.

## Import rules

Run `npm run check:boundaries`. Root `npm run lint`, the deployment build script, and the CI workflow enforce the rules.

- Apps cannot import another workspace's source. Cross-workspace imports must use declared `@peregrine/*` package exports. Relative imports cannot leave their workspace.
- `scheduling` contains pure calendar, WBS, dependency, CPM, and import rules and depends only on `types`. It is available to the web client and server.
- `types` has no internal package dependencies; `database` can depend on `types`.
- `types` and `scheduling` stay platform-independent: no Next.js, React, Node builtins, database code, or direct `process.env` configuration.
- The web app cannot import native platform modules. The database package cannot depend on UI frameworks.
- Runtime imports from `"use client"` modules are followed through local helpers and shared packages. They cannot reach `lib/server`, `server-only`, Node builtins, or `database`. Module-level `"use server"` actions are valid RPC boundaries and may be imported by client components. Type-only imports do not pull server code into a runtime bundle.
- App code must declare its dependencies, with root development tools available for tests. New shared packages must be added to the explicit dependency policy in `scripts/check-boundaries.mjs`.

The checker parses source imports, re-exports, literal `import()` and `require()` calls. It is an architectural check, not a replacement for Next.js server-only checks, server authorization, secret management, or review of computed imports and third-party code.

Keep reusable validation and data contracts in `types` (task create/patch/comment schemas live in `@peregrine/types/tasks`). Authorization and authoritative validation remain on the server; the shared task service is `apps/web/src/lib/server/tasks.ts`.

## Local builds

Use the existing root `npm install`/`npm ci` and `npm run dev` for development. For a deployment-equivalent build, run:

```bash
npm run build:web
```

It recreates the ignored `.deploy/web` directory, runs `turbo prune`, installs the pruned lockfile with `npm ci --include=dev`, checks boundaries, then builds. It leaves source directories and local environment files alone, requires registry access, and deliberately does not copy `.env.local`.

To inspect or audit the web build dependencies without building:

```bash
node scripts/prepare-build.mjs web
cd .deploy/web
npm ci --include=dev
npm audit
```

Build isolation does not fix vulnerable dependencies, and the build tree includes development tools that the standalone server never loads. Audit the web standalone runtime separately when assessing server exposure.

## CI and release ownership

`.github/workflows/web.yml` calls `app-checks.yml`, which installs from the pruned lockfile, checks boundaries across the full checkout, runs the boundary regression tests, then lints, typechecks, tests and builds the web app and its shared packages. Pushes to `main`, matching pull requests, and manual dispatch are supported. No automatic publishing or production database changes are performed by the workflow.

Render runs one native Node web service. Keep Root Directory unset and use:

| Service | Build Command | Start Command |
| --- | --- | --- |
| Web | `node scripts/build-deployment.mjs web` | `node .deploy/web/apps/web/.next/standalone/apps/web/server.js` |

For manually configured services, update dashboard commands and build filters to match `render.yaml`; pushing a YAML file alone does not reconfigure a manually managed service.

Database migrations belong to the web release. From Render Shell or a Pre-Deploy Command, use `cd .deploy/web && npm run db:migrate`. The prepared web tree includes the migration config and files. Keep the Neon connection string in Render's environment.

Turborepo's pruning behavior is documented at https://turborepo.dev/docs/reference/prune.
