import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { closeDb, getDb } from "@peregrine/database";
import { teamInvitations, users } from "@peregrine/database/schema";
import { encryptStoredEmails } from "@peregrine/database/email-backfill";
import { emailColumns, emailHash, isEncryptedEmail } from "@peregrine/database/email-crypto";
import { eq } from "drizzle-orm";

const testUrl = process.env.WORKSPACES_TEST_DATABASE_URL;

describe.skipIf(!testUrl)("encrypted email storage with PostgreSQL", () => {
  let admin: ReturnType<typeof postgres>;
  let sql: ReturnType<typeof postgres>;
  let databaseName: string;
  let teamId: string;
  let inviterId: string;

  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!/test|e2e/i.test(url.pathname)) throw new Error("Use a dedicated test database.");
    databaseName = `email_encryption_test_${randomBytes(8).toString("hex")}`;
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
    // A team to hang invitations on; the inviter is a current-style (encrypted) user.
    const [inviter] = await getDb().insert(users).values({ ...emailColumns("inviter@example.com"), name: "Inviter" }).returning();
    inviterId = inviter.id;
    const [account] = await sql`insert into peregrine.billing_accounts (owner_id) values (${inviterId}) returning id`;
    const [workspace] = await sql`insert into peregrine.workspaces (name, slug, created_by, billing_account_id) values ('Acme', 'acme', ${inviterId}, ${account.id}) returning id`;
    const [team] = await sql`insert into peregrine.teams (workspace_id, name, identifier) values (${workspace.id}, 'Eng', 'ENG') returning id`;
    teamId = team.id;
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

  it("stores the address encrypted, reads it back in the clear, and finds it by blind index", async () => {
    const address = `maya-${randomBytes(4).toString("hex")}@example.com`;
    const [created] = await getDb().insert(users).values({ ...emailColumns(address), name: "Maya" }).returning();
    expect(created.email).toBe(address);

    const [raw] = await sql`select email, email_hash from peregrine.users where id = ${created.id}`;
    expect(isEncryptedEmail(raw.email)).toBe(true);
    expect(raw.email).not.toContain("maya");
    expect(raw.email_hash).toBe(emailHash(address));

    // Case and surrounding spaces never change which account an address belongs to.
    const [found] = await getDb().select().from(users).where(eq(users.emailHash, emailHash(`  ${address.toUpperCase()} `)));
    expect(found.id).toBe(created.id);
    expect(found.email).toBe(address);
  });

  it("keeps one account per address even though every encryption differs", async () => {
    const address = `unique-${randomBytes(4).toString("hex")}@example.com`;
    await getDb().insert(users).values({ ...emailColumns(address), name: "First" });
    await expect(getDb().insert(users).values({ ...emailColumns(address.toUpperCase()), name: "Second" }))
      .rejects.toMatchObject({ cause: { code: "23505" } });
  });

  it("converts existing plaintext users and invitations, and can be run again", async () => {
    await sql`insert into peregrine.users (email, name) values ('Legacy@Example.com', 'Legacy')`;
    await sql`insert into peregrine.team_invitations (team_id, invited_by, email, name, token_hash, expires_at)
      values (${teamId}, ${inviterId}, 'invited@example.com', 'Invited', ${randomBytes(8).toString("hex")}, now() + interval '1 day')`;

    const first = await encryptStoredEmails(getDb());
    expect(first.converted.users).toBeGreaterThanOrEqual(1);
    expect(first.converted.team_invitations).toBe(1);
    expect(first.remaining).toEqual({ users: 0, team_invitations: 0 });

    const [legacy] = await sql`select email, email_hash from peregrine.users where name = 'Legacy'`;
    expect(isEncryptedEmail(legacy.email)).toBe(true);
    expect(legacy.email_hash).toBe(emailHash("legacy@example.com"));
    const [read] = await getDb().select().from(users).where(eq(users.emailHash, emailHash("legacy@example.com")));
    expect(read.email).toBe("Legacy@Example.com");
    const [invitation] = await getDb().select().from(teamInvitations).where(eq(teamInvitations.emailHash, emailHash("invited@example.com")));
    expect(invitation.email).toBe("invited@example.com");

    const [before] = await sql`select email from peregrine.users where name = 'Legacy'`;
    const second = await encryptStoredEmails(getDb());
    expect(second.converted).toEqual({ users: 0, team_invitations: 0 });
    const [after] = await sql`select email from peregrine.users where name = 'Legacy'`;
    expect(after.email).toBe(before.email);
  });

  it("changes nothing in a table when two stored addresses collide once normalized", async () => {
    await sql`insert into peregrine.users (email, name) values ('Clash@Example.com', 'ClashOne'), ('clash@example.com', 'ClashTwo')`;
    await expect(encryptStoredEmails(getDb())).rejects.toThrow();
    const rows = await sql`select email, email_hash from peregrine.users where name in ('ClashOne', 'ClashTwo')`;
    expect(rows.map((row) => row.email).sort()).toEqual(["Clash@Example.com", "clash@example.com"]);
    expect(rows.every((row) => row.email_hash === null)).toBe(true);
  });
});
