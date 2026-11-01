import { NextResponse, type NextRequest } from "next/server";
import { isWorkspacePath, sessionCookieName } from "@/lib/route-access";

// The workspace layout's requireUser() redirect runs after its loading.tsx has started
// streaming, so it reaches the browser as a 200 with a meta refresh. Crawlers then report
// unknown URLs as soft 404s. Redirecting signed-out requests here sends a real 307 instead.
// Only the cookie's presence is checked; requireUser() still validates the session.
export function proxy(request: NextRequest) {
  if (isWorkspacePath(request.nextUrl.pathname) && !request.cookies.has(sessionCookieName)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Skip API routes, Next.js assets, and files such as /robots.txt or /social-preview.png.
  matcher: ["/((?!api/|_next/|.*\\.[^/]+$).*)"],
};
