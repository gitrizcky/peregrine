import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { auth, signOut } from "@/auth";
import { createSession } from "@/lib/server/auth";
import { findOrCreateGoogleUser } from "@/lib/server/oauth";
import { safeCheckoutPath } from "@/lib/server/orders";
import { landingPath, lastWorkspaceCookie } from "@/lib/server/workspaces";

export const dynamic = "force-dynamic";

/** Final step of Google sign-in: swaps the short-lived Auth.js identity for the normal `peregrine_session`. */
export async function GET(request: Request) {
  const next = safeCheckoutPath(new URL(request.url).searchParams.get("next"));
  const fail = () => NextResponse.redirect(new URL(next ? `/login?error=google&next=${encodeURIComponent(next)}` : "/login?error=google", request.url));

  const session = await auth();
  const email = session?.user?.email;
  const sub = session?.user?.id;
  if (!email || !sub) return fail();

  let userId: string;
  try {
    ({ userId } = await findOrCreateGoogleUser({ sub, email, name: session.user?.name }));
    await createSession(userId);
  } catch {
    return fail();
  } finally {
    // The Google identity has been used; only our own session cookie should remain.
    await signOut({ redirect: false });
  }

  const destination = next ?? (await landingPath(userId, (await cookies()).get(lastWorkspaceCookie)?.value));
  return NextResponse.redirect(new URL(destination, request.url));
}
