import "server-only";
import { createHash } from "node:crypto";
import { getDb } from "@peregrine/database";
import { loginLimits } from "@peregrine/database/schema";
import { lt, sql } from "drizzle-orm";

/** A fixed window: its name, length in milliseconds, and the most attempts allowed inside it. */
type Window = readonly [name: string, durationMs: number, maximum: number];

/**
 * Counts one attempt for `subject` in each window of `scope`. Limits survive restarts and are shared by
 * all web instances. Returns the name of the first exceeded window, or null when the attempt is allowed.
 */
export async function reserveAttempt(scope: string, subject: string, windows: readonly Window[]) {
  const key = createHash("sha256").update(subject).digest("hex");
  return getDb().transaction(async (tx) => {
    // Housekeeping: rows whose window ended over a day ago can never block anyone again.
    await tx.delete(loginLimits).where(lt(loginLimits.resetsAt, sql`now() - interval '1 day'`));
    for (const [window, duration, maximum] of windows) {
      const [limit] = await tx.insert(loginLimits).values({
        key: `${scope}:${window}:${key}`, attempts: 1, resetsAt: new Date(Date.now() + duration),
      }).onConflictDoUpdate({ target: loginLimits.key, set: {
        attempts: sql`case when ${loginLimits.resetsAt} <= now() then 1 else ${loginLimits.attempts} + 1 end`,
        resetsAt: sql`case when ${loginLimits.resetsAt} <= now() then now() + ${duration} * interval '1 millisecond' else ${loginLimits.resetsAt} end`,
      } }).returning();
      if (limit.attempts > maximum) return window;
    }
    return null;
  });
}

/**
 * Counts one email-sending attempt against a per-minute (1) and per-hour (5) limit.
 * Returns the message for the first exceeded limit, or null when the attempt is allowed.
 */
export async function reserveEmailAttempt(scope: string, email: string, messages: { minute: string; hour: string }) {
  const exceeded = await reserveAttempt(scope, email, [["minute", 60_000, 1], ["hour", 3_600_000, 5]]);
  return exceeded ? messages[exceeded as "minute" | "hour"] : null;
}

/**
 * Counts one password-login attempt and reports whether it must be refused. Three buckets, checked in order:
 * - this account from this client: stops guessing from one machine without letting it lock the owner out elsewhere;
 * - this client across accounts: slows password spraying (skipped when the client address is unknown);
 * - this account from anywhere: bounds distributed guessing, and cannot be dodged by changing the client address.
 */
export async function loginAttemptBlocked(email: string, clientIp: string | null) {
  if (clientIp) {
    if (await reserveAttempt("login-pair", `${email}|${clientIp}`, [["minute", 60_000, 10], ["hour", 3_600_000, 30]])) return true;
    if (await reserveAttempt("login-ip", clientIp, [["minute", 60_000, 30], ["hour", 3_600_000, 300]])) return true;
  }
  return (await reserveAttempt("login-email", email, [["minute", 60_000, 20], ["hour", 3_600_000, 100]])) !== null;
}
