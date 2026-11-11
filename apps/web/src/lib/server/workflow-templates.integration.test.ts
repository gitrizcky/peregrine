import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { closeDb, getDb } from "@peregrine/database";
import {
  checklistItems,
  issues,
  labels,
  statuses,
  teamDeliverables,
  teamFields,
  teams,
  users,
  workspaceMembers,
  workspaces, billingAccounts } from "@peregrine/database/schema";
import { eq, inArray } from "drizzle-orm";
import { createTaskTx } from "./tasks";
import { applyTemplateTx } from "./workflow-templates";

const testUrl = process.env.WORKFLOW_TEST_DATABASE_URL;
const actors: string[] = [],
  workspaceIds: string[] = [],
  teamIds: string[] = [];

describe.skipIf(!testUrl)("PostgreSQL workflow templates", () => {
  beforeAll(() => {
    if (!/e2e|test/.test(new URL(testUrl!).pathname)) throw new Error("Workflow integration tests require a dedicated test database.");
    vi.stubEnv("DATABASE_URL", testUrl!);
  });
  afterAll(async () => {
    const db = getDb();
    if (teamIds.length) {
      await db.delete(issues).where(inArray(issues.teamId, teamIds));
      await db.delete(teams).where(inArray(teams.id, teamIds));
      await db.delete(workspaceMembers).where(inArray(workspaceMembers.workspaceId, workspaceIds));
      await db.delete(workspaces).where(inArray(workspaces.id, workspaceIds));
      await db.delete(users).where(inArray(users.id, actors));
    }
    await closeDb();
    vi.unstubAllEnvs();
  });

  async function fixture() {
    const db = getDb();
    const key = crypto.randomUUID();
    const [actor] = await db.insert(users).values({ email: `workflow-${key}@test.invalid`, name: "PM" }).returning();
    actors.push(actor.id);
    const [workspace] = await db.insert(workspaces).values({ name: "Workflow test", slug: `workflow-${key}`, createdBy: actor.id, billingAccountId: (await db.insert(billingAccounts).values({ ownerId: actor.id }).returning())[0].id }).returning();
    workspaceIds.push(workspace.id);
    await db.insert(workspaceMembers).values({ workspaceId: workspace.id, userId: actor.id });
    const [team] = await db.insert(teams).values({ workspaceId: workspace.id, name: "Delivery", identifier: "DLV" }).returning();
    teamIds.push(team.id);
    await db.transaction((tx) => applyTemplateTx(tx, team.id, "default"));
    return { actor, team };
  }

  it("remaps tasks, replaces statuses and seeds fields, deliverables and checklists", async () => {
    const db = getDb();
    const { actor, team } = await fixture();
    const before = await db.select().from(statuses).where(eq(statuses.teamId, team.id));
    const review = before.find((status) => status.name === "In Review")!;
    const backlog = before.find((status) => status.name === "Backlog")!;
    const reviewed = await db.transaction((tx) => createTaskTx(tx, actor.id, { teamId: team.id, title: "Partition", priority: "Medium", statusId: review.id }));
    const queued = await db.transaction((tx) => createTaskTx(tx, actor.id, { teamId: team.id, title: "Queued", priority: "Low", statusId: backlog.id }));
    expect(await db.select().from(checklistItems).where(eq(checklistItems.issueId, reviewed.id))).toHaveLength(0);

    const applied = await db.transaction((tx) =>
      applyTemplateTx(tx, team.id, "enterprise-cr", { statusMapping: { [review.id]: "internal-qa" }, seedOpenTasks: true }),
    );

    const after = (await db.select().from(statuses).where(eq(statuses.teamId, team.id))).sort((a, b) => a.position - b.position);
    expect(after.map((status) => status.position)).toEqual(after.map((_, index) => index));
    expect(after.map((status) => status.name)).toContain("Customer Testing");
    expect(after.some((status) => before.some((old) => old.id === status.id))).toBe(false);

    const [movedReview] = await db.select().from(issues).where(eq(issues.id, reviewed.id));
    const [movedBacklog] = await db.select().from(issues).where(eq(issues.id, queued.id));
    expect(after.find((status) => status.id === movedReview.statusId)?.name).toBe("Internal QA (SIT)");
    expect(after.find((status) => status.id === movedBacklog.statusId)?.name).toBe("Backlog");

    expect(applied.team.workflowTemplate).toBe("enterprise-cr");
    const fields = await db.select().from(teamFields).where(eq(teamFields.teamId, team.id));
    expect(fields.map((field) => field.name).sort()).toEqual(["CR Type", "CRQ No.", "RFS Date", "RLM No."]);
    const crType = fields.find((field) => field.name === "CR Type")!;
    const deliverables = await db.select().from(teamDeliverables).where(eq(teamDeliverables.teamId, team.id));
    expect(deliverables).toHaveLength(7);
    expect(deliverables.find((deliverable) => deliverable.name === "BA Security Testing")?.condition).toEqual({ fieldId: crType.id, in: ["Normal"] });

    const teamLabels = await db.select().from(labels).where(eq(labels.teamId, team.id));
    expect(teamLabels.filter((label) => label.name === "Bug")).toHaveLength(1);

    expect(await db.select().from(checklistItems).where(eq(checklistItems.issueId, reviewed.id))).toHaveLength(14);
    const created = await db.transaction((tx) => createTaskTx(tx, actor.id, { teamId: team.id, title: "New CR", priority: "High", statusId: after[0].id }));
    expect(await db.select().from(checklistItems).where(eq(checklistItems.issueId, created.id))).toHaveLength(14);

    // Re-applying updates in place instead of duplicating fields and deliverables.
    await db.transaction((tx) => applyTemplateTx(tx, team.id, "enterprise-cr"));
    expect(await db.select().from(teamFields).where(eq(teamFields.teamId, team.id))).toHaveLength(3);
    expect(await db.select().from(teamDeliverables).where(eq(teamDeliverables.teamId, team.id))).toHaveLength(7);
    expect(await db.select().from(checklistItems).where(eq(checklistItems.issueId, reviewed.id))).toHaveLength(14);
  });
});
