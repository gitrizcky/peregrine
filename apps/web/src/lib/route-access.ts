// Kept free of server-only imports so src/proxy.ts can use it.
export const sessionCookieName = "peregrine_session";

/**
 * First path segments that are not workspaces. Everything else at the top level is caught by
 * the (workspace)/[workspace] route, so a new public or auth route must be listed here or
 * signed-out visitors are sent to /login. route-access.test.ts checks this against src/app.
 */
export const nonWorkspaceSegments = new Set([
  "api",
  // (marketing)
  "fitur", "harga", "ketentuan", "panduan", "privasi", "template", "tentang",
  // (auth)
  "forgot-password", "invite", "login", "register", "reset-password", "verify-email", "workspaces",
]);

export function isWorkspacePath(pathname: string) {
  const segment = pathname.split("/")[1];
  return Boolean(segment) && !nonWorkspaceSegments.has(segment);
}
