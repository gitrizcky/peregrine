import { readFileSync } from "node:fs";
import { randomBytes, createHash } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ send: vi.fn(), cookie: "", set: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./verification-email", () => ({ sendVerificationEmail: mocks.send }));
vi.mock("next/headers", () => ({ cookies: async () => ({
  get: () => mocks.cookie ? { value: mocks.cookie } : undefined, set: mocks.set,
}) }));

import { closeDb, getDb } from "@peregrine/database";
import { emailVerifications, users } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { hashPassword, hashSessionToken, verifyPassword, createSession, getCurrentUser } from "./auth";
import { canVerifyEmail, resendVerification, sendInitialVerification, verifyEmail } from "./email-verification";
import { registerUser } from "./registration";
import { acceptInvitation } from "./invitations";
import { loginMobile, mobileActor } from "./mobile/auth";

const testUrl = process.env.EMAIL_VERIFICATION_TEST_DATABASE_URL;
const password = "verification-password-123";
describe.skipIf(!testUrl)("email verification with PostgreSQL", () => {
  let admin: ReturnType<typeof postgres>;
  let sql: ReturnType<typeof postgres>;
  let databaseName: string;
  let passwordHash: string;
  let legacyId: string;
  const legacyToken = randomBytes(32).toString("base64url");
  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!/test|e2e/i.test(url.pathname)) throw new Error("Use a dedicated test database.");
    databaseName = `email_verification_test_${randomBytes(8).toString("hex")}`;
    admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
    url.pathname = `/${databaseName}`;
    sql = postgres(url.toString(), { max: 5, onnotice: () => {} });
    vi.stubEnv("DATABASE_URL", url.toString());
    const directory = new URL("../../../../../packages/database/migrations/", import.meta.url);
    const journal = JSON.parse(readFileSync(new URL("meta/_journal.json", directory), "utf8")) as {
      entries: { idx: number; tag: string }[];
    };
    async function migrate(tag: string) {
      const source = readFileSync(new URL(`${tag}.sql`, directory), "utf8");
      for (const statement of source.split("--> statement-breakpoint")) {
        if (statement.trim()) await sql.unsafe(statement);
      }
    }
    for (const entry of journal.entries.filter(e => e.idx < 13)) await migrate(entry.tag);
    passwordHash = await hashPassword(password);
    const [legacy] = await sql`insert into peregrine.users (email, name, password_hash) values ('legacy@test.invalid', 'Legacy', ${passwordHash}) returning id`;
    legacyId = legacy.id;
    await sql`insert into peregrine.sessions (user_id, token_hash, expires_at) values (${legacyId}, ${hashSessionToken(legacyToken)}, now() + interval '1 day')`;
    await sql`insert into peregrine.mobile_sessions (user_id, token_hash, expires_at) values (${legacyId}, ${hashSessionToken(legacyToken)}, now() + interval '1 day')`;
    for (const entry of journal.entries.filter(e => e.idx >= 13)) await migrate(entry.tag);
  }, 60_000);
  beforeEach(() => {
    mocks.send.mockReset(); mocks.send.mockResolvedValue(undefined);
    mocks.cookie = ""; mocks.set.mockReset();
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("EMAIL_FROM", "Moovit <invites@send.rizcky.com>");
    vi.stubEnv("APP_URL", "https://moovit.work");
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
  async function pending() {
    const [user] = await getDb().insert(users).values({
      email: `pending-${randomBytes(8).toString("hex")}@example.com`, name: "Guest", passwordHash,
    }).returning();
    return user;
  }
  async function tokenFor(userId: string, state: "active" | "expired" | "unsent" = "active") {
    const token = randomBytes(32).toString("base64url");
    await getDb().insert(emailVerifications).values({
      userId, tokenHash: hashSessionToken(token), expiresAt: new Date(Date.now() + (state === "expired" ? -1000 : 86400_000)),
      sentAt: state === "unsent" ? null : new Date(),
    });
    return token;
  }
  async function clearMinute(email: string) {
    const key = `email-verification:minute:${createHash("sha256").update(email).digest("hex")}`;
    await sql`update peregrine.login_limits set resets_at=now() - interval '1 second' where key=${key}`;
  }
  async function registered() {
    return registerUser({ name: "New Guest", email: `register-${randomBytes(8).toString("hex")}@example.com`, password });
  }

  it("backfills existing accounts and preserves browser and mobile sessions", async () => {
    const [user] = await sql`select email_verified_at from peregrine.users where id=${legacyId}`;
    expect(user.email_verified_at).toBeInstanceOf(Date);
    mocks.cookie = legacyToken;
    expect((await getCurrentUser())?.id).toBe(legacyId);
    expect((await mobileActor(new Request("https://moovit.work", { headers: { authorization: `Bearer ${legacyToken}` } }))).userId).toBe(legacyId);
    expect((await loginMobile({ email: "legacy@test.invalid", password })).user.id).toBe(legacyId);
  });
  it("validates registration before accessing email or creating records", async () => {
    const email = `invalid-${randomBytes(8).toString("hex")}`;
    await expect(registerUser({ name: "Guest", email, password })).rejects.toMatchObject({ code: "invalid" });
    expect(await sql`select id from peregrine.users where email=${email}`).toHaveLength(0);
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("normalizes input, creates a pending workspace, and stores only a delivered token hash", async () => {
    const email = `normalized-${randomBytes(8).toString("hex")}@example.com`;
    const created = await registerUser({ name: " Guest ", email: ` ${email.toUpperCase()} `, password });
    expect(created.emailSent).toBe(true);
    expect(created.user).toMatchObject({ email, name: "Guest", emailVerifiedAt: null });
    const sent = mocks.send.mock.calls[0][0];
    expect(sent.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const [row] = await getDb().select().from(emailVerifications).where(eq(emailVerifications.userId, created.user.id));
    expect(row.tokenHash).toBe(hashSessionToken(sent.token));
    expect(row.tokenHash).not.toBe(sent.token);
    expect(row.sentAt).toBeInstanceOf(Date);
    expect(row.expiresAt.getTime() - Date.now()).toBeGreaterThan(23 * 3_600_000);
    expect(await sql`select id from peregrine.sessions where user_id=${created.user.id}`).toHaveLength(0);
    expect(await sql`select user_id from peregrine.team_members where user_id=${created.user.id}`).toHaveLength(1);
  });
  it("rejects duplicate and concurrent registration without replacing credentials or creating extra workspaces", async () => {
    const email = `race-${randomBytes(8).toString("hex")}@example.com`;
    const results = await Promise.allSettled([
      registerUser({ name: "First", email, password }), registerUser({ name: "Second", email, password: "different-password" }),
    ]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find(r => r.status === "rejected")).toMatchObject({ reason: { code: "exists" } });
    const winner = results.find(r => r.status === "fulfilled")!;
    if (winner.status !== "fulfilled") throw new Error("Expected a winner");
    const [user] = await getDb().select().from(users).where(eq(users.email, email));
    expect(user.name).toBe(winner.value.user.name);
    expect(user.passwordHash).toBe(winner.value.user.passwordHash);
    await expect(registerUser({ name: "Overwrite", email, password })).rejects.toMatchObject({ code: "exists" });
    expect(await sql`select id from peregrine.workspaces where created_by=${user.id}`).toHaveLength(1);
    expect(mocks.send).toHaveBeenCalledTimes(1);
  });
  it("refuses unconfigured registration before creating an account", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const email = `unconfigured-${randomBytes(8).toString("hex")}@example.com`;
    await expect(registerUser({ name: "Guest", email, password })).rejects.toMatchObject({ code: "email" });
    expect(await sql`select id from peregrine.users where email=${email}`).toHaveLength(0);
  });
  it("keeps a pending registration recoverable after initial delivery failure", async () => {
    mocks.send.mockRejectedValueOnce(new Error("Delivery failed"));
    const created = await registered();
    expect(created.emailSent).toBe(false);
    expect(await sql`select id from peregrine.email_verifications where user_id=${created.user.id}`).toHaveLength(0);
    await clearMinute(created.user.email);
    await resendVerification({ email: created.user.email, password });
    expect(await canVerifyEmail(mocks.send.mock.calls[1][0].token)).toBe(true);
  });
  it("does not consume on read, then confirms once under concurrent redemption", async () => {
    const user = await pending(); const token = await tokenFor(user.id);
    expect(await canVerifyEmail(token)).toBe(true);
    expect(await canVerifyEmail(token)).toBe(true);
    const results = await Promise.allSettled([verifyEmail(token), verifyEmail(token)]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter(r => r.status === "rejected")).toHaveLength(1);
    expect(await canVerifyEmail(token)).toBe(false);
    await expect(verifyEmail(token)).rejects.toThrow("already been used");
    const [saved] = await getDb().select().from(users).where(eq(users.id, user.id));
    expect(saved.emailVerifiedAt).toBeInstanceOf(Date);
    expect(await verifyPassword(password, saved.passwordHash)).toBe(true);
    expect(mocks.set).not.toHaveBeenCalled();
  });
  it("rejects malformed, unknown, expired, and unsent tokens", async () => {
    const user = await pending();
    for (const token of ["invalid", randomBytes(32).toString("base64url"), await tokenFor(user.id, "expired"), await tokenFor(user.id, "unsent")]) {
      expect(await canVerifyEmail(token)).toBe(false);
      await expect(verifyEmail(token)).rejects.toThrow("verification link is invalid");
    }
  });
  it("denies pending browser/mobile access including previously issued sessions", async () => {
    const user = await pending(); const token = randomBytes(32).toString("base64url");
    await expect(createSession(user.id)).rejects.toThrow("Verify your email");
    expect(mocks.set).not.toHaveBeenCalled();
    await expect(loginMobile({ email: user.email, password })).rejects.toMatchObject({ status: 403, code: "EMAIL_NOT_VERIFIED" });
    await sql`insert into peregrine.sessions (user_id,token_hash,expires_at) values (${user.id},${hashSessionToken(token)},now()+interval '1 day')`;
    await sql`insert into peregrine.mobile_sessions (user_id,token_hash,expires_at) values (${user.id},${hashSessionToken(token)},now()+interval '1 day')`;
    mocks.cookie = token;
    expect(await getCurrentUser()).toBeNull();
    await expect(mobileActor(new Request("https://moovit.work", { headers: { authorization: `Bearer ${token}` } }))).rejects.toMatchObject({ status: 401 });
    await verifyEmail(await tokenFor(user.id));
    await createSession(user.id);
    expect(mocks.set).toHaveBeenCalled();
    expect((await loginMobile({ email: user.email, password })).user.id).toBe(user.id);
  });
  it("requires credentials and preserves the working link after failed delivery", async () => {
    const user = await pending(); const old = await tokenFor(user.id);
    await expect(resendVerification({ email: user.email, password: "wrong-password" })).rejects.toThrow("don't match");
    expect(mocks.send).not.toHaveBeenCalled();
    await clearMinute(user.email);
    mocks.send.mockRejectedValueOnce(new Error("Provider failed"));
    await expect(resendVerification({ email: user.email, password })).rejects.toThrow("Provider failed");
    expect(await canVerifyEmail(old)).toBe(true);
    await clearMinute(user.email);
    await resendVerification({ email: user.email, password });
    expect(await canVerifyEmail(old)).toBe(false);
    expect(await canVerifyEmail(mocks.send.mock.calls[1][0].token)).toBe(true);
  });
  it("enforces the minute and hourly limits across repeated requests", async () => {
    const user = await pending();
    await sendInitialVerification(user);
    await expect(resendVerification({ email: user.email, password })).rejects.toThrow("one minute");
    for (let i = 1; i < 5; i++) {
      await clearMinute(user.email);
      await resendVerification({ email: user.email, password });
    }
    await clearMinute(user.email);
    await expect(resendVerification({ email: user.email, password })).rejects.toThrow("in an hour");
    expect(mocks.send).toHaveBeenCalledTimes(5);
  });
  it("serializes concurrent resends and sends only one email", async () => {
    const user = await pending();
    const results = await Promise.allSettled([
      resendVerification({ email: user.email, password }), resendVerification({ email: user.email, password }),
    ]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(mocks.send).toHaveBeenCalledTimes(1);
  });
  it("accepting an invitation verifies a pending user and removes outstanding verification links", async () => {
    const created = await registered(); const token = mocks.send.mock.calls[0][0].token;
    const invitationToken = randomBytes(32).toString("base64url");
    await sql`insert into peregrine.team_invitations (team_id, invited_by, email, name, token_hash, expires_at, sent_at)
      values (${created.team.id},${legacyId},${created.user.email},'Guest',${hashSessionToken(invitationToken)},now()+interval '1 day',now())`;
    await acceptInvitation(invitationToken, password);
    const [saved] = await getDb().select().from(users).where(eq(users.id, created.user.id));
    expect(saved.emailVerifiedAt).toBeInstanceOf(Date);
    expect(saved.passwordHash).toBe(created.user.passwordHash);
    expect(await canVerifyEmail(token)).toBe(false);
    const [membership] = await sql`select role from peregrine.team_members where team_id=${created.team.id} and user_id=${saved.id}`;
    expect(membership.role).toBe("Admin");
  });
});
