// Creates a disposable database, applies every migration, runs all web database
// tests, and removes only the database created by this invocation.
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const base = new URL(
  process.env.CLASSIFICATION_TEST_DATABASE_URL ??
    "postgres://peregrine:peregrine@localhost:5433/peregrine_e2e",
);
if (!/test|e2e/i.test(base.pathname))
  throw new Error(
    "Classification verification requires a disposable test/E2E database connection.",
  );
const databaseName = `kanbankita_classification_test_${randomUUID().replaceAll("-", "")}`;
const admin = postgres(base.toString(), { max: 1, onnotice: () => {} });
let created = false;
try {
  await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
  created = true;
  base.pathname = `/${databaseName}`;
  const sql = postgres(base.toString(), { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(sql), {
      migrationsFolder: "packages/database/migrations",
    });
  } finally {
    await sql.end();
  }
  const env = { ...process.env };
  for (const name of [
    "CLASSIFICATION",
    "ESTIMATION",
    "SCHEDULE",
    "WORKFLOW",
    "WORKSPACES",
    "MEMBERS",
    "EMAIL_VERIFICATION",
    "PASSWORD_RESET",
  ])
    env[`${name}_TEST_DATABASE_URL`] = base.toString();
  const code = await new Promise((resolve, reject) => {
    const child = spawn("npm", ["test", "--workspace=@peregrine/web"], {
      env,
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code) => resolve(code ?? 1));
  });
  process.exitCode = code;
} finally {
  if (created)
    await admin.unsafe(`DROP DATABASE "${databaseName}" WITH (FORCE)`);
  await admin.end();
}
