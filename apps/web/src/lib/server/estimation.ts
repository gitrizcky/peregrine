import "server-only";
import { canEstimateWork } from "@/lib/work-classification";
import {
  canManageEstimation,
  canReceivePoints,
  jobRoleSchema,
  jobTitleSchema,
  pointAllocationsSchema,
  pointValueSchema,
  type JobRole,
} from "@peregrine/types";
import {
  issues,
  sprintCapacities,
  teamMembers,
  teams,
  workspaceMembers,
  cycles,
} from "@peregrine/database/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { TaskCreate, TaskPatch } from "@peregrine/types/tasks";
import type { Transaction } from "./tasks";
import { ServiceError } from "./errors";
import { assertWorkspaceWritable } from "./billing-account";

export async function lockEstimationWorkspace(
  tx: Transaction,
  workspaceId: string,
) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${"estimation:" + workspaceId}, 0))`,
  );
}

export async function estimationAccess(
  tx: Transaction,
  actor: string,
  workspaceId: string,
  admin = false,
) {
  const [member] = await tx
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, actor),
      ),
    );
  if (
    !member ||
    (admin ? member.role !== "Admin" : !canManageEstimation(member.jobRole))
  )
    throw new ServiceError(
      403,
      "ACCESS_DENIED",
      admin
        ? "Only workspace admins can manage job roles."
        : "Only Project Managers, Solution Architects, and Tech Leads can manage story points and capacity.",
    );
  // Every caller changes estimates, roles or capacity.
  await assertWorkspaceWritable(workspaceId, tx);
  return member;
}

export async function taskEstimation(
  tx: Transaction,
  actor: string,
  teamId: string,
  patch: TaskPatch | TaskCreate,
  current?: typeof issues.$inferSelect,
) {
  const [team] = await tx.select().from(teams).where(eq(teams.id, teamId));
  const explicit =
    patch.storyPoints !== undefined ||
    patch.storyPointAllocations !== undefined;
  if (explicit) await estimationAccess(tx, actor, team.workspaceId);
  const points =
    patch.storyPoints === undefined
      ? (current?.storyPoints ?? null)
      : patch.storyPoints;
  const parentId =
    patch.parentId === undefined ? current?.parentId : patch.parentId;
  const existing = current?.storyPointAllocations ?? {};
  if (
    !canEstimateWork({ parentId, workType: patch.workType ?? current?.workType }) &&
    (points !== null ||
      Object.keys(patch.storyPointAllocations ?? existing).length)
  )
    throw new ServiceError(
      400,
      "PARENT_ESTIMATE",
      "Clear the story points and allocations before making this task a subtask. Only Stories, Tasks, and Bugs can be estimated.",
    );
  if (points === null && !Object.keys(patch.storyPointAllocations ?? {}).length)
    return { storyPoints: null, storyPointAllocations: {} };
  const assignees =
    patch.assigneeIds ??
    (patch.assigneeId !== undefined
      ? patch.assigneeId
        ? [patch.assigneeId]
        : []
      : current?.assigneeIds.length
        ? current.assigneeIds
        : current?.assigneeId
          ? [current.assigneeId]
          : []);
  const recipients = await tx
    .select({ id: workspaceMembers.userId, jobRole: workspaceMembers.jobRole })
    .from(workspaceMembers)
    .innerJoin(
      teamMembers,
      and(
        eq(teamMembers.userId, workspaceMembers.userId),
        eq(teamMembers.teamId, teamId),
      ),
    )
    .where(eq(workspaceMembers.workspaceId, team.workspaceId));
  const valid = new Set(
    recipients
      .filter(
        (member) =>
          assignees.includes(member.id) && canReceivePoints(member.jobRole),
      )
      .map((member) => member.id),
  );
  const allocations =
    patch.storyPointAllocations !== undefined
      ? pointAllocationsSchema.parse(patch.storyPointAllocations)
      : points === null
        ? {}
        : Object.fromEntries(
            Object.entries(existing).filter(([id]) => valid.has(id)),
          );
  if (Object.keys(allocations).some((id) => !valid.has(id)))
    throw new ServiceError(
      400,
      "INVALID_ALLOCATION",
      "Allocate points only to assigned Tech Leads or Developers who belong to this team.",
    );
  if (
    (points === null && Object.keys(allocations).length) ||
    Object.values(allocations).reduce((sum, value) => sum + value, 0) >
      (points ?? 0)
  )
    throw new ServiceError(
      400,
      "INVALID_ALLOCATION",
      "Allocated points cannot exceed the task estimate. Clear allocations when clearing an estimate.",
    );
  return { storyPoints: points, storyPointAllocations: allocations };
}

export async function setJobRoleTx(
  tx: Transaction,
  actor: string,
  workspaceId: string,
  userId: string,
  value: JobRole | null,
) {
  const jobRole = jobRoleSchema.nullable().parse(value);
  await lockEstimationWorkspace(tx, workspaceId);
  await estimationAccess(tx, actor, workspaceId, true);
  const [member] = await tx
    .update(workspaceMembers)
    .set({ jobRole })
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, userId),
      ),
    )
    .returning();
  if (!member)
    throw new ServiceError(404, "NOT_FOUND", "Workspace member not found.");
  return member;
}

/** Sets the descriptive job title. Admin only, like job roles, and it never changes anyone's permissions. */
export async function setJobTitleTx(
  tx: Transaction,
  actor: string,
  workspaceId: string,
  userId: string,
  value: string | null,
) {
  const jobTitle = jobTitleSchema.nullable().parse(value && value.trim() ? value : null);
  await lockEstimationWorkspace(tx, workspaceId);
  await estimationAccess(tx, actor, workspaceId, true);
  const [member] = await tx
    .update(workspaceMembers)
    .set({ jobTitle })
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)))
    .returning();
  if (!member) throw new ServiceError(404, "NOT_FOUND", "Workspace member not found.");
  return member;
}

export async function setCapacityTx(
  tx: Transaction,
  actor: string,
  input: {
    teamId: string;
    userId: string;
    capacity: number | null;
    cycleId?: string;
  },
) {
  const capacity = pointValueSchema.nullable().parse(input.capacity);
  const [team] = await tx
    .select()
    .from(teams)
    .where(eq(teams.id, input.teamId));
  if (!team) throw new ServiceError(404, "NOT_FOUND", "Team not found.");
  await lockEstimationWorkspace(tx, team.workspaceId);
  await estimationAccess(tx, actor, team.workspaceId);
  if (team.archived)
    throw new ServiceError(400, "ARCHIVED", "Archived teams cannot be edited.");
  const [member] = await tx
    .select({ jobRole: workspaceMembers.jobRole })
    .from(teamMembers)
    .innerJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.userId, teamMembers.userId),
        eq(workspaceMembers.workspaceId, team.workspaceId),
      ),
    )
    .where(
      and(
        eq(teamMembers.teamId, team.id),
        eq(teamMembers.userId, input.userId),
      ),
    );
  if (!member || !canReceivePoints(member.jobRole))
    throw new ServiceError(
      400,
      "INVALID_MEMBER",
      "Capacity applies only to team Tech Leads and Developers.",
    );
  if (input.cycleId) {
    const [cycle] = await tx
      .select()
      .from(cycles)
      .where(and(eq(cycles.id, input.cycleId), eq(cycles.teamId, team.id)));
    if (!cycle)
      throw new ServiceError(
        404,
        "NOT_FOUND",
        "Sprint not found in this team.",
      );
    await tx
      .insert(sprintCapacities)
      .values({ cycleId: cycle.id, userId: input.userId, capacity })
      .onConflictDoUpdate({
        target: [sprintCapacities.cycleId, sprintCapacities.userId],
        set: { capacity },
      });
  } else {
    await tx
      .update(teamMembers)
      .set({ defaultSprintCapacity: capacity })
      .where(
        and(
          eq(teamMembers.teamId, team.id),
          eq(teamMembers.userId, input.userId),
        ),
      );
  }
}

export async function copySprintCapacities(
  tx: Transaction,
  teamId: string,
  cycleId: string,
) {
  const [team] = await tx.select().from(teams).where(eq(teams.id, teamId));
  const members = await tx
    .select({
      userId: teamMembers.userId,
      capacity: teamMembers.defaultSprintCapacity,
    })
    .from(teamMembers)
    .innerJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.userId, teamMembers.userId),
        eq(workspaceMembers.workspaceId, team.workspaceId),
      ),
    )
    .where(
      and(
        eq(teamMembers.teamId, teamId),
        inArray(workspaceMembers.jobRole, ["Tech Lead", "Developer"]),
      ),
    );
  if (members.length)
    await tx
      .insert(sprintCapacities)
      .values(members.map((member) => ({ cycleId, ...member })));
}
