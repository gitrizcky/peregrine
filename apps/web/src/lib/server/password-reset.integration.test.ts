import { readFileSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./password-reset-email", () => ({ sendPasswordResetEmail: mocks.send }));

import { closeDb, getDb } from "@peregrine/database";
import { emailColumns } from "@peregrine/database/email-crypto";
import { passwordResets, sessions, users } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { hashPassword, hashSessionToken, verifyPassword } from "./auth";
import { canResetPassword, requestPasswordReset, resetPassword } from "./password-reset";

const testUrl = process.env.PASSWORD_RESET_TEST_DATABASE_URL;
const password = "original-password-123";
describe.skipIf(!testUrl)("password reset with PostgreSQL", () => {
  let admin: ReturnType<typeof postgres>;
  let sql: ReturnType<typeof postgres>;
  let databaseName: string;
  let passwordHash: string;

  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!/test|e2e/i.test(url.pathname)) throw new Error("Use a dedicated test database.");
    databaseName = `password_reset_test_${randomBytes(8).toString("hex")}`;
    admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
    url.pathname = `/${databaseName}`;
    sql = postgres(url.toString(), { max: 5, onnotice: () => {} });
    vi.stubEnv("DATABASE_URL", url.toString());
    const directory = new URL("../../../../../packages/database/migrations/", import.meta.url);
    const journal = JSON.parse(readFileSync(new URL("meta/_journal.json", directory), "utf8")) as {
      entries: { idx: number; tag: string }[];
    };
    for (const entry of journal.entries) {
      const source = readFileSync(new URL(`${entry.tag}.sql`, directory), "utf8");
      for (const statement of source.split("--> statement-breakpoint")) {
        if (statement.trim()) await sql.unsafe(statement);
      }
    }
    passwordHash = await hashPassword(password);
  }, 60_000);
  beforeEach(() => {
    mocks.send.mockReset(); mocks.send.mockResolvedValue(undefined);
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("EMAIL_FROM", "KanbanKita <invites@kanbankita.my.id>");
    vi.stubEnv("APP_URL", "https://kanbankita.my.id");
  });
  afterAll(async () => {
    await closeDb();
    if (sql) await sql.end();
    if (admin) {
      if (databaseName) await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
      await admin.end();
    }
    vi.unstubAllEnvs();
  });

  async function registered() {
    const [user] = await getDb().insert(users).values({
      ...emailColumns(`reset-${randomBytes(8).toString("hex")}@example.com`), name: "Guest", passwordHash, emailVerifiedAt: new Date(),
    }).returning();
    return user;
  }
  async function tokenFor(userId: string, state: "active" | "expired" | "unsent" = "active") {
    const token = randomBytes(32).toString("base64url");
    await getDb().insert(passwordResets).values({
      userId, tokenHash: hashSessionToken(token), expiresAt: new Date(Date.now() + (state === "expired" ? -1000 : 3_600_000)),
      sentAt: state === "unsent" ? null : new Date(),
    });
    return token;
  }
  async function clearMinute(email: string) {
    const key = `password-reset:minute:${createHash("sha256").update(email).digest("hex")}`;
    await sql`update peregrine.login_limits set resets_at=now() - interval '1 second' where key=${key}`;
  }

  it("never reveals whether an email has an account", async () => {
    await requestPasswordReset(`unknown-${randomBytes(8).toString("hex")}@example.com`);
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("delivers a link for a known account and stores only a token hash", async () => {
    const user = await registered();
    await requestPasswordReset(user.email);
    const sent = mocks.send.mock.calls[0][0];
    expect(sent.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const [row] = await getDb().select().from(passwordResets).where(eq(passwordResets.userId, user.id));
    expect(row.tokenHash).toBe(hashSessionToken(sent.token));
    expect(row.tokenHash).not.toBe(sent.token);
    expect(row.sentAt).toBeInstanceOf(Date);
    expect(row.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(3_600_000);
    expect(await canResetPassword(sent.token)).toBe(true);
  });
  it("preserves the previously delivered link after a failed delivery attempt", async () => {
    const user = await registered();
    const old = await tokenFor(user.id);
    mocks.send.mockRejectedValueOnce(new Error("Provider failed"));
    await requestPasswordReset(user.email);
    expect(await canResetPassword(old)).toBe(true);
    await clearMinute(user.email);
    await requestPasswordReset(user.email);
    expect(await canResetPassword(old)).toBe(false);
    expect(await canResetPassword(mocks.send.mock.calls[1][0].token)).toBe(true);
  });
  it("rejects malformed, unknown, expired, and unsent tokens", async () => {
    const user = await registered();
    for (const token of ["invalid", randomBytes(32).toString("base64url"), await tokenFor(user.id, "expired"), await tokenFor(user.id, "unsent")]) {
      expect(await canResetPassword(token)).toBe(false);
      await expect(resetPassword(token, "new-password-123")).rejects.toThrow("invalid");
    }
  });
  it("rejects passwords outside the allowed length", async () => {
    const user = await registered();
    const token = await tokenFor(user.id);
    await expect(resetPassword(token, "short")).rejects.toThrow("between 8 and 1024");
    expect(await canResetPassword(token)).toBe(true);
  });
  it("changes the password, consumes the token, and signs every browser session out", async () => {
    const user = await registered();
    const token = await tokenFor(user.id);
    await sql`insert into peregrine.sessions (user_id, token_hash, expires_at) values (${user.id}, ${hashSessionToken(randomBytes(32).toString("base64url"))}, now() + interval '1 day')`;
    await resetPassword(token, "brand-new-password-456");
    const [saved] = await getDb().select().from(users).where(eq(users.id, user.id));
    expect(await verifyPassword("brand-new-password-456", saved.passwordHash)).toBe(true);
    expect(await verifyPassword(password, saved.passwordHash)).toBe(false);
    expect(await canResetPassword(token)).toBe(false);
    await expect(resetPassword(token, "another-password-789")).rejects.toThrow("invalid");
    expect(await getDb().select().from(sessions).where(eq(sessions.userId, user.id))).toHaveLength(0);
  });
  it("confirms only one redemption under concurrent resets", async () => {
    const user = await registered();
    const token = await tokenFor(user.id);
    const results = await Promise.allSettled([
      resetPassword(token, "concurrent-password-1"), resetPassword(token, "concurrent-password-2"),
    ]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter(r => r.status === "rejected")).toHaveLength(1);
  });
  it("enforces the minute and hourly limits across repeated requests", async () => {
    const user = await registered();
    await requestPasswordReset(user.email);
    await expect(requestPasswordReset(user.email)).rejects.toThrow("one minute");
    for (let i = 1; i < 5; i++) {
      await clearMinute(user.email);
      await requestPasswordReset(user.email);
    }
    await clearMinute(user.email);
    await expect(requestPasswordReset(user.email)).rejects.toThrow("in an hour");
    expect(mocks.send).toHaveBeenCalledTimes(5);
  });
});
