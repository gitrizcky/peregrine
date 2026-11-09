import "server-only";
import { assertWorkspaceWritable } from "./billing-account";
import { getDb } from "@peregrine/database";
import {
  issues,
  projects,
  teams,
  workspaceMembers,
  taskSchedules,
  scheduleDependencies,
  scheduleDrafts,
  statuses,
  workspaces,
} from "@peregrine/database/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  schedulePlan,
  validatePlan,
  workingCalendar,
  type SchedulePlan,
  type ScheduleSnapshot,
  type PrivateScheduleDraft,
  type ScheduleTask,
} from "@peregrine/scheduling";
import { ServiceError } from "./errors";
import { seedTaskChecklistTx } from "./workflow-templates";
type Db = ReturnType<typeof getDb>;
export type ScheduleTransaction = Parameters<
  Parameters<Db["transaction"]>[0]
>[0];
type Connection = Db | ScheduleTransaction;
const fail = (
  message: string,
  code = "INVALID_SCHEDULE",
  status = 400,
): never => {
  throw new ServiceError(status, code, message);
};
export async function scheduleAccess(
  actor: string,
  projectId: string,
  db: Connection = getDb(),
  edit = false,
) {
  const [row] = await db
    .select({ project: projects, archived: teams.archived, workspaceId: teams.workspaceId })
    .from(projects)
    .innerJoin(teams, eq(teams.id, projects.teamId))
    .innerJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.workspaceId, teams.workspaceId),
        eq(workspaceMembers.userId, actor),
      ),
    )
    .where(eq(projects.id, projectId));
  if (!row) fail("Project not found or access denied.", "ACCESS_DENIED", 403);
  if (edit && row.archived)
    fail("Archived teams cannot be edited.", "ARCHIVED");
  if (edit) await assertWorkspaceWritable(row.workspaceId, db);
  return row;
}
// Every project task mutation takes the team lock first, then project locks, then task locks.
// The team lock also protects task identifier allocation and prevents cross-project move deadlocks.
export async function lockScheduleTeam(
  tx: ScheduleTransaction,
  teamId: string,
) {
  await tx
    .select({ id: teams.id })
    .from(teams)
    .where(eq(teams.id, teamId))
    .for("update");
}
export function seedScheduleTask(
  issue: Pick<
    typeof issues.$inferSelect,
    "id" | "title" | "parentId" | "plannedStart" | "dueDate"
  > & { wbsParentId?: string | null },
  position: number,
  start: string | null,
  holidays: string[],
): ScheduleTask {
  const from = issue.plannedStart ?? issue.dueDate,
    to = issue.dueDate ?? issue.plannedStart;
  const calendar = workingCalendar(start ?? from ?? "2000-01-03", holidays);
  const duration =
    from && to
      ? Math.max(
          1,
          (calendar.offset(to + "T17:00") - calendar.offset(from + "T08:00")) /
            480,
        )
      : 1;
  return {
    id: issue.id,
    name: issue.title,
    parentId: issue.wbsParentId === undefined ? issue.parentId : issue.wbsParentId,
    order: position,
    mode: from ? "manual" : "auto",
    duration,
    manualStart: from ? from + "T08:00" : null,
    manualFinish: to ? to + (duration === 0 ? "T08:00" : "T17:00") : null,
    predecessors: [],
    isNew: false,
  };
}
export async function readSchedule(
  actor: string,
  projectId: string,
  db: Connection = getDb(),
): Promise<ScheduleSnapshot> {
  const { project, archived } = await scheduleAccess(actor, projectId, db);
  const [tasks, metadata, links] = await Promise.all([
    db
      .select()
      .from(issues)
      .where(eq(issues.projectId, projectId))
      .orderBy(issues.sequenceNumber),
    db
      .select()
      .from(taskSchedules)
      .where(eq(taskSchedules.projectId, projectId)),
    db
      .select()
      .from(scheduleDependencies)
      .where(eq(scheduleDependencies.projectId, projectId)),
  ]);
  const meta = new Map(metadata.map((t) => [t.issueId, t]));
  const calendar = project.scheduleCalendar ?? { holidays: [] };
  return {
    projectName: project.name,
    teamId: project.teamId,
    archived,
    targetDate: project.targetDate,
    revision: project.scheduleRevision,
    plan: {
      version: 1,
      projectId,
      start: project.plannedStart,
      calendar,
      tasks: tasks.map((task, i) => {
        const m = meta.get(task.id);
        const seeded = seedScheduleTask(
          { ...task, wbsParentId: project.scheduleCalendar || tasks.some(t => t.wbsParentId) ? task.wbsParentId : task.parentId },
          i,
          project.plannedStart,
          calendar.holidays,
        );
        return {
          ...seeded,
          ...(m
            ? {
                duration: m.durationMinutes / 480,
                order: m.position,
                mode: m.mode,
                manualStart: m.manualStart,
                manualFinish: m.manualFinish,
              }
            : {}),
          predecessors: links
            .filter((l) => l.successorId === task.id)
            .map((l) => ({
              taskId: l.predecessorId,
              type: l.type,
              lag: l.lagMinutes / 480,
            })),
        };
      }),
    },
  };
}
export async function readPrivateDraft(
  actor: string,
  projectId: string,
  db: Connection = getDb(),
): Promise<PrivateScheduleDraft | null> {
  await scheduleAccess(actor, projectId, db);
  const [row] = await db
    .select()
    .from(scheduleDrafts)
    .where(
      and(
        eq(scheduleDrafts.projectId, projectId),
        eq(scheduleDrafts.userId, actor),
      ),
    );
  return row
    ? {
        plan: row.plan,
        baseRevision: row.baseRevision,
        draftRevision: row.draftRevision,
      }
    : null;
}
function validateDraft(plan: SchedulePlan) {
  validatePlan(plan);
  if (plan.start) schedulePlan(plan);
}
export async function savePrivateDraft(
  actor: string,
  plan: SchedulePlan,
  baseRevision: number,
  expectedDraftRevision: number,
) {
  validateDraft(plan);
  return getDb().transaction(async (tx) => {
    const { project } = await scheduleAccess(actor, plan.projectId, tx, true);
    await lockScheduleTeam(tx, project.teamId);
    const [current] = await tx
      .select()
      .from(scheduleDrafts)
      .where(
        and(
          eq(scheduleDrafts.projectId, plan.projectId),
          eq(scheduleDrafts.userId, actor),
        ),
      )
      .for("update");
    if ((current?.draftRevision ?? 0) !== expectedDraftRevision)
      fail(
        "Your private draft changed in another tab. Export this draft before reloading.",
        "DRAFT_CONFLICT",
        409,
      );
    if (
      baseRevision > project.scheduleRevision ||
      (current && current.baseRevision !== baseRevision)
    )
      fail("Invalid draft revision. Reload the current schedule.");
    const draftRevision = expectedDraftRevision + 1;
    await tx
      .insert(scheduleDrafts)
      .values({
        projectId: plan.projectId,
        userId: actor,
        plan,
        baseRevision,
        draftRevision,
      })
      .onConflictDoUpdate({
        target: [scheduleDrafts.projectId, scheduleDrafts.userId],
        set: { plan, baseRevision, draftRevision, updatedAt: new Date() },
      });
    return { draftRevision };
  });
}
export async function discardPrivateDraft(
  actor: string,
  projectId: string,
  expected: number,
) {
  return getDb().transaction(async (tx) => {
    const { project } = await scheduleAccess(actor, projectId, tx, true);
    await lockScheduleTeam(tx, project.teamId);
    const [draft] = await tx
      .select()
      .from(scheduleDrafts)
      .where(
        and(
          eq(scheduleDrafts.projectId, projectId),
          eq(scheduleDrafts.userId, actor),
        ),
      )
      .for("update");
    if ((draft?.draftRevision ?? 0) !== expected)
      fail(
        "Your private draft changed in another tab. Reload before discarding.",
        "DRAFT_CONFLICT",
        409,
      );
    await tx
      .delete(scheduleDrafts)
      .where(
        and(
          eq(scheduleDrafts.projectId, projectId),
          eq(scheduleDrafts.userId, actor),
        ),
      );
  });
}
export async function persistSchedule(
  tx: ScheduleTransaction,
  plan: SchedulePlan,
) {
  const calculated = schedulePlan(plan);
  const scheduledById = new Map(calculated.tasks.map((t) => [t.id, t]));
  // Dependencies must be removed before replacing metadata because of the composite foreign keys.
  await tx
    .delete(scheduleDependencies)
    .where(eq(scheduleDependencies.projectId, plan.projectId));
  await tx
    .delete(taskSchedules)
    .where(eq(taskSchedules.projectId, plan.projectId));
  if (plan.tasks.length)
    await tx.insert(taskSchedules).values(
      plan.tasks.map((t) => ({
        issueId: t.id,
        projectId: plan.projectId,
        position: t.order,
        durationMinutes: Math.round(
          (t.mode === "manual" && !scheduledById.get(t.id)!.summary
            ? scheduledById.get(t.id)!.duration
            : t.duration) * 480,
        ),
        mode: t.mode,
        manualStart: t.manualStart,
        manualFinish: t.manualFinish,
      })),
    );
  const dependencies = plan.tasks.flatMap((t) =>
    t.predecessors.map((d) => ({
      projectId: plan.projectId,
      successorId: t.id,
      predecessorId: d.taskId,
      type: d.type,
      lagMinutes: Math.round(d.lag * 480),
    })),
  );
  if (dependencies.length)
    await tx.insert(scheduleDependencies).values(dependencies);
  for (const task of calculated.tasks)
    await tx
      .update(issues)
      .set({
        plannedStart: task.startDate.slice(0, 10),
        dueDate: task.finishDate.slice(0, 10),
      })
      .where(eq(issues.id, task.id));
  await tx
    .update(projects)
    .set({ scheduleRevision: sql`${projects.scheduleRevision}+1` })
    .where(eq(projects.id, plan.projectId));
  return calculated;
}
export async function applySchedule(
  actor: string,
  plan: SchedulePlan,
  baseRevision: number,
  expectedDraftRevision: number,
  acknowledgeWarnings: boolean,
) {
  validateDraft(plan);
  return getDb().transaction(async (tx) => {
    const access = await scheduleAccess(actor, plan.projectId, tx, true);
    await lockScheduleTeam(tx, access.project.teamId);
    const [project] = await tx
      .select()
      .from(projects)
      .where(eq(projects.id, plan.projectId))
      .for("update");
    if (project.targetDate && plan.start && plan.start > project.targetDate)
      fail("Project start must be on or before the committed target date.");
    if (project.scheduleRevision !== baseRevision)
      fail(
        "The project changed after this draft began. Export or compare your draft, then reload the current schedule.",
        "SCHEDULE_CONFLICT",
        409,
      );
    const [draft] = await tx
      .select()
      .from(scheduleDrafts)
      .where(
        and(
          eq(scheduleDrafts.projectId, plan.projectId),
          eq(scheduleDrafts.userId, actor),
        ),
      )
      .for("update");
    if ((draft?.draftRevision ?? 0) !== expectedDraftRevision)
      fail(
        "Your draft changed in another tab. Reload before applying.",
        "DRAFT_CONFLICT",
        409,
      );
    const calculated = schedulePlan(plan);
    if (calculated.warnings.length && !acknowledgeWarnings)
      fail("Acknowledge the scheduling warnings before applying.");
    const current = await tx
      .select()
      .from(issues)
      .where(eq(issues.projectId, plan.projectId));
    const existing = new Set(current.map((t) => t.id));
    for (const task of plan.tasks)
      if (!task.isNew && !existing.has(task.id))
        fail("A task is missing or belongs to another project.");
    const newTasks = plan.tasks.filter((t) => t.isNew);
    if (newTasks.some((t) => existing.has(t.id)))
      fail("A new task ID collides with an existing task.");
    const ids = plan.tasks.map((t) => t.id);
    if (ids.length) {
      const rows = await tx
        .select({ id: issues.id, projectId: issues.projectId })
        .from(issues)
        .where(inArray(issues.id, ids));
      if (rows.some((t) => t.projectId !== plan.projectId))
        fail("Cross-project task IDs cannot be used.");
    }
    const [workspace] = await tx.select().from(workspaces).innerJoin(teams, eq(teams.workspaceId, workspaces.id)).where(eq(teams.id, project.teamId));
    const classified = !!workspace.workspaces.classificationActivatedAt;
    const keep = new Set(ids),
      removed = current.filter((t) => !keep.has(t.id));
    if (classified && current.some(t => t.parentId && keep.has(t.id) !== keep.has(t.parentId)))
      fail("Remove the complete linked work subtree together, or detach work parents first.");
    // Do not silently break parent relationships to tasks outside this project's inventory.
    if (removed.length) {
      const children = await tx
        .select()
        .from(issues)
        .where(
          inArray(
            issues.parentId,
            removed.map((t) => t.id),
          ),
        );
      if (children.some((t) => t.projectId !== plan.projectId))
        fail(
          "A removed task has children outside this project. Detach them explicitly first.",
        );
      const removedIds = new Set(removed.map((t) => t.id));
      for (const task of removed) {
        if (task.wbsParentId && !removedIds.has(task.wbsParentId)) await tx.update(issues).set({ wbsParentId: null }).where(eq(issues.id, task.id));
        if (!classified && task.parentId && !removedIds.has(task.parentId))
          await tx
            .update(issues)
            .set({ parentId: null })
            .where(eq(issues.id, task.id));
      }
      await tx
        .update(issues)
        .set({ projectId: null })
        .where(
          inArray(
            issues.id,
            removed.map((t) => t.id),
          ),
        );
    }
    const mapping = new Map<string, string>();
    if (newTasks.length) {
      const [team] = await tx
        .select()
        .from(teams)
        .where(eq(teams.id, project.teamId));
      const teamStatuses = await tx
        .select()
        .from(statuses)
        .where(and(eq(statuses.teamId, team.id), eq(statuses.workflowScope, "delivery")))
        .orderBy(statuses.position);
      const status =
        teamStatuses.find((s) => s.type === "backlog") ?? teamStatuses[0];
      if (!status) fail("Create a task status for this team first.");
      for (const [i, task] of newTasks.entries()) {
        const [created] = await tx
          .insert(issues)
          .values({
            teamId: team.id,
            projectId: project.id,
            title: task.name,
            workType: classified ? "task" : null,
            statusId: status.id,
            priority: "No Priority",
            createdBy: actor,
            sequenceNumber: team.nextIssueNumber + i,
            identifier: `${team.identifier}-${team.nextIssueNumber + i}`,
          })
          .returning({ id: issues.id });
        mapping.set(task.id, created.id);
        if (classified) await seedTaskChecklistTx(tx, [created.id], team.taskChecklistTemplate);
      }
      await tx
        .update(teams)
        .set({ nextIssueNumber: team.nextIssueNumber + newTasks.length })
        .where(eq(teams.id, team.id));
    }
    const applied: SchedulePlan = {
      ...plan,
      tasks: plan.tasks.map((t) => ({
        ...t,
        id: mapping.get(t.id) ?? t.id,
        isNew: false,
        parentId: t.parentId ? (mapping.get(t.parentId) ?? t.parentId) : null,
        predecessors: t.predecessors.map((d) => ({
          ...d,
          taskId: mapping.get(d.taskId) ?? d.taskId,
        })),
      })),
    };
    for (const task of applied.tasks)
      await tx
        .update(issues)
        .set({ title: task.name, wbsParentId: task.parentId, ...(!classified ? { parentId: task.parentId } : {}) })
        .where(eq(issues.id, task.id));
    await tx
      .update(projects)
      .set({ plannedStart: plan.start, scheduleCalendar: plan.calendar })
      .where(eq(projects.id, plan.projectId));
    await persistSchedule(tx, applied);
    await tx
      .delete(scheduleDrafts)
      .where(
        and(
          eq(scheduleDrafts.projectId, plan.projectId),
          eq(scheduleDrafts.userId, actor),
        ),
      );
    return readSchedule(actor, plan.projectId, tx);
  });
}
// Reconcile canonical task mutations from every existing entry point.
export async function recalculateProjects(
  tx: ScheduleTransaction,
  actor: string,
  projectIds: (string | null | undefined)[],
) {
  for (const id of [
    ...new Set(projectIds.filter((id): id is string => !!id)),
  ].sort()) {
    const { project } = await scheduleAccess(actor, id, tx);
    if (!project.scheduleCalendar) continue;
    const snapshot = await readSchedule(actor, id, tx);
    await persistSchedule(tx, snapshot.plan);
  }
}

