import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { closeDb, getDb } from "@peregrine/database";
import { emailColumns, emailHash } from "@peregrine/database/email-crypto";
import { emailVerifications, oauthAccounts, teamInvitations, users, workspaceMembers } from "@peregrine/database/schema";
import { and, eq } from "drizzle-orm";
import { hashPassword, hashSessionToken } from "./auth";
import { acceptInvitation, InvitationError } from "./invitations";
import { findOrCreateGoogleUser } from "./oauth";
import { createStarterWorkspace } from "./workspaces";

const testUrl = process.env.OAUTH_TEST_DATABASE_URL;
describe.skipIf(!testUrl)("Google sign-in with PostgreSQL", () => {
  let admin: ReturnType<typeof postgres>;
  let sql: ReturnType<typeof postgres>;
  let databaseName: string;

  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!/test|e2e/i.test(url.pathname)) throw new Error("Use a dedicated test database.");
    databaseName = `oauth_test_${randomBytes(8).toString("hex")}`;
    admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
    url.pathname = `/${databaseName}`;
    sql = postgres(url.toString(), { max: 5, onnotice: () => {} });
    vi.stubEnv("DATABASE_URL", url.toString());
    const directory = new URL("../../../../../packages/database/migrations/", import.meta.url);
    const journal = JSON.parse(readFileSync(new URL("meta/_journal.json", directory), "utf8")) as { entries: { tag: string }[] };
    for (const entry of journal.entries) {
      for (const statement of readFileSync(new URL(`${entry.tag}.sql`, directory), "utf8").split("--> statement-breakpoint")) {
        if (statement.trim()) await sql.unsafe(statement);
      }
    }
  }, 60_000);
  afterAll(async () => {
    await closeDb();
    if (sql) await sql.end();
    if (admin) {
      if (databaseName) await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
      await admin.end();
    }
    vi.unstubAllEnvs();
  });

  const address = () => `${randomBytes(6).toString("hex")}@example.com`;
  const sub = () => randomBytes(10).toString("hex");
  const byEmail = async (email: string) => (await getDb().select().from(users).where(eq(users.emailHash, emailHash(email))))[0];

  it("creates a verified user with a starter workspace and no password", async () => {
    const email = address();
    const { userId } = await findOrCreateGoogleUser({ sub: sub(), email: email.toUpperCase(), name: "Maya Chen" });
    const user = await byEmail(email);
    expect(user).toMatchObject({ id: userId, name: "Maya Chen", email, passwordHash: null });
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(await getDb().select().from(workspaceMembers).where(and(eq(workspaceMembers.userId, userId), eq(workspaceMembers.role, "Admin")))).toHaveLength(1);
  });

  it("signs the same Google account into the same user, even after its email changes", async () => {
    const id = sub();
    const first = await findOrCreateGoogleUser({ sub: id, email: address(), name: "A" });
    const again = await findOrCreateGoogleUser({ sub: id, email: address(), name: "A" });
    expect(again.userId).toBe(first.userId);
    expect(await getDb().select().from(oauthAccounts).where(eq(oauthAccounts.providerAccountId, id))).toHaveLength(1);
  });

  it("links to an existing verified password account without a duplicate or touching its password", async () => {
    const email = address();
    const passwordHash = await hashPassword("correct horse");
    const [existing] = await getDb().insert(users).values({ ...emailColumns(email), name: "Existing", passwordHash, emailVerifiedAt: new Date() }).returning();
    const { userId } = await findOrCreateGoogleUser({ sub: sub(), email, name: "Other Name" });
    expect(userId).toBe(existing.id);
    expect((await byEmail(email)).passwordHash).toBe(passwordHash);
    expect(await getDb().select().from(users).where(eq(users.emailHash, emailHash(email)))).toHaveLength(1);
  });

  it("drops the password of an unverified account when Google proves the address", async () => {
    const email = address();
    const [pending] = await getDb().insert(users).values({ ...emailColumns(email), name: "Squatter", passwordHash: await hashPassword("attacker-chosen") }).returning();
    await getDb().insert(emailVerifications).values({ userId: pending.id, tokenHash: randomBytes(8).toString("hex"), expiresAt: new Date(Date.now() + 1000 * 60) });
    await findOrCreateGoogleUser({ sub: sub(), email, name: "Owner" });
    const user = await byEmail(email);
    expect(user.passwordHash).toBeNull();
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(await getDb().select().from(emailVerifications).where(eq(emailVerifications.userId, pending.id))).toHaveLength(0);
  });

  describe("invitations keep working", () => {
    async function invite(email: string) {
      const db = getDb();
      const [owner] = await db.insert(users).values({ ...emailColumns(address()), name: "Owner", emailVerifiedAt: new Date() }).returning();
      const { team, workspace } = await db.transaction((tx) => createStarterWorkspace(tx, owner, { name: "Acme", slugBase: "acme" }));
      const token = randomBytes(32).toString("base64url");
      await db.insert(teamInvitations).values({
        teamId: team.id, invitedBy: owner.id, ...emailColumns(email), name: "Guest", tokenHash: hashSessionToken(token),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60), sentAt: new Date(),
      });
      return { token, team, workspace };
    }

    it("lets a Google-created user accept an invitation to their email", async () => {
      const email = address();
      const { userId } = await findOrCreateGoogleUser({ sub: sub(), email, name: "Guest" });
      const { token, workspace } = await invite(email);
      const accepted = await acceptInvitation(token, "a-new-password");
      expect(accepted.userId).toBe(userId);
      expect(await getDb().select().from(workspaceMembers).where(and(eq(workspaceMembers.userId, userId), eq(workspaceMembers.workspaceId, workspace.id)))).toHaveLength(1);
    });

    it("still creates a brand-new invitee with a password, and then Google links to that same user", async () => {
      const email = address();
      const { token } = await invite(email);
      const { userId } = await acceptInvitation(token, "invitee-password");
      expect((await byEmail(email)).passwordHash).not.toBeNull();
      expect((await findOrCreateGoogleUser({ sub: sub(), email, name: "Guest" })).userId).toBe(userId);
    });

    it("still demands the existing password from a linked account that has one", async () => {
      const email = address();
      await getDb().insert(users).values({ ...emailColumns(email), name: "Guest", passwordHash: await hashPassword("known-password"), emailVerifiedAt: new Date() });
      await findOrCreateGoogleUser({ sub: sub(), email, name: "Guest" });
      const { token } = await invite(email);
      await expect(acceptInvitation(token, "wrong-password")).rejects.toBeInstanceOf(InvitationError);
      await expect(acceptInvitation(token, "known-password")).resolves.toMatchObject({ userId: expect.any(String) });
    });
  });
});
