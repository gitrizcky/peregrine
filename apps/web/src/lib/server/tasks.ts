import "server-only";
import { validateWork } from "./work-hierarchy";
import { isDeliveryWork, epicRollup } from "@peregrine/types";
import { getDb } from "@peregrine/database";
import {
  issues,
  teams,
  workspaceMembers,
  statuses,
  labels,
  projects,
  comments,
  commentMentions,
  taskSchedules,
  cycleIssues,
} from "@peregrine/database/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  idSchema,
  taskCreateSchema,
  taskPatchSchema,
  commentCreateSchema,
  type TaskCreate,
  type TaskPatch,
} from "@peregrine/types/tasks";
import { ServiceError } from "./errors";
import { assertWorkspaceWritable } from "./billing-account";
import { DESCRIPTION_MAX_LENGTH, sanitizeDescriptionHtml } from "@/lib/rich-text/sanitize";
import { lockScheduleTeam, recalculateProjects, seedScheduleTask, moveScheduleRows } from "./scheduling";
import { lockEstimationWorkspace, taskEstimation } from "./estimation";
import { seedTaskChecklistTx } from "./workflow-templates";
import { excerpt, notifyTx, statusName, type NotificationCandidate } from "./notifications";
type Db = ReturnType<typeof getDb>;
export type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Connection = Db | Transaction;
/**
 * "write" (the default, so new callers fail safe) also requires the workspace to be within its billing plan's
 * workspace quota; over-quota workspaces stay readable. Pass "read" only for calls that change nothing.
 */
