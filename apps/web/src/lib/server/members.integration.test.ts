import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ actor: { id: "", name: "Admin" } }));
vi.mock("server-only", () => ({}));
vi.mock("./auth", () => ({ requireUser: vi.fn(async () => mocks.actor) }));

import { closeDb, getDb } from "@peregrine/database";
import { comments, issues, statuses, teamMembers, teams, users, workspaceMembers, workspaces, billingAccounts } from "@peregrine/database/schema";
import { and, eq } from "drizzle-orm";
import { removeWorkspaceMember } from "./members";

const testUrl = process.env.MEMBERS_TEST_DATABASE_URL;
describe.skipIf(!testUrl)("removing workspace members with PostgreSQL", () => {
  let admin: ReturnType<typeof postgres>;
  let sql: ReturnType<typeof postgres>;
  let databaseName: string;

  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!/test|e2e/i.test(url.pathname)) throw new Error("Use a dedicated test database.");
    databaseName = `members_test_${randomBytes(8).toString("hex")}`;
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

  async function fixture() {
    const db = getDb();
    const key = randomBytes(6).toString("hex");
    const [owner, member, other] = await db.insert(users).values([
      { email: `owner-${key}@example.com`, name: "Owner" },
      { email: `member-${key}@example.com`, name: "Member" },
      { email: `other-${key}@example.com`, name: "Other" },
    ]).returning();
    const [workspace] = await db.insert(workspaces).values({ name: "Acme", slug: `acme-${key}`, createdBy: owner.id, billingAccountId: (await db.insert(billingAccounts).values({ ownerId: owner.id }).returning())[0].id }).returning();
    const [secondWorkspace] = await db.insert(workspaces).values({ name: "Beta", slug: `beta-${key}`, createdBy: owner.id, billingAccountId: (await db.insert(billingAccounts).values({ ownerId: owner.id }).returning())[0].id }).returning();
    await db.insert(workspaceMembers).values([
      { workspaceId: workspace.id, userId: owner.id, role: "Admin" },
      { workspaceId: workspace.id, userId: member.id },
      { workspaceId: workspace.id, userId: other.id },
      { workspaceId: secondWorkspace.id, userId: member.id },
    ]);
    const [team] = await db.insert(teams).values({ workspaceId: workspace.id, name: "Eng", identifier: "ENG" }).returning();
    const [secondTeam] = await db.insert(teams).values({ workspaceId: secondWorkspace.id, name: "Ops", identifier: "OPS" }).returning();
    await db.insert(teamMembers).values([
      { teamId: team.id, userId: owner.id, role: "Admin" },
      { teamId: team.id, userId: member.id },
      { teamId: secondTeam.id, userId: member.id },
    ]);
    const [todo, done] = await db.insert(statuses).values([
      { teamId: team.id, name: "Todo", color: "#000", type: "backlog", position: 0 },
      { teamId: team.id, name: "Done", color: "#000", type: "completed", position: 1 },
    ]).returning();
    const [secondTodo] = await db.insert(statuses).values({ teamId: secondTeam.id, name: "Todo", color: "#000", type: "backlog", position: 0 }).returning();
    const base = { priority: "No Priority" as const, createdBy: member.id };
    const [shared, solo, finished, elsewhere] = await db.insert(issues).values([
      { ...base, teamId: team.id, identifier: "ENG-1", sequenceNumber: 1, title: "Shared", statusId: todo.id,
        assigneeId: member.id, assigneeIds: [member.id, other.id], storyPoints: 5, storyPointAllocations: { [member.id]: 3, [other.id]: 2 } },
      { ...base, teamId: team.id, identifier: "ENG-2", sequenceNumber: 2, title: "Solo", statusId: todo.id, assigneeId: member.id, assigneeIds: [member.id] },
      { ...base, teamId: team.id, identifier: "ENG-3", sequenceNumber: 3, title: "Finished", statusId: done.id, assigneeId: member.id, assigneeIds: [member.id] },
      { ...base, teamId: secondTeam.id, identifier: "OPS-1", sequenceNumber: 1, title: "Elsewhere", statusId: secondTodo.id, assigneeId: member.id, assigneeIds: [member.id] },
    ]).returning();
    await db.insert(comments).values({ issueId: shared.id, userId: member.id, body: "Hello" });
    return { owner, member, other, workspace, secondWorkspace, team, secondTeam, shared, solo, finished, elsewhere };
  }

  async function issue(id: string) {
    const [row] = await getDb().select().from(issues).where(eq(issues.id, id));
    return row;
  }

  it("revokes access to one workspace and frees only that workspace's open tasks", async () => {
    const data = await fixture();
    mocks.actor = { id: data.owner.id, name: "Owner" };
    await expect(removeWorkspaceMember({ workspaceId: data.workspace.id, userId: data.member.id })).resolves.toEqual({ success: true });

    const db = getDb();
    const memberships = await db.select().from(workspaceMembers).where(eq(workspaceMembers.userId, data.member.id));
    expect(memberships.map((row) => row.workspaceId)).toEqual([data.secondWorkspace.id]);
    const teamRows = await db.select().from(teamMembers).where(eq(teamMembers.userId, data.member.id));
    expect(teamRows.map((row) => row.teamId)).toEqual([data.secondTeam.id]);

    expect(await issue(data.shared.id)).toMatchObject({ assigneeId: data.other.id, assigneeIds: [data.other.id], storyPointAllocations: { [data.other.id]: 2 } });
    expect(await issue(data.solo.id)).toMatchObject({ assigneeId: null, assigneeIds: [] });
    expect(await issue(data.finished.id)).toMatchObject({ assigneeId: data.member.id, assigneeIds: [data.member.id] });
    expect(await issue(data.elsewhere.id)).toMatchObject({ assigneeId: data.member.id, assigneeIds: [data.member.id] });
    // The account and its authored history are untouched.
    expect(await db.select().from(users).where(eq(users.id, data.member.id))).toHaveLength(1);
    expect(await db.select().from(comments).where(eq(comments.userId, data.member.id))).toHaveLength(1);
  });

  it("only lets admins remove other members", async () => {
    const data = await fixture();
    mocks.actor = { id: data.other.id, name: "Other" };
    await expect(removeWorkspaceMember({ workspaceId: data.workspace.id, userId: data.member.id }))
      .resolves.toEqual({ error: "Only workspace admins can remove members." });
    mocks.actor = { id: data.owner.id, name: "Owner" };
    await expect(removeWorkspaceMember({ workspaceId: data.workspace.id, userId: data.owner.id }))
      .resolves.toEqual({ error: "You cannot remove yourself from the workspace." });
    const remaining = await getDb().select().from(workspaceMembers)
      .where(and(eq(workspaceMembers.workspaceId, data.workspace.id), eq(workspaceMembers.userId, data.member.id)));
    expect(remaining).toHaveLength(1);
  });
});
