import "server-only";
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
  notificationOutbox,
  apiIdempotency,
  taskSchedules,
} from "@peregrine/database/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";
import {
  taskCreateSchema,
  taskPatchSchema,
  commentCreateSchema,
  type TaskCreate,
  type TaskPatch,
} from "@peregrine/types/mobile";
import { ServiceError } from "./errors";
import { lockScheduleTeam, recalculateProjects, seedScheduleTask } from "../scheduling";
import { lockEstimationWorkspace, taskEstimation } from "../estimation";
import { seedTaskChecklistTx } from "../workflow-templates";
type Db = ReturnType<typeof getDb>;
export type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Connection = Db | Transaction;
export async function workspaceAccess(
  actor: string,
  workspaceId: string,
  db: Connection = getDb(),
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
  return member;
}
export async function teamAccess(
  actor: string,
  teamId: string,
  db: Connection = getDb(),
) {
  const [team] = await db.select().from(teams).where(eq(teams.id, teamId));
  if (!team) throw new ServiceError(404, "NOT_FOUND", "Team not found.");
  await workspaceAccess(actor, team.workspaceId, db);
  return team;
}
export async function taskAccess(
  actor: string,
  issueId: string,
  db: Connection = getDb(),
) {
  const [issue] = await db.select().from(issues).where(eq(issues.id, issueId));
  if (!issue) throw new ServiceError(404, "NOT_FOUND", "Task not found.");
  await teamAccess(actor, issue.teamId, db);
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
async function enqueueAssignments(
  tx: Transaction,
  actor: string,
  issue: typeof issues.$inferSelect,
  previous: string[] = [],
) {
  const event = randomUUID();
  const recipients = (
    issue.assigneeIds.length
      ? issue.assigneeIds
      : issue.assigneeId
        ? [issue.assigneeId]
        : []
  ).filter((id) => id !== actor && !previous.includes(id));
  if (recipients.length)
    await tx
      .insert(notificationOutbox)
      .values(
        recipients.map((userId) => ({
          userId,
          issueId: issue.id,
          kind: "assignment" as const,
          eventKey: `${event}:${userId}`,
        })),
      )
      .onConflictDoNothing();
}
export async function createTaskTx(
  tx: Transaction,
  actor: string,
  input: TaskCreate,
  options: { notifyAssignees?: boolean; recalculate?: boolean; seedChecklist?: boolean } = {},
) {
  const data = taskCreateSchema.parse(input);
  const accessTeam = await teamAccess(actor, data.teamId, tx);
  await lockEstimationWorkspace(tx, accessTeam.workspaceId);
  await lockScheduleTeam(tx, data.teamId);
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
      sequenceNumber: team.nextIssueNumber,
      identifier: `${team.identifier}-${team.nextIssueNumber}`,
      createdBy: actor,
    })
    .returning();
  if (options.seedChecklist !== false && !issue.parentId) await seedTaskChecklistTx(tx, [issue.id], team.taskChecklistTemplate);
  if (options.notifyAssignees !== false) await enqueueAssignments(tx, actor, issue);
  if(options.recalculate!==false) await recalculateProjects(tx, actor, [issue.projectId]);
  const [persisted] = await tx.select().from(issues).where(eq(issues.id,issue.id));
  return serializeTask(persisted);
}
export async function updateTaskTx(
  tx: Transaction,
  actor: string,
  id: string,
  input: TaskPatch,
  options: { recalculate?: boolean } = {},
) {
  const patch = taskPatchSchema.parse(input);
  const accessible = await taskAccess(actor, id, tx);
  const [accessTeam] = await tx.select().from(teams).where(eq(teams.id, accessible.teamId));
  await lockEstimationWorkspace(tx, accessTeam.workspaceId);
  await lockScheduleTeam(tx, accessible.teamId);
  const [current] = await tx
    .select()
    .from(issues)
    .where(eq(issues.id, id))
    .for("update");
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
    const childIds = [...descendants].filter(child=>child!==id);
    if (childIds.length) await tx.update(issues).set({projectId:patch.projectId}).where(inArray(issues.id,childIds));
  }
  if ((patch.plannedStart !== undefined || patch.dueDate !== undefined) && current.projectId) {
    const [project] = await tx.select().from(projects).where(eq(projects.id,current.projectId));
    if (project.scheduleCalendar) {
      const [child] = await tx.select({id:issues.id}).from(issues).where(eq(issues.parentId,id)).limit(1);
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
    .set({ ...patch, ...assignees(patch), ...estimation })
    .where(eq(issues.id, id))
    .returning();
  await enqueueAssignments(
    tx,
    actor,
    issue,
    serializeTask(current).assigneeIds,
  );
  if(options.recalculate!==false && ["title","parentId","projectId","plannedStart","dueDate"].some(key=>key in patch)) await recalculateProjects(tx, actor, [current.projectId, issue.projectId]);
  const [persisted] = await tx.select().from(issues).where(eq(issues.id,id));
  return serializeTask(persisted);
}
export async function commentTx(
  tx: Transaction,
  actor: string,
  issueId: string,
  input: unknown,
) {
  const data = commentCreateSchema.parse(input);
  const task = await taskAccess(actor, issueId, tx);
  const team = await teamAccess(actor, task.teamId, tx);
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
  if (ids.length)
    await tx
      .insert(commentMentions)
      .values(ids.map((userId) => ({ commentId: comment.id, userId })));
  const recipients = ids.filter((id) => id !== actor);
  if (recipients.length)
    await tx
      .insert(notificationOutbox)
      .values(
        recipients.map((userId) => ({
          userId,
          issueId,
          kind: "mention" as const,
          eventKey: `comment:${comment.id}:${userId}`,
        })),
      );
  return { ...comment, createdAt: comment.createdAt.toISOString() };
}
export async function idempotent<T>(
  actor: string,
  key: string,
  scope: string,
  body: unknown,
  operation: (tx: Transaction) => Promise<T>,
): Promise<T> {
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(key))
    throw new ServiceError(
      400,
      "IDEMPOTENCY_REQUIRED",
      "Supply an Idempotency-Key of 16–128 characters.",
    );
  const hash = createHash("sha256")
    .update(JSON.stringify([scope, body]))
    .digest("hex");
  return getDb().transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${actor + key}, 0))`,
    );
    const [existing] = await tx
      .select()
      .from(apiIdempotency)
      .where(
        and(eq(apiIdempotency.userId, actor), eq(apiIdempotency.key, key)),
      );
    if (existing) {
      if (existing.requestHash !== hash)
        throw new ServiceError(
          409,
          "KEY_REUSED",
          "This retry key was already used for a different request.",
        );
      return existing.response as T;
    }
    const response = await operation(tx);
    await tx
      .insert(apiIdempotency)
      .values({ userId: actor, key, requestHash: hash, response });
    return response;
  });
}
