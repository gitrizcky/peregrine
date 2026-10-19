import { drizzle } from "drizzle-orm/postgres-js";
import { config } from "dotenv";
import postgres from "postgres";
import * as schema from "./schema";

type SqlClient = ReturnType<typeof postgres>;
type DbClient = ReturnType<typeof drizzle<typeof schema>>;

let sqlClient: SqlClient | null = null;
let dbClient: DbClient | null = null;

export function getSql() {
  if (!sqlClient) {
    if (!process.env.DATABASE_URL) {
      config({ path: ".env.local" });
      config({ path: "../../.env.local" });
    }

    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
      throw new Error("DATABASE_URL is required for database access.");
    }

    sqlClient = postgres(databaseUrl, {
      max: process.env.NODE_ENV === "production" ? 20 : 10,
      prepare: false,
    });
  }

  return sqlClient;
}

export function getDb() {
  if (!dbClient) {
    dbClient = drizzle(getSql(), { schema });
  }

  return dbClient;
}

export async function closeDb() {
  if (sqlClient) {
    await sqlClient.end({ timeout: 5 });
    sqlClient = null;
    dbClient = null;
  }
}
