import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/server/auth";
import { landingPath, lastWorkspaceCookie } from "@/lib/server/workspaces";

/** Who is signed in, for the static marketing header. Signed-out requests have no session cookie and skip the database. */
export async function GET() {
  const user = await getCurrentUser();
  const body = user ? { name: user.name, href: await landingPath(user.id, (await cookies()).get(lastWorkspaceCookie)?.value) } : { name: null };
  return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
}
