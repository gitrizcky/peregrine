// Stored emails are encrypted; the server, the seed scripts and the fixtures below must all use this same key.
export const E2E_EMAIL_ENCRYPTION_KEY = Buffer.alloc(32, "kanbankita-e2e-email-key").toString("base64");
process.env.EMAIL_ENCRYPTION_KEY = E2E_EMAIL_ENCRYPTION_KEY;
export const E2E_PORT = Number(process.env.E2E_PORT ?? 3200);
/** Same build, but with an unreachable database (started by serve.mjs). */
export const E2E_BROKEN_URL = `http://localhost:${E2E_PORT + 1}`;
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgres://peregrine:peregrine@localhost:5433/peregrine_e2e";
export const MAYA_STORAGE_STATE = "tests/e2e/.auth/maya.json";
export const MAYA = { email: "maya@example.com", password: "password123" };
export const LONG_TITLE =
  "Investigate intermittent timeouts when exporting very large workspace reports with many nested sub-tasks and attachments";
