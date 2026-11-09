import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { getDb, closeDb } from "@peregrine/database";
import {
  checklistItems,
  cycleIssues,
  cycles,
  issues,
  projects,
  reportingEvents,
  statuses,
  teams,
  teamMembers,
  taskSchedules,
  scheduleDependencies,
  users,
  workspaceMembers,
  workspaces, billingAccounts } from "@peregrine/database/schema";
import { and, eq, sql } from "drizzle-orm";
import { createTaskTx, updateTaskTx, type Transaction } from "./tasks";
import {
  activateClassification,
  classificationPreview,
  ensureEpicStatuses,
} from "./classification";
import { detachDeletedChildren } from "./work-hierarchy";
import { readSchedule, applySchedule } from "./scheduling";
import { applyTemplateTx } from "./workflow-templates";
const url = process.env.CLASSIFICATION_TEST_DATABASE_URL;
const rollback = new Error("rollback classification fixture");
async function fixture(tx: Transaction, active = true) {
  const [actor] = await tx
    .insert(users)
    .values({
      name: "Classification PM",
      email: `classification-${crypto.randomUUID()}@test.invalid`,
    })
    .returning();
  const [workspace] = await tx
    .insert(workspaces)
    .values({
      name: "Classification test",
      slug: `classification-${crypto.randomUUID()}`,
      createdBy: actor.id, billingAccountId: (await tx.insert(billingAccounts).values({ ownerId: actor.id }).returning())[0].id,
      classificationActivatedAt: active ? new Date() : null,
    })
    .returning();
  await tx.insert(workspaceMembers).values({
    workspaceId: workspace.id,
    userId: actor.id,
    role: "Admin",
    jobRole: "Project Manager",
  });
  const [team] = await tx
    .insert(teams)
    .values({ workspaceId: workspace.id, name: "Test", identifier: "CLS" })
    .returning();
  const delivery = await tx
    .insert(statuses)
    .values(
      (["backlog", "started", "completed", "cancelled"] as const).map(
        (type, position) => ({
          teamId: team.id,
          type,
          name: type,
          position,
          color: "#888",
        }),
      ),
    )
    .returning();
  if (active) await ensureEpicStatuses(tx, team.id);
  const epic = await tx
    .select()
    .from(statuses)
    .where(
      and(eq(statuses.teamId, team.id), eq(statuses.workflowScope, "epic")),
    );
  const [project] = await tx
    .insert(projects)
    .values({
      teamId: team.id,
      name: "Project",
      leadId: actor.id,
      plannedStart: "2026-11-02",
    })
    .returning();
  const [cycle] = await tx
    .insert(cycles)
    .values({
      teamId: team.id,
      name: "Sprint",
      startsAt: "2026-11-02",
      endsAt: "2026-11-13",
    })
    .returning();
  const input = {
    teamId: team.id,
    projectId: project.id,
    title: "Work",
    statusId: delivery[0].id,
    priority: "Medium" as const,
  };
  return { actor, workspace, team, delivery, epic, project, cycle, input };
}
async function run(
  test: (
    tx: Transaction,
    f: Awaited<ReturnType<typeof fixture>>,
  ) => Promise<void>,
) {
  await getDb()
    .transaction(async (tx) => {
      await test(tx, await fixture(tx));
      await tx.execute(sql`SET CONSTRAINTS ALL IMMEDIATE`);
      throw rollback;
    })
    .catch((e) => {
      if (e !== rollback) throw e;
    });
}
async function cleanup(f: Awaited<ReturnType<typeof fixture>>) {
  await getDb().delete(issues).where(eq(issues.teamId, f.team.id));
  await getDb().delete(cycles).where(eq(cycles.teamId, f.team.id));
  await getDb().delete(projects).where(eq(projects.teamId, f.team.id));
  await getDb().delete(statuses).where(eq(statuses.teamId, f.team.id));
  await getDb().delete(teamMembers).where(eq(teamMembers.teamId, f.team.id));
  await getDb().delete(teams).where(eq(teams.id, f.team.id));
  await getDb()
    .delete(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, f.workspace.id));
  await getDb().delete(workspaces).where(eq(workspaces.id, f.workspace.id));
  await getDb().delete(users).where(eq(users.id, f.actor.id));
}
describe.skipIf(!url)("classification PostgreSQL", () => {
  beforeAll(() => {
    if (!/test|e2e/i.test(new URL(url!).pathname))
      throw new Error("Disposable database required");
    vi.stubEnv("DATABASE_URL", url!);
  });
  afterAll(async () => {
    await closeDb();
    vi.unstubAllEnvs();
  });
  it("creates the hierarchy, estimates a Story under an Epic and rejects invalid parents", async () =>
    run(async (tx, f) => {
      const epic = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        workType: "epic",
        statusId: f.epic[0].id,
      });
      const story = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        parentId: epic.id,
        storyPoints: 5,
      });
      expect(epic.epicRollup).toMatchObject({ total: 0, progress: null, points: 0 });
    expect(story.workType).toBe("story");
      expect(story.storyPoints).toBe(5);
      const child = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        parentId: story.id,
      });
      expect(child.workType).toBe("subtask");
      await expect(
        createTaskTx(tx, f.actor.id, { ...f.input, parentId: child.id }),
      ).rejects.toThrow(/parent/i);
      await expect(
        updateTaskTx(tx, f.actor.id, story.id, {
          workType: "subtask",
          parentId: epic.id,
        }),
      ).rejects.toThrow();
      await expect(
        createTaskTx(tx, f.actor.id, { ...f.input, workType: "epic" }),
      ).rejects.toThrow(/status/i);
    }));
  it("keeps completion evidence when reparenting or reclassifying", async () =>
    run(async (tx, f) => {
      const epic = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        workType: "epic",
        statusId: f.epic[0].id,
      });
      const item = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        storyPoints: 5,
      });
      await updateTaskTx(tx, f.actor.id, item.id, {
        statusId: f.delivery[2].id,
      });
      const events = () =>
        tx
          .select()
          .from(reportingEvents)
          .where(eq(reportingEvents.entityId, item.id))
          .orderBy(reportingEvents.id);
      const before = (await events()).at(-1)!.data as Record<string, unknown>;
      await updateTaskTx(tx, f.actor.id, item.id, {
        parentId: epic.id,
        workType: "bug",
      });
      const after = (await events()).at(-1)!.data as Record<string, unknown>;
      expect(after.workType).toBe("bug");
      expect(after.completedAt).toEqual(before.completedAt);
      expect(after.completionStoryPoints).toBe(5);
    }));
  it("promotes surviving Subtasks and retains their inherited sprint memberships", async () =>
    run(async (tx, f) => {
      const parent = await createTaskTx(tx, f.actor.id, f.input);
      const child = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        parentId: parent.id,
      });
      await tx
        .insert(cycleIssues)
        .values({ issueId: parent.id, cycleId: f.cycle.id });
      await detachDeletedChildren(tx, [parent.id]);
      await tx.delete(issues).where(eq(issues.id, parent.id));
      const [promoted] = await tx
        .select()
        .from(issues)
        .where(eq(issues.id, child.id));
      expect(promoted).toMatchObject({ workType: "task", parentId: null });
      expect(
        await tx
          .select()
          .from(cycleIssues)
          .where(eq(cycleIssues.issueId, child.id)),
      ).toHaveLength(1);
    }));
  it("preserves work parents when WBS is reorganized and rejects partial work removal", async () =>
    run(async (tx, f) => {
      const epic = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        workType: "epic",
        statusId: f.epic[0].id,
      });
      const story = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        parentId: epic.id,
      });
      let schedule = await readSchedule(f.actor.id, f.project.id, tx);
      // Use the same transaction to exercise the read mapping; applying is tested in a committed fixture below.
      expect(schedule.plan.tasks.find((t) => t.id === story.id)?.parentId).toBe(
        epic.id,
      );
      await tx
        .update(projects)
        .set({ scheduleCalendar: { holidays: [] } })
        .where(eq(projects.id, f.project.id));
      await tx
        .update(issues)
        .set({ wbsParentId: null })
        .where(eq(issues.id, story.id));
      schedule = await readSchedule(f.actor.id, f.project.id, tx);
      expect(
        schedule.plan.tasks.find((t) => t.id === story.id)?.parentId,
      ).toBeNull();
      expect(
        (await tx.select().from(issues).where(eq(issues.id, story.id)))[0]
          .parentId,
      ).toBe(epic.id);
    }));
  it("keeps Epic statuses when replacing delivery workflow", async () =>
    run(async (tx, f) => {
      const epic = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        workType: "epic",
        statusId: f.epic[0].id,
      });
      await applyTemplateTx(tx, f.team.id, "enterprise-cr", {
        seedOpenTasks: true,
      });
      expect(
        (await tx.select().from(issues).where(eq(issues.id, epic.id)))[0]
          .statusId,
      ).toBe(f.epic[0].id);
      expect(
        await tx
          .select()
          .from(statuses)
          .where(
            and(
              eq(statuses.teamId, f.team.id),
              eq(statuses.workflowScope, "epic"),
            ),
          ),
      ).toHaveLength(4);
    }));

  it("moves work subtrees while preserving internal WBS dependencies", async () =>
    run(async (tx, f) => {
      await tx
        .update(projects)
        .set({ scheduleCalendar: { holidays: [] } })
        .where(eq(projects.id, f.project.id));
      const [destination] = await tx
        .insert(projects)
        .values({
          teamId: f.team.id,
          name: "Destination",
          leadId: f.actor.id,
          plannedStart: "2026-11-02",
          scheduleCalendar: { holidays: [] },
        })
        .returning();
      const epic = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        workType: "epic",
        statusId: f.epic[0].id,
      });
      const a = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        parentId: epic.id,
      });
      const b = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        parentId: epic.id,
      });
      await tx.insert(scheduleDependencies).values({
        projectId: f.project.id,
        predecessorId: a.id,
        successorId: b.id,
        type: "FS",
        lagMinutes: 0,
      });
      await updateTaskTx(tx, f.actor.id, epic.id, {
        projectId: destination.id,
      });
      const moved = await tx
        .select()
        .from(issues)
        .where(eq(issues.projectId, destination.id));
      expect(moved).toHaveLength(3);
      expect(moved.find((i) => i.id === a.id)?.parentId).toBe(epic.id);
      expect(
        await tx
          .select()
          .from(taskSchedules)
          .where(eq(taskSchedules.projectId, f.project.id)),
      ).toHaveLength(0);
      expect(
        await tx
          .select()
          .from(scheduleDependencies)
          .where(eq(scheduleDependencies.projectId, destination.id)),
      ).toMatchObject([{ predecessorId: a.id, successorId: b.id }]);
    }));
  it("keeps estimates, children and sprints through delivery-type changes", async () =>
    run(async (tx, f) => {
      const parent = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        workType: "story",
        storyPoints: 8,
      });
      const child = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        parentId: parent.id,
      });
      await tx
        .insert(cycleIssues)
        .values({ issueId: parent.id, cycleId: f.cycle.id });
      const converted = await updateTaskTx(tx, f.actor.id, parent.id, {
        workType: "bug",
      });
      expect(converted).toMatchObject({
        workType: "bug",
        storyPoints: 8,
        effectiveCycleIds: [f.cycle.id],
      });
      expect(
        (await tx.select().from(issues).where(eq(issues.id, child.id)))[0]
          .parentId,
      ).toBe(parent.id);
      await tx
        .update(teams)
        .set({ archived: true })
        .where(eq(teams.id, f.team.id));
      await expect(
        updateTaskTx(tx, f.actor.id, child.id, { title: "Blocked" }),
      ).rejects.toThrow(/archived/i);
    }));
  it("rejects invalid raw writes at the database boundary", async () =>
    run(async (tx, f) => {
      const epic = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        workType: "epic",
        statusId: f.epic[0].id,
      });
      const story = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        parentId: epic.id,
      });
      const child = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        parentId: story.id,
      });
      await expect(
        tx.transaction(async (sp) => {
          await sp
            .insert(cycleIssues)
            .values({ issueId: epic.id, cycleId: f.cycle.id });
        }),
      ).rejects.toThrow();
      await expect(
        tx.transaction(async (sp) => {
          await sp
            .update(issues)
            .set({ storyPoints: 3 })
            .where(eq(issues.id, child.id));
        }),
      ).rejects.toThrow();
      await expect(
        tx.transaction(async (sp) => {
          await sp.delete(issues).where(eq(issues.id, story.id));
          await sp.execute(sql`SET CONSTRAINTS ALL IMMEDIATE`);
        }),
      ).rejects.toThrow();
      await expect(
        tx.transaction(async (sp) => {
          await sp
            .update(issues)
            .set({ parentId: epic.id })
            .where(eq(issues.id, child.id));
          await sp.execute(sql`SET CONSTRAINTS ALL IMMEDIATE`);
        }),
      ).rejects.toThrow();
      await expect(
        tx.transaction(async (sp) => {
          await sp
            .update(statuses)
            .set({ name: "Renamed" })
            .where(eq(statuses.id, f.epic[0].id));
        }),
      ).rejects.toThrow();
    }));
  it("serializes a parent conversion racing with child attachment", async () => {
    const f = await getDb().transaction(async (tx) => {
      const f = await fixture(tx);
      const epic = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        workType: "epic",
        statusId: f.epic[0].id,
      });
      const item = await createTaskTx(tx, f.actor.id, f.input);
      return { ...f, root: epic, item };
    });
    try {
      const results = await Promise.allSettled([
        getDb().transaction((tx) =>
          updateTaskTx(tx, f.actor.id, f.root.id, {
            workType: "task",
            statusId: f.delivery[0].id,
          }),
        ),
        getDb().transaction((tx) =>
          updateTaskTx(tx, f.actor.id, f.item.id, { parentId: f.root.id }),
        ),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const [root] = await getDb()
        .select()
        .from(issues)
        .where(eq(issues.id, f.root.id));
      const [item] = await getDb()
        .select()
        .from(issues)
        .where(eq(issues.id, f.item.id));
      if (root.workType === "task") expect(item.parentId).toBeNull();
      else expect(item.parentId).toBe(root.id);
    } finally {
      await cleanup(f);
    }
  });
  it("previews, rejects stale inventory, preserves WBS/history and activates idempotently", async () => {
    const f = await getDb().transaction(async (tx) => {
      const f = await fixture(tx, false);
      const root = await createTaskTx(tx, f.actor.id, f.input);
      const child = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        parentId: root.id,
      });
      const deep = await createTaskTx(tx, f.actor.id, {
        ...f.input,
        parentId: child.id,
      });
      return { ...f, root, child, deep };
    });
    try {
      const previousEvents = await getDb()
        .select()
        .from(reportingEvents)
        .where(eq(reportingEvents.workspaceId, f.workspace.id))
        .orderBy(reportingEvents.id);
      const preview = await classificationPreview(f.actor.id, f.workspace.id);
      expect(preview.errors).toEqual([]);
      await getDb()
        .update(issues)
        .set({ title: "Changed" })
        .where(eq(issues.id, f.root.id));
      await expect(
        activateClassification(f.actor.id, f.workspace.id, preview.hash),
      ).rejects.toThrow(/changed/i);
      const beforeSchedule = await readSchedule(f.actor.id, f.project.id);
      const fresh = await classificationPreview(f.actor.id, f.workspace.id);
      await activateClassification(f.actor.id, f.workspace.id, fresh.hash);
      await activateClassification(f.actor.id, f.workspace.id, fresh.hash);
      const [deep] = await getDb()
        .select()
        .from(issues)
        .where(eq(issues.id, f.deep.id));
      expect(deep).toMatchObject({
        workType: "subtask",
        parentId: f.root.id,
        wbsParentId: f.child.id,
      });
      const schedule = await readSchedule(f.actor.id, f.project.id);
      expect(schedule.plan).toEqual(beforeSchedule.plan);
      const afterEvents = await getDb()
        .select()
        .from(reportingEvents)
        .where(eq(reportingEvents.workspaceId, f.workspace.id))
        .orderBy(reportingEvents.id);
      expect(afterEvents.slice(0, previousEvents.length)).toEqual(
        previousEvents,
      );
      await expect(
        applySchedule(
          f.actor.id,
          {
            ...schedule.plan,
            tasks: schedule.plan.tasks.filter((t) => t.id !== f.root.id),
          },
          schedule.revision,
          0,
          true,
        ),
      ).rejects.toThrow();
      await getDb()
        .update(teams)
        .set({ taskChecklistTemplate: ["Acceptance reviewed"] })
        .where(eq(teams.id, f.team.id));
      const draft = await readSchedule(f.actor.id, f.project.id);
      const applied = await applySchedule(
        f.actor.id,
        {
          ...draft.plan,
          tasks: [
            ...draft.plan.tasks,
            {
              ...draft.plan.tasks[0],
              id: crypto.randomUUID(),
              name: "Scheduled delivery task",
              parentId: f.deep.id,
              order: draft.plan.tasks.length,
              isNew: true,
              predecessors: [],
            },
          ],
        },
        draft.revision,
        0,
        true,
      );
      const scheduled = applied.plan.tasks.find(
        (t) => t.name === "Scheduled delivery task",
      )!;
      const [created] = await getDb()
        .select()
        .from(issues)
        .where(eq(issues.id, scheduled.id));
      expect(created).toMatchObject({
        workType: "task",
        parentId: null,
        wbsParentId: f.deep.id,
      });
      expect(
        await getDb()
          .select()
          .from(checklistItems)
          .where(eq(checklistItems.issueId, created.id)),
      ).toHaveLength(1);
    } finally {
      await cleanup(f);
    }
  });
  it("rejects cross-workspace parents, edits and sprint links", async () =>
    run(async (tx, f) => {
      const other = await fixture(tx);
      const parent = await createTaskTx(tx, f.actor.id, f.input);
      await expect(
        createTaskTx(tx, other.actor.id, {
          ...other.input,
          parentId: parent.id,
        }),
      ).rejects.toThrow(/parent/i);
      await expect(
        updateTaskTx(tx, other.actor.id, parent.id, { title: "Forbidden" }),
      ).rejects.toThrow(/access/i);
      await expect(
        tx.transaction(async (sp) => {
          await sp
            .insert(cycleIssues)
            .values({ issueId: parent.id, cycleId: other.cycle.id });
        }),
      ).rejects.toThrow();
    }));
});