/** Move scheduling metadata independently of work parents, preserving internal dependency links. */
export async function moveScheduleRows(tx: ScheduleTransaction, ids: string[], projectId: string | null) {
  if (!ids.length) return;
  const metadata = await tx.select().from(taskSchedules).where(inArray(taskSchedules.issueId, ids));
  const links = await tx.select().from(scheduleDependencies).where(and(inArray(scheduleDependencies.successorId, ids), inArray(scheduleDependencies.predecessorId, ids)));
  await tx.delete(taskSchedules).where(inArray(taskSchedules.issueId, ids));
  await tx.update(issues).set({ projectId }).where(inArray(issues.id, ids));
  if (!projectId || !metadata.length) return;
  const [project] = await tx.select().from(projects).where(eq(projects.id, projectId));
  if (!project?.scheduleCalendar) return;
  const existing = await tx.select().from(taskSchedules).where(eq(taskSchedules.projectId, projectId));
  const start = Math.max(-1, ...existing.map(m => m.position)) + 1;
  await tx.insert(taskSchedules).values(metadata.sort((a,b) => a.position-b.position).map((m,i) => ({ ...m, projectId, position: start+i })));
  const movedIds = new Set(metadata.map(m => m.issueId));
  const internal = links.filter(l => movedIds.has(l.successorId) && movedIds.has(l.predecessorId));
  if (internal.length) await tx.insert(scheduleDependencies).values(internal.map(l => ({ ...l, projectId })));
}
