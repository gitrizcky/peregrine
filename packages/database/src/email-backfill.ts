import { sql } from "drizzle-orm";
import type { getDb } from "./client";
import { decryptEmail, emailHash, encryptEmail, isEncryptedEmail } from "./email-crypto";

const tables = ["users", "team_invitations"] as const;
type Table = (typeof tables)[number];
type Database = ReturnType<typeof getDb>;

/** Converts one table's unconverted rows inside a single transaction, so a failure changes nothing in it. */
async function convert(db: Database, table: Table) {
  return db.transaction(async (tx) => {
    const rows = await tx.execute<{ id: string; email: string }>(
      sql`select id, email from peregrine.${sql.identifier(table)} where email_hash is null order by id for update`,
    );
    for (const row of rows) {
      const plain = decryptEmail(row.email);
      // Keep the address exactly as stored (only the blind index is normalized), and never encrypt twice.
      const stored = isEncryptedEmail(row.email) ? row.email : encryptEmail(plain);
      await tx.execute(
        sql`update peregrine.${sql.identifier(table)} set email = ${stored}, email_hash = ${emailHash(plain)} where id = ${row.id}`,
      );
    }
    return rows.length;
  });
}

/**
 * Converts existing plaintext email addresses to encrypted storage with a blind index. Safe to repeat: rows that
 * already have a hash are skipped. Throws, leaving that table unchanged, if two addresses collide once normalized.
 */
export async function encryptStoredEmails(db: Database) {
  const converted: Record<Table, number> = { users: 0, team_invitations: 0 };
  for (const table of tables) converted[table] = await convert(db, table);
  const remaining: Record<Table, number> = { users: 0, team_invitations: 0 };
  for (const table of tables) {
    const [row] = await db.execute<{ remaining: number }>(
      sql`select count(*)::int as remaining from peregrine.${sql.identifier(table)} where email_hash is null or email not like 'enc:v1:%'`,
    );
    remaining[table] = row.remaining;
  }
  return { converted, remaining };
}
