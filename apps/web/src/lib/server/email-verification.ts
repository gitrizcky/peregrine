import { randomBytes } from "node:crypto";
import { getDb } from "@peregrine/database";
import { emailHash } from "@peregrine/database/email-crypto";
import { emailVerifications, users } from "@peregrine/database/schema";
import { and, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { normalizedEmailSchema } from "../registration-validation";
import { hashSessionToken, verifyPassword } from "./auth";
import { emailConfig } from "./email";
import { reserveEmailAttempt } from "./login-limits";
import { sendVerificationEmail } from "./verification-email";

export class EmailVerificationError extends Error {}
const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const credentialsSchema = z.object({ email: normalizedEmailSchema, password: z.string().min(1).max(1024) });
const invalidLink = "This verification link is invalid, has expired, or has already been used. Request a new email below.";

function activeToken(token: string) {
  return and(
    eq(emailVerifications.tokenHash, hashSessionToken(token)),
    gt(emailVerifications.expiresAt, new Date()),
    isNotNull(emailVerifications.sentAt),
  );
}

/** Read-only: opening a link (including an email scanner) never consumes it. */
export async function canVerifyEmail(token: string) {
  if (!tokenSchema.safeParse(token).success) return false;
  const [row] = await getDb().select({ id: emailVerifications.id })
    .from(emailVerifications).innerJoin(users, eq(users.id, emailVerifications.userId))
    .where(and(activeToken(token), isNull(users.emailVerifiedAt))).limit(1);
  return !!row;
}

export async function verifyEmail(token: string) {
  if (!tokenSchema.safeParse(token).success) throw new EmailVerificationError(invalidLink);
  const db = getDb();
  const [candidate] = await db.select({ userId: emailVerifications.userId })
    .from(emailVerifications).where(activeToken(token)).limit(1);
  if (!candidate) throw new EmailVerificationError(invalidLink);
  await db.transaction(async (tx) => {
    // All verification, resend, and invitation flows lock the account first.
    const [user] = await tx.select().from(users).where(eq(users.id, candidate.userId)).for("update");
    if (!user || user.emailVerifiedAt) throw new EmailVerificationError(invalidLink);
    const [consumed] = await tx.delete(emailVerifications)
      .where(and(activeToken(token), eq(emailVerifications.userId, user.id))).returning();
    if (!consumed) throw new EmailVerificationError(invalidLink);
    await tx.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, user.id));
    await tx.delete(emailVerifications).where(eq(emailVerifications.userId, user.id));
  });
}

async function reserveAttempt(email: string) {
  const error = await reserveEmailAttempt("email-verification", email, {
    minute: "Wait one minute before requesting another verification email.",
    hour: "Too many verification attempts. Try again in an hour.",
  });
  // Throw after committing, so rejected attempts cannot roll back their limit.
  if (error) throw new EmailVerificationError(error);
}

async function deliverVerification(userId: string) {
  emailConfig("verification");
  await getDb().transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
    if (!user || user.emailVerifiedAt) throw new EmailVerificationError("This account is already verified. Log in to continue.");
    const token = randomBytes(32).toString("base64url");
    // Serialize delivery with confirmation. The bounded email request rolls back
    // on failure, preserving the previously delivered token and pending account.
    await tx.insert(emailVerifications).values({
      userId, tokenHash: hashSessionToken(token), expiresAt: new Date(Date.now() + 24 * 3_600_000),
    });
    await sendVerificationEmail({ email: user.email, name: user.name, token });
    await tx.delete(emailVerifications).where(and(
      eq(emailVerifications.userId, userId), sql`${emailVerifications.tokenHash} <> ${hashSessionToken(token)}`,
    ));
    await tx.update(emailVerifications).set({ sentAt: new Date() })
      .where(eq(emailVerifications.tokenHash, hashSessionToken(token)));
  });
}

/** Internal entry point for a freshly registered account. */
export async function sendInitialVerification(user: { id: string; email: string }) {
  await reserveAttempt(user.email);
  await deliverVerification(user.id);
}

export async function resendVerification(input: unknown) {
  const parsed = credentialsSchema.safeParse(input);
  if (!parsed.success) throw new EmailVerificationError("Enter a valid email address and your password.");
  const { email, password } = parsed.data;
  await reserveAttempt(email);
  const [user] = await getDb().select().from(users).where(eq(users.emailHash, emailHash(email))).limit(1);
  const valid = await verifyPassword(password, user?.passwordHash ?? `00000000000000000000000000000000:${"0".repeat(128)}`);
  if (!user || !valid) throw new EmailVerificationError("That email and password don't match an account.");
  await deliverVerification(user.id);
}
