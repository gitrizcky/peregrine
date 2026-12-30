import { NextResponse, type NextRequest } from "next/server";
import { isUnknownRootFile, isWorkspacePath, looksLikeWorkspaceUrl, sessionCookieName } from "@/lib/route-access";

// The workspace layout's requireUser() redirect runs after its loading.tsx has started
// streaming, so it reaches the browser as a 200 with a meta refresh. Crawlers then report
// unknown URLs as soft 404s. Redirecting signed-out requests here sends a real 307 instead.
// Only the cookie's presence is checked; requireUser() still validates the session.
export function proxy(request: NextRequest) {
  // Probes such as /random.php or /wp-login.php would otherwise fall into the workspace route and
  // return a 200 loading skeleton. Answer them with a real 404.
  if (isUnknownRootFile(request.nextUrl.pathname)) return new NextResponse("Not found", { status: 404 });
  if (isWorkspacePath(request.nextUrl.pathname) && !request.cookies.has(sessionCookieName)) {
    // Mistyped or invented URLs get the branded 404: this path matches no route, so Next renders global-not-found.
    if (!looksLikeWorkspaceUrl(request.nextUrl.pathname, request.nextUrl.searchParams.has("issue"))) {
      return NextResponse.rewrite(new URL("/panduan/404/not-found", request.url));
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Skip API routes, Next.js assets, and nested files such as /screenshots/board.png. Root-level files
  // such as /robots.txt do reach the proxy so unknown ones (/random.php) can return a 404.
  matcher: ["/((?!api/|_next/|.+/[^/]*\\.[^/]+$).*)"],
};
