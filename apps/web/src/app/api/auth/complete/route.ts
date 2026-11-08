import { cookies } from "next/headers";
import { auth, signOut } from "@/auth";
import { createSession } from "@/lib/server/auth";
import { findOrCreateGoogleUser } from "@/lib/server/oauth";
import { safeCheckoutPath } from "@/lib/server/orders";
import { landingPath, lastWorkspaceCookie } from "@/lib/server/workspaces";

export const dynamic = "force-dynamic";

/** Relative on purpose: behind Render's proxy `request.url` carries the internal hostname, not kanbankita.my.id. */
const redirectTo = (path: string) => new Response(null, { status: 307, headers: { Location: path, "Cache-Control": "no-store" } });

/** Final step of Google sign-in: swaps the short-lived Auth.js identity for the normal `peregrine_session`. */
export async function GET(request: Request) {
  const next = safeCheckoutPath(new URL(request.url).searchParams.get("next"));
  const fail = () => redirectTo(next ? `/login?error=google&next=${encodeURIComponent(next)}` : "/login?error=google");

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
  return redirectTo(destination);
}
