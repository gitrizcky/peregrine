# Monorepo boundaries and isolated pipelines

Peregrine keeps one npm workspace repository and one lockfile. Each app gets a prepared build tree containing only that app and the packages it declares as dependencies.

| App | Included shared packages | Output |
| --- | --- | --- |
| `apps/web` | `database`, `types`, `scheduling` | Next.js standalone server with static/public assets |
| `apps/mobile` | `api-client`, `types` | Expo Android JavaScript export |
| `apps/notification-worker` | `database`, `types` | Typechecked worker, started with tsx |

The Next.js API serves the mobile app. Files under `apps/web/src/lib/server/mobile` remain backend code; they are required by the web service. Mobile communicates with that API through `api-client`, and never connects to PostgreSQL directly.

## Import rules

Run `npm run check:boundaries`. Root `npm run lint`, the deployment build scripts, and all three CI workflows enforce the rules.

- Apps cannot import another app's source or declare another app as a dependency.
- Cross-workspace imports must use declared `@peregrine/*` package exports. Relative imports cannot leave their workspace.
- `scheduling` contains pure calendar, WBS, dependency, CPM, and import rules and depends only on `types`. It is available to the web client and server.
- `types` has no internal package dependencies; `api-client` can depend on `types`; `database` can depend on `types`.
- `types` and `api-client` stay platform-independent: no Next.js, Expo, React, Node builtins, database code, or direct `process.env` configuration. Pass configuration into the API client.
- The web app cannot import native platform modules. The mobile app cannot import Next.js, database drivers, or Node builtins in its application source. The database and worker cannot depend on UI frameworks.
- Runtime imports from `"use client"` modules are followed through local helpers and shared packages. They cannot reach `lib/server`, `server-only`, Node builtins, or `database`. Module-level `"use server"` actions are valid RPC boundaries and may be imported by client components. Type-only imports do not pull server code into a runtime bundle.
- App code must declare its dependencies, with root development tools available for tests. New shared packages must be added to the explicit dependency policy in `scripts/check-boundaries.mjs`.

The checker parses source imports, re-exports, literal `import()` and `require()` calls. It is an architectural check, not a replacement for Next.js server-only checks, server authorization, secret management, or review of computed imports and third-party code.

Keep reusable validation and data contracts in `types`; keep HTTP handling in `api-client`. Extract a separate domain package when there are actual pure business rules shared across clients. Authorization and authoritative validation remain on the server. Web and mobile UI components remain in their app folders.

## Local builds

Use the existing root `npm install`/`npm ci` and `npm run dev` for development. For deployment-equivalent builds, run one of:

```bash
npm run build:web
npm run build:mobile
npm run build:worker
```

Each command recreates its own ignored `.deploy/<target>` directory, runs `turbo prune`, installs the pruned lockfile with `npm ci --include=dev`, checks boundaries, then builds. It leaves source app directories and local environment files alone. These commands require registry access and deliberately do not copy `.env.local`. Supply build configuration through the process environment, including mobile `EXPO_PUBLIC_API_URL` when appropriate.

To inspect or audit an app's build dependencies without building:

```bash
node scripts/prepare-build.mjs web
cd .deploy/web
npm ci --include=dev
npm audit
```

Replace `web` with `mobile` or `worker`. Preparing a target deletes only its previous generated tree. The bootstrap uses the existing Turbo installation when available; otherwise npm downloads the exact Turbo version from the root lockfile.

Shared root development tools are retained by Turbo. Web and worker build trees exclude the mobile workspace and its Expo/Jest dependencies, but may still report advisories in their own or shared development tools. Build isolation does not fix vulnerable dependencies. Audit the web standalone runtime separately when assessing server exposure.

## CI and release ownership

`.github/workflows/web.yml`, `mobile.yml`, and `worker.yml` independently call `app-checks.yml`. Each installs from its own pruned lockfile, checks boundaries across the full checkout, runs the boundary regression tests, then lints, typechecks, tests and builds its app and shared packages. Pushes to `main`, matching pull requests, and manual dispatch are supported. App-specific source changes select the relevant workflow; shared types, lockfile and tooling changes can trigger multiple workflows.

The mobile job uploads its JavaScript export for inspection. Native signing, EAS credentials, APK/AAB builds, and store distribution remain the existing manual release steps in [ANDROID.md](ANDROID.md); the CI export is not a signed Android application. No automatic publishing or production database changes are performed by these workflows.

Render retains native Node services. Keep Root Directory unset and use:

| Service | Build Command | Start Command |
| --- | --- | --- |
| Web | `node scripts/build-deployment.mjs web` | `node .deploy/web/apps/web/.next/standalone/apps/web/server.js` |
| Worker | `node scripts/build-deployment.mjs worker` | `cd .deploy/worker && npm run start -w @peregrine/notification-worker` |

The Blueprint includes source filters for both services. Root lockfile changes can still trigger both services because the shared dependency graph changed. For manually configured services, update dashboard commands and build filters to match `render.yaml`; pushing a YAML file alone does not reconfigure a manually managed service.

Database migrations belong to the web/backend release. From Render Shell or an optional Pre-Deploy Command, use `cd .deploy/web && npm run db:migrate`. The prepared web tree includes the migration config and files. The worker and mobile workflows do not run migrations. Keep Render's Neon connection string in its environment; no database credentials belong in mobile public environment variables.

Turborepo's pruning behavior is documented at https://turborepo.dev/docs/reference/prune.

## Verification on 22 October 2026

- All 18 existing workspace lint/typecheck/test tasks passed, including 36 unit tests.
- Seven boundary regression tests passed, covering cross-app imports, mobile database/Next.js dependencies, shared Node imports, client-to-server transitive/dynamic imports, and valid Server Actions.
- The web production build (Webpack, separate `.next-e2e` output) and mobile Android export passed using the installed development dependency tree.
- All three prepared lockfiles passed `npm ci --dry-run --offline`; their workspace inventories match the table above. Web/worker lockfiles exclude Expo, React Native and Jest; mobile excludes Next.js and PostgreSQL.
- A full fresh isolated install could not finish offline because a required tarball was not cached. End-to-end installation/build verification of the prepared trees remains for CI with registry access. These changes do not claim a clean vulnerability audit or a completed deployment.
