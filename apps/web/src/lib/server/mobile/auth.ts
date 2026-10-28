import "server-only";
import { getDb } from "@peregrine/database";
import { mobileSessions, users, loginLimits } from "@peregrine/database/schema";
import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { randomBytes, createHash } from "node:crypto";
import { hashSessionToken, verifyPassword } from "../auth";
import { loginSchema } from "@peregrine/types/mobile";
import { ServiceError } from "./errors";
export async function mobileActor(request: Request) {
  const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(
    request.headers.get("authorization") ?? "",
  );
  if (!match) throw new ServiceError(401, "UNAUTHENTICATED", "Please sign in.");
  const [session] = await getDb()
    .select({ session: mobileSessions })
    .from(mobileSessions)
    .innerJoin(users, eq(users.id, mobileSessions.userId))
    .where(
      and(
        eq(mobileSessions.tokenHash, hashSessionToken(match[1])),
        gt(mobileSessions.expiresAt, new Date()),
        isNotNull(users.emailVerifiedAt),
      ),
    );
  if (!session)
    throw new ServiceError(
      401,
      "UNAUTHENTICATED",
      "Your session has expired. Please sign in.",
    );
  return session.session;
}
async function rateLimit(key: string, maximum: number) {
  const [limit] = await getDb()
    .insert(loginLimits)
    .values({ key, attempts: 1, resetsAt: new Date(Date.now() + 15 * 60_000) })
    .onConflictDoUpdate({
      target: loginLimits.key,
      set: {
        attempts: sql`case when ${loginLimits.resetsAt} <= now() then 1 else ${loginLimits.attempts} + 1 end`,
        resetsAt: sql`case when ${loginLimits.resetsAt} <= now() then now() + interval '15 minutes' else ${loginLimits.resetsAt} end`,
      },
    })
    .returning();
  if (limit.attempts > maximum)
    throw new ServiceError(
      429,
      "RATE_LIMITED",
      "Too many login attempts. Try again in 15 minutes.",
    );
}
export async function loginMobile(input: unknown) {
  const { email, password } = loginSchema.parse(input);
  await rateLimit("global", 1000);
  await rateLimit(createHash("sha256").update(email).digest("hex"), 10);
  const [user] = await getDb()
    .select()
    .from(users)
    .where(eq(users.email, email));
  // Always do scrypt work, including for nonexistent/passwordless accounts.
  const valid = await verifyPassword(
    password,
    user?.passwordHash ?? `00000000000000000000000000000000:${"0".repeat(128)}`,
  );
  if (!user?.passwordHash || !valid)
    throw new ServiceError(
      401,
      "INVALID_CREDENTIALS",
      "Invalid email or password.",
    );
  if (!user.emailVerifiedAt)
    throw new ServiceError(403, "EMAIL_NOT_VERIFIED", "Verify your email on the website before signing in.");
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 30 * 86400_000);
  await getDb()
    .insert(mobileSessions)
    .values({ userId: user.id, tokenHash: hashSessionToken(token), expiresAt });
  return {
    token,
    expiresAt: expiresAt.toISOString(),
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      timezone: user.timezone,
      avatarUrl: user.avatarUrl ?? undefined,
    },
  };
}
