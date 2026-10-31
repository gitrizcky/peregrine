import "server-only";
import { createHash } from "node:crypto";
import { getDb } from "@peregrine/database";
import { loginLimits } from "@peregrine/database/schema";
import { lt, sql } from "drizzle-orm";

/**
 * Counts one email-sending attempt against a per-minute (1) and per-hour (5) limit.
 * Limits survive restarts and are shared by all web instances. Returns the message
 * for the first exceeded limit, or null when the attempt is allowed.
 */
export async function reserveEmailAttempt(scope: string, email: string, messages: { minute: string; hour: string }) {
  const key = createHash("sha256").update(email).digest("hex");
  return getDb().transaction(async (tx) => {
    // Housekeeping: rows whose window ended over a day ago can never block anyone again.
    await tx.delete(loginLimits).where(lt(loginLimits.resetsAt, sql`now() - interval '1 day'`));
    for (const [window, duration, maximum] of [["minute", 60_000, 1], ["hour", 3_600_000, 5]] as const) {
      const [limit] = await tx.insert(loginLimits).values({
        key: `${scope}:${window}:${key}`, attempts: 1, resetsAt: new Date(Date.now() + duration),
      }).onConflictDoUpdate({ target: loginLimits.key, set: {
        attempts: sql`case when ${loginLimits.resetsAt} <= now() then 1 else ${loginLimits.attempts} + 1 end`,
        resetsAt: sql`case when ${loginLimits.resetsAt} <= now() then now() + ${duration} * interval '1 millisecond' else ${loginLimits.resetsAt} end`,
      } }).returning();
      if (limit.attempts > maximum) return messages[window];
    }
    return null;
  });
}
