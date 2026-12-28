import "server-only";
import { notFound, redirect } from "next/navigation";
import { founderSessionMs, isFounderEmail } from "@/lib/founder-emails";
import { getCurrentSession } from "./auth";

/** Who is asking for /founder. "stale" is a founder whose login is too old. */
export async function founderAccess(now = new Date()) {
  const session = await getCurrentSession();
  if (!session) return { state: "anonymous" as const };
  // Sessions exist only for verified emails, so a listed address is proven to belong to this account.
  if (!isFounderEmail(session.user.email)) return { state: "denied" as const };
  const fresh = now.getTime() - session.signedInAt.getTime() < founderSessionMs;
  return { state: fresh ? "ok" as const : "stale" as const, user: session.user };
}

/**
 * Call first in EVERY /founder page and action; layouts do not run again on client navigation, and actions can be
 * called directly. Everyone else sees an ordinary 404, so the page does not reveal itself.
 */
export async function requireFounder() {
  const access = await founderAccess();
  if (access.state === "anonymous") redirect("/login");
  if (access.state === "denied") notFound();
  if (access.state === "stale") redirect("/founder/verify");
  return access.user;
}