export type AccessMode = "read" | "write";
export async function workspaceAccess(
  actor: string,
  workspaceId: string,
  db: Connection = getDb(),
  mode: AccessMode = "write",
) {
  const [member] = await db
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, actor),
      ),
    );
  if (!member)
    throw new ServiceError(403, "ACCESS_DENIED", "Workspace access denied.");
  if (mode === "write") await assertWorkspaceWritable(workspaceId, db);
  return member;
}
export async function teamAccess(
  actor: string,
  teamId: string,
  db: Connection = getDb(),
  mode: AccessMode = "write",
) {
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
  if (!team) throw new ServiceError(404, "NOT_FOUND", "Team not found.");
  await workspaceAccess(actor, team.workspaceId, db, mode);
  return team;
}
export async function taskAccess(
  actor: string,
  issueId: string,
  db: Connection = getDb(),
  mode: AccessMode = "write",
) {
  if (!idSchema.safeParse(issueId).success) throw new ServiceError(400, "INVALID_ID", "Wait until this item is saved before editing it.");
  const [issue] = await db.select().from(issues).where(eq(issues.id, issueId));
  if (!issue) throw new ServiceError(404, "NOT_FOUND", "Task not found.");
  await teamAccess(actor, issue.teamId, db, mode);
  return issue;
}
export function serializeTask(issue: typeof issues.$inferSelect) {
  const assignees = issue.assigneeIds.length
    ? issue.assigneeIds
    : issue.assigneeId
      ? [issue.assigneeId]
      : [];
  return {
    ...issue,
    assigneeIds: assignees,
    assigneeId: assignees[0] ?? null,
    createdAt: issue.createdAt.toISOString(),
  };
}
async function serializeWorkTask(tx: Transaction, item: typeof issues.$inferSelect) {
  const links = await tx.select().from(cycleIssues).where(eq(cycleIssues.issueId, item.workType === "subtask" ? item.parentId! : item.id));
  const children = item.workType === "epic" ? await tx.select().from(issues).where(eq(issues.parentId, item.id)) : [];
  const workflow = item.workType === "epic" ? await tx.select().from(statuses).where(eq(statuses.teamId, item.teamId)) : [];
  return { ...serializeTask(item), effectiveCycleIds: links.map(l => l.cycleId), ...(item.workType === "epic" ? { epicRollup: epicRollup(item.id, children, workflow) } : {}) };
}
function assignees(patch: TaskPatch | TaskCreate) {
  if (patch.assigneeIds !== undefined) {
    const ids = [...new Set(patch.assigneeIds)];
    return { assigneeIds: ids, assigneeId: ids[0] ?? null };
  }
  if (patch.assigneeId !== undefined)
    return {
      assigneeId: patch.assigneeId,
      assigneeIds: patch.assigneeId ? [patch.assigneeId] : [],
    };
  return {};
}
async function validateReferences(
  tx: Transaction,
  actor: string,
  teamId: string,
  patch: TaskPatch | TaskCreate,
  current?: typeof issues.$inferSelect,
) {
  const team = await teamAccess(actor, teamId, tx);
  if (team.archived)
    throw new ServiceError(400, "ARCHIVED", "Archived teams cannot be edited.");
  const invalid = () => {
    throw new ServiceError(
      400,
      "INVALID_REFERENCE",
      "A selected value does not belong to this team or workspace.",
    );
  };
  if (patch.statusId) {
    const [status] = await tx
      .select()
      .from(statuses)
      .where(and(eq(statuses.id, patch.statusId), eq(statuses.teamId, teamId)));
    if (!status) invalid();
  }
  if (patch.projectId) {
    const [project] = await tx
      .select()
      .from(projects)
      .where(
        and(eq(projects.id, patch.projectId), eq(projects.teamId, teamId)),
      );
    if (!project) invalid();
  }
  if (patch.labelIds?.length) {
    const rows = await tx
      .select()
      .from(labels)
      .where(
        and(eq(labels.teamId, teamId), inArray(labels.id, patch.labelIds)),
      );
    if (rows.length !== new Set(patch.labelIds).size) invalid();
  }
  const ids = assignees(patch).assigneeIds;
  if (ids?.length) {
    const members = await tx
      .select()
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, team.workspaceId),
          inArray(workspaceMembers.userId, ids),
        ),
      );
    if (members.length !== ids.length) invalid();
  }
  if (patch.parentId) {
    const [parent] = await tx
      .select()
      .from(issues)
      .where(eq(issues.id, patch.parentId));
    if (!parent || parent.teamId !== teamId || parent.id === current?.id)
      invalid();
    const ancestors = new Set(current ? [current.id] : []);
    let ancestor: typeof parent | undefined = parent;
    while (ancestor) {
      if (ancestors.has(ancestor.id)) invalid();
      ancestors.add(ancestor.id);
      if (!ancestor.parentId) break;
      const [next] = await tx.select().from(issues).where(eq(issues.id, ancestor.parentId));
      ancestor = next;
    }
    if (parent.projectId !== (patch.projectId === undefined ? current?.projectId ?? null : patch.projectId))
      throw new ServiceError(400, "INVALID_PARENT", "Parent and child must belong to the same project. Detach the parent before moving this task.");
  }
  const start =
    patch.plannedStart === undefined
      ? current?.plannedStart
      : patch.plannedStart;
  const end = patch.dueDate === undefined ? current?.dueDate : patch.dueDate;
  if (start && end && start > end)
    throw new ServiceError(
      400,
      "INVALID_DATES",
      "Start date must be on or before due date.",
    );
}
/** Descriptions are stored as HTML, so sanitize every write. Sanitizing can grow the text (it adds link attributes), so the cap is re-checked after. */
function withSanitizedDescription<T extends { description?: string }>(input: T): T {
  if (input.description === undefined) return input;
  const description = sanitizeDescriptionHtml(input.description);
  if (description.length > DESCRIPTION_MAX_LENGTH) throw new ServiceError(400, "DESCRIPTION_TOO_LONG", "Description is too long after formatting. Shorten it and try again.");
  return { ...input, description };
}
export async function createTaskTx(
  tx: Transaction,
  actor: string,
  input: TaskCreate,
  options: { recalculate?: boolean; seedChecklist?: boolean; notify?: boolean } = {},
) {
  const data = withSanitizedDescription(taskCreateSchema.parse(input));
  const accessTeam = await teamAccess(actor, data.teamId, tx);
  await lockEstimationWorkspace(tx, accessTeam.workspaceId);
  await lockScheduleTeam(tx, data.teamId);
  await validateWork(tx, data.teamId, data);
  await validateReferences(tx, actor, data.teamId, data);
  const estimation = await taskEstimation(tx, actor, data.teamId, data);
  const [team] = await tx
    .select()
    .from(teams)
    .where(eq(teams.id, data.teamId))
    .for("update");
  await tx
    .update(teams)
    .set({ nextIssueNumber: team.nextIssueNumber + 1 })
    .where(eq(teams.id, team.id));
  const [issue] = await tx
    .insert(issues)
    .values({
      ...data,
      ...assignees(data),
      ...estimation,
      wbsParentId: data.workType ? null : data.parentId,
      sequenceNumber: team.nextIssueNumber,
      identifier: `${team.identifier}-${team.nextIssueNumber}`,
      createdBy: actor,
    })
    .returning();
  if (options.notify !== false)
    await notifyTx(tx, actor, serializeTask(issue).assigneeIds.map((userId) => ({ userId, issueId: issue.id, kind: "assignment" as const })));
  if (options.seedChecklist !== false && isDeliveryWork(issue)) await seedTaskChecklistTx(tx, [issue.id], team.taskChecklistTemplate);
  if(options.recalculate!==false) await recalculateProjects(tx, actor, [issue.projectId]);
  const [persisted] = await tx.select().from(issues).where(eq(issues.id,issue.id));
  return serializeWorkTask(tx, persisted);
}
export async function updateTaskTx(
  tx: Transaction,
  actor: string,
  id: string,
  input: TaskPatch,
  options: { recalculate?: boolean; notify?: boolean } = {},
) {
  const patch = withSanitizedDescription(taskPatchSchema.parse(input));
  const accessible = await taskAccess(actor, id, tx);
  const [accessTeam] = await tx.select().from(teams).where(eq(teams.id, accessible.teamId));
  await lockEstimationWorkspace(tx, accessTeam.workspaceId);
  await lockScheduleTeam(tx, accessible.teamId);
  const [current] = await tx
    .select()
    .from(issues)
    .where(eq(issues.id, id))
    .for("update");
  await validateWork(tx, current.teamId, patch, current);
  await validateReferences(tx, actor, current.teamId, patch, current);
  const estimation = await taskEstimation(tx, actor, current.teamId, patch, current);
  if (patch.projectId !== undefined && patch.projectId !== current.projectId) {
    if (current.parentId && patch.parentId !== null) {
      const [parent] = await tx.select().from(issues).where(eq(issues.id,current.parentId));
      if (parent && parent.projectId !== patch.projectId) throw new ServiceError(400,"INVALID_PARENT","Detach this task from its parent before moving it to another project.");
    }
    const descendants = new Set<string>([id]);
    let frontier = [id];
    while (frontier.length) {
      const children = await tx.select({id:issues.id,teamId:issues.teamId,projectId:issues.projectId}).from(issues).where(inArray(issues.parentId,frontier));
      if(children.some(child=>child.teamId!==current.teamId||child.projectId!==current.projectId)) throw new ServiceError(400,"INVALID_HIERARCHY","This subtree has children outside its project. Detach them explicitly before moving it.");
      frontier = children.map(t=>t.id).filter(child=>!descendants.has(child));
      frontier.forEach(child=>descendants.add(child));
    }
    await moveScheduleRows(tx, [...descendants], patch.projectId);
    const childIds = [...descendants].filter(child=>child!==id);
    if (childIds.length) await tx.update(issues).set({projectId:patch.projectId}).where(inArray(issues.id,childIds));
  }
  if ((patch.plannedStart !== undefined || patch.dueDate !== undefined) && current.projectId) {
    const [project] = await tx.select().from(projects).where(eq(projects.id,current.projectId));
    if (project.scheduleCalendar) {
      const [child] = await tx.select({id:issues.id}).from(issues).where(eq(issues.wbsParentId,id)).limit(1);
      if (child) throw new ServiceError(400,"SUMMARY_DATES","Summary dates are calculated from children. Edit the child tasks instead.");
      const [metadata] = await tx.select().from(taskSchedules).where(eq(taskSchedules.issueId,id));
      if (metadata) {
        const seeded = seedScheduleTask({...current,...patch},metadata.position,project.plannedStart,project.scheduleCalendar.holidays);
        await tx.update(taskSchedules).set({mode:seeded.mode,manualStart:seeded.manualStart,manualFinish:seeded.manualFinish,durationMinutes:Math.round(seeded.duration*480)}).where(eq(taskSchedules.issueId,id));
      }
    }
  }
  const [issue] = await tx
    .update(issues)
    .set({ ...patch, ...(!current.workType && patch.parentId !== undefined ? { wbsParentId: patch.parentId } : {}), ...assignees(patch), ...estimation })
    .where(eq(issues.id, id))
    .returning();
  if (patch.projectId !== undefined) await tx.execute(sql`UPDATE peregrine.issues i SET wbs_parent_id = NULL WHERE i.team_id=${current.teamId} AND i.wbs_parent_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM peregrine.issues p WHERE p.id=i.wbs_parent_id AND p.project_id IS NOT DISTINCT FROM i.project_id)`);
  if(options.recalculate!==false && ["title","parentId","projectId","plannedStart","dueDate"].some(key=>key in patch)) await recalculateProjects(tx, actor, [current.projectId, issue.projectId]);
  if (options.notify !== false) {
    const before = new Set(serializeTask(current).assigneeIds);
    const after = serializeTask(issue).assigneeIds;
    const added = after.filter((userId) => !before.has(userId));
    const candidates: NotificationCandidate[] = added.map((userId) => ({ userId, issueId: id, kind: "assignment" }));
    if (issue.statusId !== current.statusId) {
      const detail = await statusName(tx, issue.statusId);
      for (const userId of after) if (!added.includes(userId)) candidates.push({ userId, issueId: id, kind: "status_change", detail });
    }
    await notifyTx(tx, actor, candidates);
  }
  const [persisted] = await tx.select().from(issues).where(eq(issues.id,id));
  return serializeWorkTask(tx, persisted);
}
export async function commentTx(
  tx: Transaction,
  actor: string,
  issueId: string,
  input: unknown,
) {
  const data = commentCreateSchema.parse(input);
  const task = await taskAccess(actor, issueId, tx);
  const team = await teamAccess(actor, task.teamId, tx, "read");
  const ids = [...new Set(data.mentionUserIds)];
  if (ids.length) {
    const members = await tx
      .select()
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, team.workspaceId),
          inArray(workspaceMembers.userId, ids),
        ),
      );
    if (members.length !== ids.length)
      throw new ServiceError(
        400,
        "INVALID_MENTION",
        "Mentioned users must belong to this workspace.",
      );
  }
  const [comment] = await tx
    .insert(comments)
    .values({ issueId, userId: actor, body: data.body })
    .returning();
  if (ids.length) {
    await tx
      .insert(commentMentions)
      .values(ids.map((userId) => ({ commentId: comment.id, userId })));
    await notifyTx(tx, actor, ids.map((userId) => ({ userId, issueId, kind: "mention" as const, detail: excerpt(data.body) })));
  }
  return { ...comment, createdAt: comment.createdAt.toISOString() };
}
