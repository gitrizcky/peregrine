import { execSync } from "node:child_process";
import postgres from "postgres";
import { E2E_DATABASE_URL, E2E_EMAIL_ENCRYPTION_KEY } from "./env";

/** Recreates the dedicated E2E database from the real migrations and seed script before every run. */
export default async function globalSetup() {
  const url = new URL(E2E_DATABASE_URL);

  if (!/e2e|test/i.test(url.pathname)) {
    throw new Error(`Refusing to reset "${url.pathname.slice(1)}": E2E databases must have "e2e" or "test" in their name.`);
  }

  const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });

  try {
    await waitForDatabase(sql);
    await sql.unsafe('DROP SCHEMA IF EXISTS "peregrine" CASCADE; DROP SCHEMA IF EXISTS "drizzle" CASCADE;');
  } finally {
    await sql.end({ timeout: 5 });
  }

  const env = { ...process.env, DATABASE_URL: E2E_DATABASE_URL, EMAIL_ENCRYPTION_KEY: E2E_EMAIL_ENCRYPTION_KEY };
  execSync("npx drizzle-kit migrate", { env, stdio: "pipe" });
  execSync("npx tsx packages/database/scripts/seed.ts", { env, stdio: "pipe" });
  execSync("npx tsx tests/e2e/seed-fixtures.ts", { env, stdio: "pipe" });
}

async function waitForDatabase(sql: postgres.Sql) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      await sql`select 1`;
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  throw new Error(
    `E2E database is not reachable at ${E2E_DATABASE_URL}. Start it with "npm run e2e:db".`,
  );
}
