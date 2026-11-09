import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { getDb, closeDb } from "@peregrine/database";
import {
  users,
  workspaces,
  workspaceMembers,
  teams,
  statuses,
  projects,
  issues,
  comments,
  scheduleDependencies,
  taskSchedules, billingAccounts } from "@peregrine/database/schema";
import { eq, inArray } from "drizzle-orm";
import {
  readSchedule,
  readPrivateDraft,
  savePrivateDraft,
  applySchedule,
  discardPrivateDraft,
  recalculateProjects,
  persistSchedule,
} from "./scheduling";
import { createTaskTx, updateTaskTx } from "./tasks";
const testUrl = process.env.SCHEDULE_TEST_DATABASE_URL;
const actors: string[] = [],
  workspaceIds: string[] = [],
  teamIds: string[] = [],
  projectIds: string[] = [];
describe.skipIf(!testUrl)("PostgreSQL scheduling service", () => {
  beforeAll(() => {
    if (!/e2e|test/.test(new URL(testUrl!).pathname))
      throw new Error(
        "Scheduling integration tests require a dedicated test database.",
      );
    vi.stubEnv("DATABASE_URL", testUrl!);
  });
  afterAll(async () => {
    const db = getDb();
    if (teamIds.length) {
      await db.delete(issues).where(inArray(issues.teamId, teamIds));
      await db.delete(projects).where(inArray(projects.id, projectIds));
      await db.delete(statuses).where(inArray(statuses.teamId, teamIds));
      await db.delete(teams).where(inArray(teams.id, teamIds));
      await db
        .delete(workspaceMembers)
        .where(inArray(workspaceMembers.workspaceId, workspaceIds));
      await db.delete(workspaces).where(inArray(workspaces.id, workspaceIds));
      await db.delete(users).where(inArray(users.id, actors));
    }
    await closeDb();
    vi.unstubAllEnvs();
  });
  async function fixture() {
    const db = getDb();
    const key = crypto.randomUUID();
    const [actor] = await db
      .insert(users)
      .values({ email: `schedule-${key}@test.invalid`, name: "Planner" })
      .returning();
    actors.push(actor.id);
    const [workspace] = await db
      .insert(workspaces)
      .values({
        name: "Schedule test",
        slug: `schedule-${key}`,
        createdBy: actor.id, billingAccountId: (await db.insert(billingAccounts).values({ ownerId: actor.id }).returning())[0].id,
      })
      .returning();
    workspaceIds.push(workspace.id);
    await db
      .insert(workspaceMembers)
      .values({ workspaceId: workspace.id, userId: actor.id });
    const [team] = await db
      .insert(teams)
      .values({
        workspaceId: workspace.id,
        name: "Schedule team",
        identifier: "SCHED",
      })
      .returning();
    teamIds.push(team.id);
    const [status] = await db
      .insert(statuses)
      .values({
        teamId: team.id,
        name: "Backlog",
        type: "backlog",
        color: "#888888",
        position: 0,
      })
      .returning();
    const [project] = await db
      .insert(projects)
      .values({
        teamId: team.id,
        name: "Plan",
        leadId: actor.id,
        plannedStart: "2027-01-04",
        targetDate: "2027-01-20",
      })
      .returning();
    projectIds.push(project.id);
    const task = await db.transaction((tx) =>
      createTaskTx(tx, actor.id, {
        teamId: team.id,
        projectId: project.id,
        title: "Existing task",
        priority: "Medium",
        statusId: status.id,
      }),
    );
    return { db, actor, workspace, team, status, project, task };
  }
  it("saves and recovers an owner-only draft without changing shared tasks", async () => {
    const f = await fixture();
    const snapshot = await readSchedule(f.actor.id, f.project.id);
    snapshot.plan.tasks[0].name = "Private change";
    const saved = await savePrivateDraft(
      f.actor.id,
      snapshot.plan,
      snapshot.revision,
      0,
    );
    expect(saved.draftRevision).toBe(1);
    expect(
      (await readPrivateDraft(f.actor.id, f.project.id))?.plan.tasks[0].name,
    ).toBe("Private change");
    expect(
      (await readSchedule(f.actor.id, f.project.id)).plan.tasks[0].name,
    ).toBe("Existing task");
    const stranger = await fixture();
    await expect(
      readPrivateDraft(stranger.actor.id, f.project.id),
    ).rejects.toThrow(/denied/);
  });
  it("applies to existing IDs, preserving comments, status, and target date", async () => {
    const f = await fixture();
    await f.db.insert(comments).values({
      issueId: f.task.id,
      userId: f.actor.id,
      body: "Keep this discussion",
    });
    const snapshot = await readSchedule(f.actor.id, f.project.id);
    snapshot.plan.tasks[0].name = "Scheduled work";
    snapshot.plan.tasks[0].duration = 3;
    await savePrivateDraft(f.actor.id, snapshot.plan, snapshot.revision, 0);
    const applied = await applySchedule(
      f.actor.id,
      snapshot.plan,
      snapshot.revision,
      1,
      false,
    );
    expect(applied.plan.tasks[0].id).toBe(f.task.id);
    expect(applied.plan.tasks[0].name).toBe("Scheduled work");
    expect(applied.targetDate).toBe("2027-01-20");
    expect(applied.revision).toBeGreaterThan(snapshot.revision);
    const [persisted] = await f.db
      .select()
      .from(issues)
      .where(eq(issues.id, f.task.id));
    expect(persisted.statusId).toBe(f.status.id);
    expect(persisted.dueDate).toBe("2027-01-06");
    expect(
      await f.db.select().from(comments).where(eq(comments.issueId, f.task.id)),
    ).toHaveLength(1);
    expect(await readPrivateDraft(f.actor.id, f.project.id)).toBeNull();
  });
  it("rejects competing tab saves and competing Apply without losing the draft", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    const results = await Promise.allSettled([
      savePrivateDraft(f.actor.id, s.plan, s.revision, 0),
      savePrivateDraft(f.actor.id, s.plan, s.revision, 0),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expect(
      applySchedule(f.actor.id, s.plan, s.revision, 0, false),
    ).rejects.toThrow(/another tab/);
    expect(
      (await readPrivateDraft(f.actor.id, f.project.id))?.draftRevision,
    ).toBe(1);
  });
  it("rejects a stale schedule after a task view edit", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    await savePrivateDraft(f.actor.id, s.plan, s.revision, 0);
    await f.db.transaction((tx) =>
      updateTaskTx(tx, f.actor.id, f.task.id, {
        title: "Changed in task view",
      }),
    );
    await expect(
      applySchedule(f.actor.id, s.plan, s.revision, 1, false),
    ).rejects.toThrow(/project changed/);
    expect(
      (await readPrivateDraft(f.actor.id, f.project.id))?.plan.tasks[0].name,
    ).toBe("Existing task");
  });
  it("supports nested creation, ID remapping, and dependency date propagation", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    const parent = {
      ...s.plan.tasks[0],
      id: crypto.randomUUID(),
      isNew: true,
      name: "Phase",
      order: 0,
    };
    s.plan.tasks[0].parentId = parent.id;
    const next = {
      ...s.plan.tasks[0],
      id: crypto.randomUUID(),
      isNew: true,
      name: "Next",
      order: 2,
      predecessors: [{ taskId: f.task.id, type: "FS" as const, lag: 1 }],
    };
    s.plan.tasks.push(parent, next);
    const applied = await applySchedule(
      f.actor.id,
      s.plan,
      s.revision,
      0,
      false,
    );
    expect(applied.plan.tasks.find((t) => t.name === "Phase")?.id).not.toBe(
      parent.id,
    );
    expect(
      applied.plan.tasks.find((t) => t.name === "Next")?.predecessors[0].taskId,
    ).toBe(f.task.id);
    await f.db.transaction((tx) =>
      updateTaskTx(tx, f.actor.id, f.task.id, { dueDate: "2027-01-07" }),
    );
    const updated = await readSchedule(f.actor.id, f.project.id);
    const [successor] = await f.db
      .select()
      .from(issues)
      .where(
        eq(issues.id, updated.plan.tasks.find((t) => t.name === "Next")!.id),
      );
    expect(successor.plannedStart).toBe("2027-01-11");
  });
  it("unlinks removed tasks without deleting discussions or leaving broken links", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    await f.db
      .insert(comments)
      .values({ issueId: f.task.id, userId: f.actor.id, body: "Preserved" });
    await applySchedule(f.actor.id, s.plan, s.revision, 0, false);
    const active = await readSchedule(f.actor.id, f.project.id);
    active.plan.tasks = [];
    await applySchedule(f.actor.id, active.plan, active.revision, 0, false);
    const [task] = await f.db
      .select()
      .from(issues)
      .where(eq(issues.id, f.task.id));
    expect(task.projectId).toBeNull();
    expect(
      await f.db.select().from(comments).where(eq(comments.issueId, f.task.id)),
    ).toHaveLength(1);
    expect(
      await f.db
        .select()
        .from(taskSchedules)
        .where(eq(taskSchedules.issueId, f.task.id)),
    ).toHaveLength(0);
  });
  it("rejects cross-project task IDs, invalid links, and unauthorized Apply", async () => {
    const f = await fixture(),
      other = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    s.plan.tasks[0].id = other.task.id;
    await expect(
      applySchedule(f.actor.id, s.plan, s.revision, 0, false),
    ).rejects.toThrow(/another project/);
    await expect(
      applySchedule(
        other.actor.id,
        { ...s.plan, tasks: [] },
        s.revision,
        0,
        false,
      ),
    ).rejects.toThrow(/denied/);
    s.plan.tasks[0].id = f.task.id;
    s.plan.tasks[0].predecessors = [
      { taskId: other.task.id, type: "FS", lag: 0 },
    ];
    await expect(
      applySchedule(f.actor.id, s.plan, s.revision, 0, false),
    ).rejects.toThrow(/another project/);
  });
  it("rolls back partial writes if applying would violate hierarchy boundaries", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    await f.db.insert(issues).values({
      teamId: f.team.id,
      identifier: "SCHED-999",
      sequenceNumber: 999,
      title: "Outside child",
      parentId: f.task.id,
      statusId: f.status.id,
      createdBy: f.actor.id,
    });
    s.plan.tasks = [];
    const before = (await readSchedule(f.actor.id, f.project.id)).revision;
    await expect(
      applySchedule(f.actor.id, s.plan, before, 0, false),
    ).rejects.toThrow(/children outside/);
    expect(
      (await readSchedule(f.actor.id, f.project.id)).plan.tasks,
    ).toHaveLength(1);
  });
  it("requires warning acknowledgment, preserves fixed dates, and protects summaries", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    s.plan.tasks[0] = {
      ...s.plan.tasks[0],
      mode: "manual",
      manualStart: "2027-01-02T08:00",
      manualFinish: "2027-01-03T17:00",
    };
    await expect(
      applySchedule(f.actor.id, s.plan, s.revision, 0, false),
    ).rejects.toThrow(/Acknowledge/);
    await applySchedule(f.actor.id, s.plan, s.revision, 0, true);
    const active = await readSchedule(f.actor.id, f.project.id);
    expect(active.plan.tasks[0].manualStart).toBe("2027-01-02T08:00");
    await f.db
      .update(teams)
      .set({ archived: true })
      .where(eq(teams.id, f.team.id));
    await expect(
      savePrivateDraft(f.actor.id, active.plan, active.revision, 0),
    ).rejects.toThrow(/Archived/);
  });
  it("moves an entire nested subtree and cleans old scheduling metadata", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    const leaf = {
      ...s.plan.tasks[0],
      id: crypto.randomUUID(),
      isNew: true,
      parentId: f.task.id,
      name: "Child",
    };
    s.plan.tasks.push(leaf);
    await applySchedule(f.actor.id, s.plan, s.revision, 0, false);
    const [destination] = await f.db
      .insert(projects)
      .values({ teamId: f.team.id, name: "Destination", leadId: f.actor.id })
      .returning();
    projectIds.push(destination.id);
    await f.db.transaction((tx) =>
      updateTaskTx(tx, f.actor.id, f.task.id, { projectId: destination.id }),
    );
    expect(
      (await readSchedule(f.actor.id, f.project.id)).plan.tasks,
    ).toHaveLength(0);
    expect(
      (await readSchedule(f.actor.id, destination.id)).plan.tasks,
    ).toHaveLength(2);
  });
  it("cleans deleted predecessors and recalculates remaining tasks", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    s.plan.tasks.push({
      ...s.plan.tasks[0],
      id: crypto.randomUUID(),
      isNew: true,
      name: "Successor",
      predecessors: [{ taskId: f.task.id, type: "FS", lag: 0 }],
    });
    await applySchedule(f.actor.id, s.plan, s.revision, 0, false);
    await f.db.transaction(async (tx) => {
      await tx.delete(issues).where(eq(issues.id, f.task.id));
      await recalculateProjects(tx, f.actor.id, [f.project.id]);
    });
    expect(
      await f.db
        .select()
        .from(scheduleDependencies)
        .where(eq(scheduleDependencies.projectId, f.project.id)),
    ).toHaveLength(0);
    expect(
      (await readSchedule(f.actor.id, f.project.id)).plan.tasks,
    ).toHaveLength(1);
  });
  it("protects draft discard against another tab", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    await savePrivateDraft(f.actor.id, s.plan, s.revision, 0);
    await expect(
      discardPrivateDraft(f.actor.id, f.project.id, 0),
    ).rejects.toThrow(/another tab/);
    await discardPrivateDraft(f.actor.id, f.project.id, 1);
    expect(await readPrivateDraft(f.actor.id, f.project.id)).toBeNull();
  });
  it("detaches the root of an unlinked child subtree", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    s.plan.tasks.push({
      ...s.plan.tasks[0],
      id: crypto.randomUUID(),
      name: "Nested leaf",
      parentId: f.task.id,
      isNew: true,
    });
    await applySchedule(f.actor.id, s.plan, s.revision, 0, false);
    const active = await readSchedule(f.actor.id, f.project.id),
      child = active.plan.tasks.find((t) => t.parentId === f.task.id)!;
    active.plan.tasks = active.plan.tasks.filter((t) => t.id !== child.id);
    await applySchedule(f.actor.id, active.plan, active.revision, 0, false);
    const [removed] = await f.db
      .select()
      .from(issues)
      .where(eq(issues.id, child.id));
    expect(removed.projectId).toBeNull();
    expect(removed.parentId).toBeNull();
  });
  it("does not invalidate drafts for execution-only changes", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    await applySchedule(f.actor.id, s.plan, s.revision, 0, false);
    const active = await readSchedule(f.actor.id, f.project.id);
    await savePrivateDraft(f.actor.id, active.plan, active.revision, 0);
    await f.db.transaction((tx) =>
      updateTaskTx(tx, f.actor.id, f.task.id, { priority: "High" }),
    );
    expect((await readSchedule(f.actor.id, f.project.id)).revision).toBe(
      active.revision,
    );
    await applySchedule(f.actor.id, active.plan, active.revision, 1, false);
    const [task] = await f.db
      .select()
      .from(issues)
      .where(eq(issues.id, f.task.id));
    expect(task.priority).toBe("High");
  });
  it("rolls back calculated dates, metadata, and revision on a late transaction failure", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    await applySchedule(f.actor.id, s.plan, s.revision, 0, false);
    const active = await readSchedule(f.actor.id, f.project.id);
    const changed = structuredClone(active.plan);
    changed.tasks[0].duration = 5;
    await expect(
      f.db.transaction(async (tx) => {
        await persistSchedule(tx, changed);
        throw new Error("Simulated storage failure");
      }),
    ).rejects.toThrow("Simulated storage failure");
    expect(await readSchedule(f.actor.id, f.project.id)).toEqual(active);
  });
  it("persists derived manual duration after changing holidays", async () => {
    const f = await fixture(),
      s = await readSchedule(f.actor.id, f.project.id);
    s.plan.tasks[0] = {
      ...s.plan.tasks[0],
      mode: "manual",
      duration: 3,
      manualStart: "2027-01-04T08:00",
      manualFinish: "2027-01-06T17:00",
    };
    s.plan.calendar.holidays = ["2027-01-05"];
    const applied = await applySchedule(
      f.actor.id,
      s.plan,
      s.revision,
      0,
      false,
    );
    expect(applied.plan.tasks[0].duration).toBe(2);
    expect(applied.plan.tasks[0].manualFinish).toBe("2027-01-06T17:00");
  });
});
