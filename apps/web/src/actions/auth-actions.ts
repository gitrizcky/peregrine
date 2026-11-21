"use server";

import { getDb } from "@peregrine/database";
import { emailHash } from "@peregrine/database/email-crypto";
import { users } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { signIn } from "@/auth";
import { clearSession, createSession, verifyPassword } from "@/lib/server/auth";
import { loginAttemptBlocked } from "@/lib/server/login-limits";
import { registerUser, RegistrationError } from "@/lib/server/registration";
import { landingPath, lastWorkspaceCookie } from "@/lib/server/workspaces";
import { safeCheckoutPath } from "@/lib/server/orders";

export async function signupAction(formData: FormData) {
  let created;
  try {
    created = await registerUser({ name: formData.get("name"), email: formData.get("email"), password: formData.get("password"), template: formData.get("template") || undefined });
  } catch (error) {
    if (error instanceof RegistrationError) redirect(`/register?error=${error.code}`);
    throw error;
  }
  // This marker is consumed only inside the authenticated, verified workspace.
  if ((await cookies()).get("kanbankita_analytics")?.value === "granted") (await cookies()).set("kanbankita_signup", created.user.id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 7 * 86400 });
  if (created.verified) redirect("/login");
  redirect(created.emailSent ? "/verify-email?sent=1" : "/verify-email?delivery=failed");
}

export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeCheckoutPath(formData.get("next"));
  const clientIp = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || null;

  // Count the attempt before checking the password, so guesses cannot be tried without limit.
  if (await loginAttemptBlocked(email, clientIp)) {
    redirect(next ? `/login?error=rate&next=${encodeURIComponent(next)}` : "/login?error=rate");
  }

  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.emailHash, emailHash(email))).limit(1);

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    redirect(next ? `/login?error=invalid&next=${encodeURIComponent(next)}` : "/login?error=invalid");
  }

  if (!user.emailVerifiedAt) redirect("/verify-email");

  // Each browser keeps its own session so signing in on another device stays independent.
  await createSession(user.id);

  if (next) redirect(next);
  // Reopen the workspace this browser used last; people without one can create their own.
  redirect(await landingPath(user.id, (await cookies()).get(lastWorkspaceCookie)?.value));
}

export async function googleSignInAction(formData: FormData) {
  const next = safeCheckoutPath(formData.get("next"));
  await signIn("google", { redirectTo: next ? `/api/auth/complete?next=${encodeURIComponent(next)}` : "/api/auth/complete" });
}

export async function logoutAction() {
  await clearSession();
  redirect("/login");
}
