"use server";

import { getDb } from "@peregrine/database";
import { users, workspaceMembers, workspaces, teams } from "@peregrine/database/schema";
import { eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { clearSession, createSession, verifyPassword } from "@/lib/server/auth";
import { registerUser, RegistrationError } from "@/lib/server/registration";

export async function signupAction(formData: FormData) {
  let created;
  try {
    created = await registerUser({ name: formData.get("name"), email: formData.get("email"), password: formData.get("password") });
  } catch (error) {
    if (error instanceof RegistrationError) redirect(`/register?error=${error.code}`);
    throw error;
  }
  // This marker is consumed only inside the authenticated, verified workspace.
  if ((await cookies()).get("moovit_analytics")?.value === "granted") (await cookies()).set("moovit_signup", created.user.id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 86400 });
  redirect(created.emailSent ? "/verify-email?sent=1" : "/verify-email?delivery=failed");
}

export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    redirect("/login?error=invalid");
  }

  if (!user.emailVerifiedAt) redirect("/verify-email");

  // Each browser keeps its own session so signing in on another device stays independent.
  await createSession(user.id);

  const [workspace] = await db
    .select({ slug: workspaces.slug, teamId: teams.id })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .leftJoin(teams, eq(teams.workspaceId, workspaces.id))
    .where(eq(workspaceMembers.userId, user.id))
    .orderBy(isNull(teams.id))
    .limit(1);

  if (!workspace) redirect("/");
  // A workspace whose teams were all deleted still opens, at settings where a new team can be created.
  redirect(workspace.teamId ? `/${workspace.slug}/team/${workspace.teamId}/issues` : `/${workspace.slug}/settings#teams`);
}

export async function logoutAction() {
  await clearSession();
  redirect("/login");
}
