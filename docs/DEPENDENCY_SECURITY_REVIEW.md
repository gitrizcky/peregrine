# Dependency security review — 22 October 2026

> **Update, 31 October 2026:** the Expo mobile app, its API client and the notification worker were removed (preserved in the git tag `mobile-archive`), so the Expo, React Native and Jest advisories below no longer apply. Render only builds the pruned web tree; on that date its audit showed no mobile packages, and its two high findings came from development tools (`shadcn` CLI → express → body-parser, and `vitest` → vite) that the standalone server does not load.

The reported Render installation warning covers the entire npm workspace, including mobile dependencies and development tools. It does not by itself establish which vulnerabilities are reachable in the deployed web server.

## Evidence and limitations

- Reviewed the current `package-lock.json`, workspace manifests, Render build configuration, and the saved npm audit at `/tmp/peregrine-audit.json` (21 October 2026).
- The saved audit reports **68 affected packages: 53 high, 15 moderate, zero critical**. This differs from the user's reported 52 moderate findings; it is not a fresh reproduction of the Render warning.
- Every dependency path listed in that saved audit still exists in the current lockfile. The root advisory package versions below remain within the affected ranges recorded in that audit.
- A fresh `npm audit` could not complete: DNS failed in the sandbox; outside the sandbox, certificate validation failed, and a diagnostic retry encountered a network proxy block. No npm configuration was changed.
- No dependencies were upgraded. Current advisories and fixes need a successful fresh audit before declaring the issue resolved.

## Findings from the saved audit

| Root package | Locked version | Severity in saved audit | Affected area / next step |
| --- | --- | --- | --- |
| `braces` | 3.0.3 | High | Nested-pattern stack exhaustion; propagates through micromatch into Jest, Metro, lint and shadcn tooling. No patched range is recorded in the saved audit; check upstream fixes. |
| `node-forge` | 1.4.0 | High | RSA signature verification issue in Expo CLI/certificate tooling. Review supported Expo updates and a patched upstream release. |
| `vite` | 8.0.11, nested under Vitest | High | Development server/editor integration issues, several Windows-specific. Saved affected ranges extend through 8.1.5; verify a supported patched release. |
| `vitest`, `@vitest/mocker` | 4.1.5 | Moderate | Redirect mock path traversal/file read. Saved advisory identifies 4.1.11 as the first fixed version. |
| `turbo` | 2.9.12 | Moderate | Login callback CSRF/session fixation and local Yarn detection execution issue. Saved ranges indicate 2.9.14 addresses both. |
| `esbuild` | 0.18.20, 0.27.7 | Moderate | Development server file disclosure issues; older version comes through Drizzle tooling, 0.27.7 through tsx. Review parent updates; the newer advisory fixes at 0.28.1. |
| `decode-uri-component` | 0.2.2 | Moderate | Malformed input decoding denial of service, propagated through query-string/Expo Router. Saved audit affects versions through 0.4.2. |
| `sprintf-js` | 1.0.3 | Moderate | Unbounded precision denial of service, propagated through argparse/js-yaml/Jest tooling. Saved audit affects versions through 1.1.3. |

The table groups the underlying advisory findings into 8 dependency groups. Parent packages are also flagged when they depend on those packages; 68 affected packages does not mean 68 independent root vulnerabilities. Some parents have multiple underlying advisories.

Underlying advisory references from the saved report:

- Braces: https://github.com/advisories/GHSA-vfj7-8cjw-p6xm
- Node-forge: https://github.com/advisories/GHSA-86w9-cpqp-85rv
- Vitest: https://github.com/advisories/GHSA-82fw-gwwq-j7x9
- Turbo: https://github.com/advisories/GHSA-3qcw-2rhx-2726 and https://github.com/advisories/GHSA-hcf7-66rw-9f5r
- Esbuild: https://github.com/advisories/GHSA-67mh-4wv8-2f99 and https://github.com/advisories/GHSA-g7r4-m6w7-qqqr
- Decode URI component: https://github.com/advisories/GHSA-vcc3-ghjq-m6fr
- Sprintf: https://github.com/advisories/GHSA-hp3w-g68c-fv3c
- Vite: GHSA-v6wh-96g9-6wx3, GHSA-fx2h-pf6j-xcff, GHSA-698v-4r3x-3vcv, GHSA-r825-w8mm-5pxw, GHSA-587h-7wmj-h5pm.

## Web runtime checks

The saved audit does not flag `next`, `react`, `react-dom`, or `postgres`. This is limited to that report and does not prove the deployed server has no vulnerabilities.

Current lockfile versions are Next.js 16.4.2, sharp 0.35.5, and PostCSS 8.5.23. Next.js's 14 October security bulletin identifies Next.js 16.4.1 as patched for its three listed issues and sharp 0.35.5 as patched for the listed image optimization issue. The current lockfile meets those thresholds:
https://nextjs.org/blog/nextjs-security-update-october-14-2026

The PostCSS advisory GHSA-fxqj-rqcc-2cmp identifies 8.5.23 as patched; the lockfile meets that threshold:
https://github.com/postcss/postcss/security/advisories/GHSA-fxqj-rqcc-2cmp

## Recommended follow-up

1. Run `npm audit --json > npm-audit.json` from the repository root in an environment with registry access. Capture the report even if the command exits nonzero due to findings.
2. Prioritize compatible updates of Turbo, Vitest/Vite, and tsx. Verify available versions against current advisories, update the lockfile, and run the relevant workspace tests and checks.
3. Review Expo/Jest/React Native upgrades together to preserve SDK compatibility. Review Drizzle, shadcn and lint tooling separately. Do not use `npm audit fix --force`: saved suggestions include Expo 55 → 44 and Drizzle Kit 0.31 → 0.18 downgrades.
4. Audit the packaged standalone server dependencies separately from the whole monorepo, and inspect reachability before assigning production exposure. `--omit=dev` alone still includes mobile packages declared as production dependencies.
5. Repeat the audit after updates and record residual advisories with their affected features and mitigation. Keep build tooling findings tracked even when a feature is absent from the deployed server.
