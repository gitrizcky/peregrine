"use server";

import { getDb } from "@peregrine/database";
import { users } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { clearSession, createSession, verifyPassword } from "@/lib/server/auth";
import { registerUser, RegistrationError } from "@/lib/server/registration";
import { lastWorkspaceCookie, listUserWorkspaces, workspaceHomePath } from "@/lib/server/workspaces";

export async function signupAction(formData: FormData) {
  let created;
  try {
    created = await registerUser({ name: formData.get("name"), email: formData.get("email"), password: formData.get("password") });
  } catch (error) {
    if (error instanceof RegistrationError) redirect(`/register?error=${error.code}`);
    throw error;
  }
  // This marker is consumed only inside the authenticated, verified workspace.
  if ((await cookies()).get("kanbankita_analytics")?.value === "granted") (await cookies()).set("kanbankita_signup", created.user.id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 86400 });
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

  // Reopen the workspace this browser used last; people without one can create their own.
  const memberships = await listUserWorkspaces(user.id);
  const lastSlug = (await cookies()).get(lastWorkspaceCookie)?.value;
  const workspace = memberships.find((item) => item.slug === lastSlug) ?? memberships[0];
  redirect(workspace ? await workspaceHomePath(workspace.slug, user.id) : "/workspaces/new");
}

export async function logoutAction() {
  await clearSession();
  redirect("/login");
}
