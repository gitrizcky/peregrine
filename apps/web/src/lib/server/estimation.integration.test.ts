import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { closeDb, getDb } from "@peregrine/database";
import {
  cycles,
  issues,
  reportingEvents,
  sprintCapacities,
  statuses,
  teamMembers,
  teams,
  users,
  workspaceMembers,
  workspaces, billingAccounts } from "@peregrine/database/schema";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { canManageEstimation, jobRoleSchema, type JobRole } from "@peregrine/types";
import {
  copySprintCapacities,
  setCapacityTx,
  setJobRoleTx,
  setJobTitleTx,
} from "./estimation";
import { createTaskTx, updateTaskTx, type Transaction } from "./tasks";
import { importClickUp } from "./clickup-import";

const url = process.env.ESTIMATION_TEST_DATABASE_URL;
const rollback = new Error("rollback fixture");

async function fixture(tx: Transaction) {
  const roles: Array<JobRole | null> = [null, ...jobRoleSchema.options, null];
  const people = await tx
    .insert(users)
    .values(
      roles.map((role, i) => ({
        name: role ?? "No role",
        email: `estimate-${crypto.randomUUID()}-${i}@test.invalid`,
      })),
    )
    .returning();
  const [workspace] = await tx
    .insert(workspaces)
    .values({
      name: "Estimation test",
      slug: `estimate-${crypto.randomUUID()}`,
      createdBy: people[0].id, billingAccountId: (await tx.insert(billingAccounts).values({ ownerId: people[0].id }).returning())[0].id,
    })
    .returning();
  await tx.insert(workspaceMembers).values(
    people.map((person, i) => ({
      workspaceId: workspace.id,
      userId: person.id,
      role: i === 0 ? ("Admin" as const) : ("Member" as const),
      jobRole: roles[i],
    })),
  );
  const [team] = await tx
    .insert(teams)
    .values({ workspaceId: workspace.id, name: "Delivery", identifier: "EST" })
    .returning();
  await tx
    .insert(teamMembers)
    .values(people.map((person) => ({ teamId: team.id, userId: person.id })));
  const workflow = await tx
    .insert(statuses)
    .values(
      (["backlog", "started", "completed", "cancelled"] as const).map(
        (type, position) => ({
          teamId: team.id,
          name: type,
          type,
          color: "#888888",
          position,
        }),
      ),
    )
    .returning();
  const [admin, pm, architect, lead, qaLead, developer, qa, member] = people;
  const input = {
    teamId: team.id,
    title: "Estimated task",
    statusId: workflow[0].id,
    priority: "Medium" as const,
    assigneeIds: [lead.id, developer.id],
    storyPoints: 8,
    storyPointAllocations: { [lead.id]: 5, [developer.id]: 3 },
  };
  return {
    workspace,
    team,
    workflow,
    people,
    admin,
    pm,
    architect,
    lead,
    developer,
    qaLead,
    qa,
    member,
    input,
  };
}
type Fixture = Awaited<ReturnType<typeof fixture>>;
async function run(test: (tx: Transaction, f: Fixture) => Promise<void>) {
  await getDb()
    .transaction(async (tx) => {
      await test(tx, await fixture(tx));
      throw rollback;
    })
    .catch((error) => {
      if (error !== rollback) throw error;
    });
}

