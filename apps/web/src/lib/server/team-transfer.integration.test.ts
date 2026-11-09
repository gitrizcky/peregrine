import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { closeDb, getDb } from "@peregrine/database";
import { checklistItems, cycles, issueRelations, issues, reportingEvents, sprintCapacities, statuses, teamInvitations, teamMembers, teams, users, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { and, eq } from "drizzle-orm";
import { createStarterWorkspace } from "./workspaces";
import { createTaskTx } from "./tasks";
import { transferTeamTx } from "./team-transfer";

const testUrl = process.env.TEAM_MOVE_TEST_DATABASE_URL;
describe.skipIf(!testUrl)("team moves with PostgreSQL", () => {
  let admin: ReturnType<typeof postgres>;
  let connection: ReturnType<typeof postgres>;
  let databaseName: string;
  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!/test|e2e/i.test(url.pathname)) throw new Error("Use a dedicated test database.");
    databaseName = `team_move_test_${randomBytes(8).toString("hex")}`;
    admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
    url.pathname = `/${databaseName}`;
    connection = postgres(url.toString(), { max: 1, onnotice: () => {} });
    vi.stubEnv("DATABASE_URL", url.toString());
    const directory = new URL("../../../../../packages/database/migrations/", import.meta.url);
    const journal = JSON.parse(readFileSync(new URL("meta/_journal.json", directory), "utf8")) as { entries: { tag: string }[] };
    for (const entry of journal.entries) {
      for (const statement of readFileSync(new URL(`${entry.tag}.sql`, directory), "utf8").split("--> statement-breakpoint")) {
        if (statement.trim()) await connection.unsafe(statement);
      }
    }
  }, 60_000);
  afterAll(async () => {
    await closeDb();
    if (connection) await connection.end();
    if (admin) {
      if (databaseName) await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
      await admin.end();
    }
    vi.unstubAllEnvs();
  });

  async function fixture() {
    const db = getDb();
    const [owner, member] = await db.insert(users).values(["Owner", "Member"].map(name => ({ name, email: `${randomBytes(8).toString("hex")}@example.com` }))).returning();
    const source = await db.transaction(tx => createStarterWorkspace(tx, owner, { name: "Source", slugBase: "source", includeExamples: true }));
    const destination = await db.transaction(tx => createStarterWorkspace(tx, owner, { name: "Destination", slugBase: "destination" }));
    await db.update(teams).set({ identifier: "DEST" }).where(eq(teams.id, destination.team.id));
    await db.insert(workspaceMembers).values({ workspaceId: source.workspace.id, userId: member.id });
    await db.insert(teamMembers).values({ teamId: source.team.id, userId: member.id });
    return { db, owner, member, source, destination, input: { teamId: source.team.id, sourceId: source.workspace.id, destinationId: destination.workspace.id } };
  }

  it("previews missing members without writing and rechecks on execution", async () => {
    const f = await fixture();
    const preview = await f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input));
    expect(preview.blockers.join(" ")).toContain("Member");
    await expect(f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input, true))).rejects.toThrow("Add these team members");
    const [team] = await f.db.select().from(teams).where(eq(teams.id, f.input.teamId));
    expect(team.workspaceId).toBe(f.input.sourceId);
  });

  it("moves tasks and reporting history intact, keeping IDs, checklists and memberships", async () => {
    const f = await fixture();
    await f.db.insert(workspaceMembers).values({ workspaceId: f.input.destinationId, userId: f.member.id });
    const before = await f.db.select().from(issues).where(eq(issues.teamId, f.input.teamId));
    expect(before.length).toBeGreaterThan(0);
    const [item] = await f.db.insert(checklistItems).values({ issueId: before[0].id, text: "Keep this", position: 99 }).returning();
    const events = await f.db.select().from(reportingEvents).where(eq(reportingEvents.workspaceId, f.input.sourceId));
    const preview = await f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input));
    expect(preview.blockers).toEqual([]);
    expect(preview.tasks).toBe(before.length);
    await f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input, true));
    expect(await f.db.select().from(issues).where(eq(issues.teamId, f.input.teamId))).toEqual(before);
    expect(await f.db.select().from(checklistItems).where(eq(checklistItems.id, item.id))).toEqual([item]);
    const [team] = await f.db.select().from(teams).where(eq(teams.id, f.input.teamId));
    expect(team.workspaceId).toBe(f.input.destinationId);
    expect(await f.db.select().from(workspaceMembers).where(and(eq(workspaceMembers.workspaceId, f.input.sourceId), eq(workspaceMembers.userId, f.member.id)))).toHaveLength(1);
    const movedEvents = await f.db.select().from(reportingEvents).where(eq(reportingEvents.workspaceId, f.input.destinationId));
    expect(movedEvents.map(event => event.id)).toEqual(expect.arrayContaining(events.filter(event => event.data.teamId === f.input.teamId || event.data.team_id === f.input.teamId).map(event => event.id)));
    // Further task writes must record their history in the destination workspace.
    const created = await f.db.transaction(tx => createTaskTx(tx, f.owner.id, { teamId: team.id, title: "After move", statusId: before[0].statusId, priority: "Medium" }));
    const [event] = await f.db.select().from(reportingEvents).where(eq(reportingEvents.entityId, created.id));
    expect(event.workspaceId).toBe(f.input.destinationId);
    await expect(f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input, true))).rejects.toThrow("has moved");
  });

  it("reports a missing member once and previews without taking locks", async () => {
    const f = await fixture();
    await f.db.update(teamMembers).set({ defaultSprintCapacity: 8 }).where(and(eq(teamMembers.teamId, f.input.teamId), eq(teamMembers.userId, f.member.id)));
    const preview = await f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input), { accessMode: "read only" });
    expect(preview.blockers).toHaveLength(1);
    expect(preview.blockers[0]).toContain("Add these team members");
  });

  it("ignores finished sprint capacity and moves capacity history of deleted sprints", async () => {
    const f = await fixture();
    await f.db.insert(workspaceMembers).values({ workspaceId: f.input.destinationId, userId: f.member.id });
    await f.db.update(workspaceMembers).set({ jobRole: "Developer" }).where(and(eq(workspaceMembers.workspaceId, f.input.sourceId), eq(workspaceMembers.userId, f.member.id)));
    const [past, removed] = await f.db.insert(cycles).values([
      { teamId: f.input.teamId, name: "Past", startsAt: "2020-01-01", endsAt: "2020-01-14" },
      { teamId: f.input.teamId, name: "Removed", startsAt: "2020-02-01", endsAt: "2020-02-14" },
    ]).returning();
    await f.db.insert(sprintCapacities).values([{ cycleId: past.id, userId: f.member.id, capacity: 5 }, { cycleId: removed.id, userId: f.member.id, capacity: 3 }]);
    await f.db.delete(cycles).where(eq(cycles.id, removed.id));
    // The member is a Developer only in the source; finished sprints must not block the move.
    expect((await f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input))).blockers).toEqual([]);
    await f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input, true));
    const removedEvents = await f.db.select().from(reportingEvents).where(eq(reportingEvents.entityId, removed.id));
    expect(removedEvents.some(event => event.entityType === "sprint_capacity")).toBe(true);
    expect(removedEvents.every(event => event.workspaceId === f.input.destinationId)).toBe(true);
  });

  it("requires admin rights in both workspaces", async () => {
    const f = await fixture();
    await f.db.insert(workspaceMembers).values({ workspaceId: f.input.destinationId, userId: f.member.id });
    await expect(f.db.transaction(tx => transferTeamTx(tx, f.member.id, f.input, true))).rejects.toThrow("admin in both");
    await f.db.update(workspaceMembers).set({ role: "Member" }).where(and(eq(workspaceMembers.workspaceId, f.input.destinationId), eq(workspaceMembers.userId, f.owner.id)));
    await expect(f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input, true))).rejects.toThrow("admin in both");
  });

  it("blocks cross-team links and incompatible capacity roles until resolved", async () => {
    const f = await fixture();
    await f.db.insert(workspaceMembers).values({ workspaceId: f.input.destinationId, userId: f.member.id });
    await f.db.update(teamMembers).set({ defaultSprintCapacity: 8 }).where(and(eq(teamMembers.teamId, f.input.teamId), eq(teamMembers.userId, f.member.id)));
    const [sourceTask] = await f.db.select().from(issues).where(eq(issues.teamId, f.input.teamId));
    const [status] = await f.db.select().from(statuses).where(eq(statuses.teamId, f.destination.team.id));
    const destinationTask = await f.db.transaction(tx => createTaskTx(tx, f.owner.id, { teamId: f.destination.team.id, statusId: status.id, title: "Linked task", priority: "Medium" }));
    const [relation] = await f.db.insert(issueRelations).values({ issueId: sourceTask.id, relatedIssueId: destinationTask.id, type: "related" }).returning();
    const preview = await f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input));
    expect(preview.blockers.join(" ")).toContain("sprint capacity");
    expect(preview.blockers.join(" ")).toContain("Remove links");
    await expect(f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input, true))).rejects.toThrow("sprint capacity");
    await f.db.delete(issueRelations).where(eq(issueRelations.id, relation.id));
    await f.db.update(workspaceMembers).set({ jobRole: "Developer" }).where(and(eq(workspaceMembers.workspaceId, f.input.destinationId), eq(workspaceMembers.userId, f.member.id)));
    expect((await f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input))).blockers).toEqual([]);
  });

  it("blocks identifier conflicts, pending invitations and incompatible classification", async () => {
    const f = await fixture();
    await f.db.update(teams).set({ identifier: f.source.team.identifier }).where(eq(teams.id, f.destination.team.id));
    await f.db.update(workspaces).set({ classificationActivatedAt: new Date() }).where(eq(workspaces.id, f.input.destinationId));
    await f.db.insert(teamInvitations).values({ teamId: f.input.teamId, invitedBy: f.owner.id, email: "invited@example.com", name: "Invited", tokenHash: randomBytes(32).toString("hex"), expiresAt: new Date(Date.now() + 86400000) });
    const preview = await f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input));
    expect(preview.blockers.join(" ")).toContain("identifier");
    expect(preview.blockers.join(" ")).toContain("classification");
    expect(preview.blockers.join(" ")).toContain("pending invitations");
    await expect(f.db.transaction(tx => transferTeamTx(tx, f.owner.id, f.input, true))).rejects.toThrow("identifier");
  });
});
