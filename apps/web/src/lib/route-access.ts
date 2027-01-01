// Kept free of server-only imports so src/proxy.ts can use it.
export const sessionCookieName = "peregrine_session";

/**
 * First path segments that are not workspaces. Everything else at the top level is caught by
 * the (workspace)/[workspace] route, so a new public or auth route must be listed here or
 * signed-out visitors are sent to /login. route-access.test.ts checks this against src/app.
 */
export const nonWorkspaceSegments = new Set([
  "api", "llms.txt",
  // (marketing)
  "fitur", "harga", "ketentuan", "panduan", "pesan", "privasi", "template", "tentang",
  // (auth)
  "forgot-password", "invite", "login", "register", "reset-password", "verify-email", "workspaces",
  // (founder)
  "founder",
]);

/**
 * Files served at the site root, from public/ or from app metadata routes (robots.ts, sitemap.ts, manifest.ts, icon.svg).
 * route-access.test.ts checks this against both, so a new root file must be listed here.
 */
export const rootFiles = new Set([
  "/robots.txt", "/sitemap.xml", "/llms.txt", "/favicon.ico", "/icon.svg", "/apple-icon.png", "/social-preview.png",
  // PWA: app/manifest.ts and the service worker in public/.
  "/manifest.webmanifest", "/sw.js",
]);

/**
 * A single-segment path with a file extension that is not a real root file, such as /random.php.
 * Workspace slugs never contain a dot, but such a path still reaches the [workspace] route, whose
 * loading skeleton streams a 200 (a soft 404) before the auth redirect. Nested paths such as
 * /screenshots/missing.png match no route and already return a real 404.
 */
export function isUnknownRootFile(pathname: string) {
  return /^\/[^/]*\.[^/]+$/.test(pathname) && !rootFiles.has(pathname);
}

export function isWorkspacePath(pathname: string) {
  const segment = pathname.split("/")[1];
  // Workspace slugs are [a-z0-9-]; a dotted segment is a file such as /robots.txt, never a workspace.
  return Boolean(segment) && !segment.includes(".") && !nonWorkspaceSegments.has(segment);
}

/** Routes under app/(workspace)/[workspace]. route-access.test.ts checks this against the folder. */
export const workspaceSections = new Set(["my-issues", "reports", "settings", "team", "timeline", "today"]);

/**
 * A URL that could be a real workspace page: a known section, or a bare /slug ending in the 6 hex characters every
 * generated slug has. A bare slug without that suffix looks the same as a mistyped public URL, so it only counts when
 * it carries ?issue=, as notification links do. Used for signed-out visitors, to send real 404s for everything else.
 */
export function looksLikeWorkspaceUrl(pathname: string, hasIssue = false) {
  const [, slug, section] = pathname.split("/");
  if (section) return workspaceSections.has(section);
  return hasIssue || /-[0-9a-f]{6}$/.test(slug);
}