describe.skipIf(!url)("PostgreSQL story points and capacity", () => {
  beforeAll(() => {
    if (!/test|e2e/.test(new URL(url!).pathname))
      throw new Error("Estimation tests require a disposable test database.");
    vi.stubEnv("DATABASE_URL", url!);
  });
  afterAll(async () => {
    if (url) await closeDb();
    vi.unstubAllEnvs();
  });

  it("enforces the job-role matrix on task mutations", () =>
    run(async (tx, f) => {
      for (const person of [f.pm, f.architect, f.lead])
        expect((await createTaskTx(tx, person.id, f.input)).storyPoints).toBe(
          8,
        );
      for (const person of [f.admin, f.developer, f.qaLead, f.qa, f.member])
        await expect(
          createTaskTx(tx, person.id, f.input),
        ).rejects.toMatchObject({ status: 403 });
      const task = await createTaskTx(tx, f.pm.id, f.input);
      for (const person of [f.admin, f.developer, f.qaLead, f.qa, f.member])
        await expect(
          updateTaskTx(tx, person.id, task.id, { storyPointAllocations: {} }),
        ).rejects.toMatchObject({ status: 403 });
      expect(
        (
          await updateTaskTx(tx, f.developer.id, task.id, {
            title: "Ordinary edit",
          })
        ).storyPoints,
      ).toBe(8);
    }));

  it("allows gaps, rejects invalid shares atomically, and preserves omitted old-client fields", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.pm.id, {
        ...f.input,
        storyPointAllocations: { [f.lead.id]: 2 },
      });
      await expect(
        updateTaskTx(tx, f.pm.id, task.id, { storyPoints: 1 }),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        updateTaskTx(tx, f.pm.id, task.id, {
          storyPointAllocations: { [f.qa.id]: 1 },
        }),
      ).rejects.toMatchObject({ status: 400 });
      const saved = await updateTaskTx(tx, f.developer.id, task.id, {
        title: "Older client",
      });
      expect(saved.storyPoints).toBe(8);
      expect(saved.storyPointAllocations).toEqual({ [f.lead.id]: 2 });
      await expect(
        updateTaskTx(tx, f.pm.id, task.id, { storyPoints: 0.5 }),
      ).rejects.toThrow();
    }));

  it("requires assignee and team membership as well as an eligible role", () =>
    run(async (tx, f) => {
      await expect(
        createTaskTx(tx, f.pm.id, { ...f.input, assigneeIds: [f.lead.id] }),
      ).rejects.toMatchObject({ status: 400 });
      await tx
        .delete(teamMembers)
        .where(
          and(
            eq(teamMembers.teamId, f.team.id),
            eq(teamMembers.userId, f.developer.id),
          ),
        );
      await expect(createTaskTx(tx, f.pm.id, f.input)).rejects.toMatchObject({
        status: 400,
      });
    }));

  it("releases removed assignee allocations without redistributing them", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.pm.id, f.input);
      const saved = await updateTaskTx(tx, f.developer.id, task.id, {
        assigneeIds: [f.developer.id],
      });
      expect(saved.storyPoints).toBe(8);
      expect(saved.storyPointAllocations).toEqual({ [f.developer.id]: 3 });
    }));

  it("only permits parent estimates and requires clearing before reparenting", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.pm.id, f.input);
      const parent = await createTaskTx(tx, f.developer.id, {
        teamId: f.team.id,
        title: "Parent",
        priority: "Low",
        statusId: f.workflow[0].id,
      });
      await expect(
        updateTaskTx(tx, f.pm.id, task.id, { parentId: parent.id }),
      ).rejects.toMatchObject({ code: "PARENT_ESTIMATE" });
      await expect(
        createTaskTx(tx, f.pm.id, { ...f.input, parentId: parent.id }),
      ).rejects.toMatchObject({ code: "PARENT_ESTIMATE" });
      await updateTaskTx(tx, f.pm.id, task.id, {
        storyPoints: null,
        storyPointAllocations: {},
      });
      expect(
        (
          await updateTaskTx(tx, f.developer.id, task.id, {
            parentId: parent.id,
          })
        ).parentId,
      ).toBe(parent.id);
    }));

  it("lets admins set descriptive job titles that never grant estimation rights", () =>
    run(async (tx, f) => {
      await expect(setJobTitleTx(tx, f.pm.id, f.workspace.id, f.developer.id, "Recruiter")).rejects.toMatchObject({ status: 403 });
      await setJobTitleTx(tx, f.admin.id, f.workspace.id, f.developer.id, "  Recruiter ");
      await setJobTitleTx(tx, f.admin.id, f.workspace.id, f.admin.id, "Project Manager");
      const members = await tx.select().from(workspaceMembers).where(eq(workspaceMembers.workspaceId, f.workspace.id));
      const byUser = new Map(members.map((member) => [member.userId, member]));
      expect(byUser.get(f.developer.id)).toMatchObject({ jobTitle: "Recruiter", jobRole: "Developer" });
      // A title that merely reads "Project Manager" leaves the permission-bearing role untouched.
      expect(byUser.get(f.admin.id)).toMatchObject({ jobTitle: "Project Manager", jobRole: null });
      expect(canManageEstimation(byUser.get(f.admin.id)!.jobRole)).toBe(false);
      await setJobTitleTx(tx, f.admin.id, f.workspace.id, f.developer.id, "   ");
      const [cleared] = await tx.select().from(workspaceMembers).where(and(eq(workspaceMembers.workspaceId, f.workspace.id), eq(workspaceMembers.userId, f.developer.id)));
      expect(cleared.jobTitle).toBeNull();
      await expect(setJobTitleTx(tx, f.admin.id, f.workspace.id, f.developer.id, "x".repeat(81))).rejects.toThrow();
    }));

  it("lets workspace admins assign roles without giving admins estimation rights", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.pm.id, f.input);
      await expect(
        setJobRoleTx(tx, f.pm.id, f.workspace.id, f.developer.id, "QA"),
      ).rejects.toMatchObject({ status: 403 });
      await setJobRoleTx(tx, f.admin.id, f.workspace.id, f.developer.id, "QA");
      const [saved] = await tx
        .select()
        .from(issues)
        .where(eq(issues.id, task.id));
      expect(saved.storyPointAllocations).toEqual({ [f.lead.id]: 5 });
      const events = await tx
        .select()
        .from(reportingEvents)
        .where(eq(reportingEvents.entityId, task.id))
        .orderBy(desc(reportingEvents.id));
      expect(events[0].data.storyPointAllocations).toEqual({ [f.lead.id]: 5 });
      expect(
        events.some(
          (event) =>
            (event.data.storyPointAllocations as Record<string, number>)?.[
              f.developer.id
            ] === 3,
        ),
      ).toBe(true);
      await setJobRoleTx(
        tx,
        f.admin.id,
        f.workspace.id,
        f.admin.id,
        "Project Manager",
      );
      await expect(
        createTaskTx(tx, f.admin.id, { ...f.input, storyPointAllocations: {} }),
      ).resolves.toMatchObject({ storyPoints: 8 });
    }));

  it("captures estimates at completion, preserves them through re-estimation, and records reopening", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.pm.id, f.input);
      await updateTaskTx(tx, f.developer.id, task.id, {
        statusId: f.workflow[2].id,
      });
      await updateTaskTx(tx, f.pm.id, task.id, { storyPoints: 13 });
      const latest = async () =>
        (
          await tx
            .select()
            .from(reportingEvents)
            .where(eq(reportingEvents.entityId, task.id))
            .orderBy(desc(reportingEvents.id))
            .limit(1)
        )[0].data;
      expect(await latest()).toMatchObject({
        storyPoints: 13,
        completionStoryPoints: 8,
        completionPointAllocations: f.input.storyPointAllocations,
      });
      await updateTaskTx(tx, f.developer.id, task.id, {
        statusId: f.workflow[1].id,
      });
      expect(await latest()).toMatchObject({
        completionStoryPoints: null,
        completionPointAllocations: null,
      });
      await updateTaskTx(tx, f.developer.id, task.id, {
        statusId: f.workflow[2].id,
      });
      expect(await latest()).toMatchObject({ completionStoryPoints: 13 });
    }));

  it("copies defaults into new sprints and preserves existing capacity on default changes", () =>
    run(async (tx, f) => {
      await setCapacityTx(tx, f.pm.id, {
        teamId: f.team.id,
        userId: f.developer.id,
        capacity: 12,
      });
      const [cycle] = await tx
        .insert(cycles)
        .values({
          teamId: f.team.id,
          name: "Sprint",
          startsAt: "2026-11-01",
          endsAt: "2026-11-14",
        })
        .returning();
      await copySprintCapacities(tx, f.team.id, cycle.id);
      await setCapacityTx(tx, f.lead.id, {
        teamId: f.team.id,
        userId: f.developer.id,
        capacity: 20,
      });
      const saved = async () =>
        (
          await tx
            .select()
            .from(sprintCapacities)
            .where(
              and(
                eq(sprintCapacities.cycleId, cycle.id),
                eq(sprintCapacities.userId, f.developer.id),
              ),
            )
        )[0];
      expect((await saved()).capacity).toBe(12);
      await setCapacityTx(tx, f.pm.id, {
        teamId: f.team.id,
        userId: f.developer.id,
        cycleId: cycle.id,
        capacity: 0,
      });
      expect((await saved()).capacity).toBe(0);
      await setCapacityTx(tx, f.pm.id, {
        teamId: f.team.id,
        userId: f.developer.id,
        cycleId: cycle.id,
        capacity: null,
      });
      expect((await saved()).capacity).toBeNull();
      const events = await tx
        .select()
        .from(reportingEvents)
        .where(eq(reportingEvents.entityId, cycle.id));
      expect(
        events.filter((event) => event.entityType === "sprint_capacity").length,
      ).toBeGreaterThan(1);
      await expect(
        setCapacityTx(tx, f.admin.id, {
          teamId: f.team.id,
          userId: f.developer.id,
          capacity: 1,
        }),
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        setCapacityTx(tx, f.pm.id, {
          teamId: f.team.id,
          userId: f.qa.id,
          capacity: 1,
        }),
      ).rejects.toMatchObject({ status: 400 });
    }));

  it("denies access across workspaces and validates sprint ownership", () =>
    run(async (tx, f) => {
      const [outsider] = await tx
        .insert(users)
        .values({
          name: "Outsider",
          email: `${crypto.randomUUID()}@test.invalid`,
        })
        .returning();
      await expect(
        createTaskTx(tx, outsider.id, f.input),
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        setJobRoleTx(tx, outsider.id, f.workspace.id, f.developer.id, "QA"),
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        setCapacityTx(tx, outsider.id, {
          teamId: f.team.id,
          userId: f.developer.id,
          capacity: 1,
        }),
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        setCapacityTx(tx, f.pm.id, {
          teamId: f.team.id,
          userId: f.developer.id,
          capacity: 1,
          cycleId: crypto.randomUUID(),
        }),
      ).rejects.toMatchObject({ status: 404 });
    }));

  it("allows imports and task updates concurrently without losing estimates or deadlocking", async () => {
    const db = getDb();
    const f = await db.transaction((tx) => fixture(tx));
    try {
      const task = await db.transaction((tx) =>
        createTaskTx(tx, f.pm.id, f.input),
      );
      const results = await Promise.allSettled([
        importClickUp(
          f.admin.id,
          {
            teamId: f.team.id,
            csv: "Task ID,Task Name,Status\nconcurrent-import,Imported concurrently,backlog",
            statusMap: { backlog: f.workflow[0].id },
          },
          false,
        ),
        ...Array.from({ length: 3 }, (_, index) =>
          db.transaction(async (tx) => {
            await tx.execute(sql`SET LOCAL lock_timeout = '3s'`);
            return updateTaskTx(tx, f.developer.id, task.id, {
              description: `Concurrent edit ${index}`,
            });
          }),
        ),
      ]);
      expect(results.filter((result) => result.status === "rejected")).toEqual(
        [],
      );
      const saved = await db
        .select()
        .from(issues)
        .where(eq(issues.teamId, f.team.id));
      expect(saved).toHaveLength(2);
      expect(saved.find((row) => row.id === task.id)).toMatchObject({
        storyPoints: 8,
        storyPointAllocations: f.input.storyPointAllocations,
      });
    } finally {
      await db.transaction(async (tx) => {
        await tx.delete(issues).where(eq(issues.teamId, f.team.id));
        await tx.delete(statuses).where(eq(statuses.teamId, f.team.id));
        await tx.delete(teamMembers).where(eq(teamMembers.teamId, f.team.id));
        await tx.delete(teams).where(eq(teams.id, f.team.id));
        await tx
          .delete(workspaceMembers)
          .where(eq(workspaceMembers.workspaceId, f.workspace.id));
        await tx.delete(workspaces).where(eq(workspaces.id, f.workspace.id));
        await tx.delete(users).where(
          inArray(
            users.id,
            f.people.map((person) => person.id),
          ),
        );
        await tx
          .delete(reportingEvents)
          .where(eq(reportingEvents.workspaceId, f.workspace.id));
      });
    }
  });

  it("enforces allocation totals in the database even for direct SQL", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.pm.id, f.input);
      await expect(
        tx.transaction((nested) =>
          nested.execute(
            sql`update peregrine.issues set story_points=1 where id=${task.id}`,
          ),
        ),
      ).rejects.toThrow();
      const [saved] = await tx
        .select()
        .from(issues)
        .where(eq(issues.id, task.id));
      expect(saved.storyPoints).toBe(8);
    }));
});
