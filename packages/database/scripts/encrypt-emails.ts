/**
 * One-time (and safe to repeat) conversion of existing email addresses to encrypted storage with a blind index.
 * Run after the 0024 migration and before the new code serves traffic:  npm run db:encrypt-emails
 *
 * It needs the same EMAIL_ENCRYPTION_KEY the application will use. Rows already converted are left alone, so a
 * run that was interrupted can simply be started again.
 */
import { config } from "dotenv";
import { closeDb, getDb } from "../src/client";
import { encryptStoredEmails } from "../src/email-backfill";

config({ path: ".env.local" });
config();

async function main() {
  try {
    const { converted, remaining } = await encryptStoredEmails(getDb());
    for (const table of Object.keys(converted) as (keyof typeof converted)[]) {
      console.log(`${table}: converted ${converted[table]} row(s), ${remaining[table]} still unconverted`);
    }
    if (Object.values(remaining).some(Boolean)) process.exitCode = 1;
  } catch (error) {
    // The most likely failure is two accounts whose addresses differ only by case or spacing.
    console.error(`Nothing was changed in the table that failed. ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  }
}

main().finally(closeDb);
