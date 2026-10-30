import { randomBytes, createHash } from "node:crypto";
import { getDb } from "@peregrine/database";
import { loginLimits, passwordResets, sessions, users } from "@peregrine/database/schema";
import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { normalizedEmailSchema } from "../registration-validation";
import { hashPassword, hashSessionToken } from "./auth";
import { emailConfig } from "./email";
import { sendPasswordResetEmail } from "./password-reset-email";

export class PasswordResetError extends Error {}
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const invalidLink = "This password reset link is invalid, has expired, or has already been used. Request a new one below.";

function activeToken(token: string) {
  return and(
    eq(passwordResets.tokenHash, hashSessionToken(token)),
    gt(passwordResets.expiresAt, new Date()),
    isNotNull(passwordResets.sentAt),
  );
}

/** Read-only: opening a link (including an email scanner) never consumes it. */
export async function canResetPassword(token: string) {
  if (!tokenPattern.test(token)) return false;
  const [row] = await getDb().select({ id: passwordResets.id }).from(passwordResets).where(activeToken(token)).limit(1);
  return !!row;
}

/** Limits survive restarts and are shared by all web instances. */
async function reserveAttempt(email: string) {
  const key = createHash("sha256").update(email).digest("hex");
  const error = await getDb().transaction(async (tx) => {
    for (const [window, duration, maximum, message] of [
      ["minute", 60_000, 1, "Wait one minute before requesting another password reset email."],
      ["hour", 3_600_000, 5, "Too many password reset attempts. Try again in an hour."],
    ] as const) {
      const [limit] = await tx.insert(loginLimits).values({
        key: `password-reset:${window}:${key}`, attempts: 1, resetsAt: new Date(Date.now() + duration),
      }).onConflictDoUpdate({ target: loginLimits.key, set: {
        attempts: sql`case when ${loginLimits.resetsAt} <= now() then 1 else ${loginLimits.attempts} + 1 end`,
        resetsAt: sql`case when ${loginLimits.resetsAt} <= now() then now() + ${duration} * interval '1 millisecond' else ${loginLimits.resetsAt} end`,
      } }).returning();
      if (limit.attempts > maximum) return message;
    }
    return null;
  });
  // Throw after committing, so rejected attempts cannot roll back their limit.
  if (error) throw new PasswordResetError(error);
}

async function deliverReset(user: { id: string; email: string; name: string }) {
  const token = randomBytes(32).toString("base64url");
  // Serialize delivery with confirmation, same as email verification: the bounded
  // email request rolls back on failure, preserving any previously delivered link.
  await getDb().transaction(async (tx) => {
    await tx.insert(passwordResets).values({
      userId: user.id, tokenHash: hashSessionToken(token), expiresAt: new Date(Date.now() + 3_600_000),
    });
    await sendPasswordResetEmail({ email: user.email, name: user.name, token });
    await tx.delete(passwordResets).where(and(
      eq(passwordResets.userId, user.id), sql`${passwordResets.tokenHash} <> ${hashSessionToken(token)}`,
    ));
    await tx.update(passwordResets).set({ sentAt: new Date() })
      .where(eq(passwordResets.tokenHash, hashSessionToken(token)));
  });
}

export async function requestPasswordReset(input: unknown) {
  const parsed = normalizedEmailSchema.safeParse(input);
  if (!parsed.success) throw new PasswordResetError("Enter a valid email address.");
  const email = parsed.data;
  await reserveAttempt(email);
  // Checked for every request, whether or not the address has an account, so the
  // response time and outcome never reveal which emails are registered.
  emailConfig("password-reset");
  const [user] = await getDb().select({ id: users.id, email: users.email, name: users.name })
    .from(users).where(eq(users.email, email)).limit(1);
  if (user) {
    try { await deliverReset(user); } catch {
      // Swallow delivery failures here too: surfacing them would tell the caller this email has an account.
    }
  }
}

export async function resetPassword(token: string, password: string) {
  if (!tokenPattern.test(token)) throw new PasswordResetError(invalidLink);
  if (password.length < 8 || password.length > 1024) throw new PasswordResetError("Use a password between 8 and 1024 characters.");
  const db = getDb();
  await db.transaction(async (tx) => {
    const [candidate] = await tx.select({ userId: passwordResets.userId }).from(passwordResets).where(activeToken(token)).limit(1);
    if (!candidate) throw new PasswordResetError(invalidLink);
    // All credential-changing flows lock the account first.
    const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, candidate.userId)).for("update");
    if (!user) throw new PasswordResetError(invalidLink);
    const [consumed] = await tx.delete(passwordResets)
      .where(and(activeToken(token), eq(passwordResets.userId, user.id))).returning();
    if (!consumed) throw new PasswordResetError(invalidLink);
    await tx.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, user.id));
    await tx.delete(passwordResets).where(eq(passwordResets.userId, user.id));
    // A password reset proves fresh control of the account; sign every browser session out.
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
  });
}
