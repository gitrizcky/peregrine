import "server-only";
import { createHash } from "node:crypto";
import { getDb } from "@peregrine/database";
import {
  classificationMigrations,
  cycleIssues,
  cycles,
  issues,
  projects,
  scheduleDrafts,
  scheduleDependencies,
  taskSchedules,
  statuses,
  teams,
  workspaces,
} from "@peregrine/database/schema";
import { eq, inArray } from "drizzle-orm";
import { planClassification } from "@/lib/work-classification";
import { workspaceAccess, type Transaction } from "./tasks";
import { lockScheduleTeam } from "./scheduling";
import { lockEstimationWorkspace } from "./estimation";
import { ServiceError } from "./errors";

export async function ensureEpicStatuses(tx: Transaction, teamId: string) {
  const existing = await tx
    .select()
    .from(statuses)
    .where(eq(statuses.teamId, teamId));
  if (existing.some((s) => s.workflowScope === "epic")) return;
  const start = Math.max(999999, ...existing.map((s) => s.position)) + 1;
  await tx.insert(statuses).values(
    [
      { name: "Backlog", type: "backlog" as const, color: "#8b8d98" },
      { name: "In Progress", type: "started" as const, color: "#f2b84b" },
      { name: "Done", type: "completed" as const, color: "#4fc88a" },
      { name: "Cancelled", type: "cancelled" as const, color: "#f56f6f" },
    ].map((s, i) => ({
      ...s,
      teamId,
      workflowScope: "epic" as const,
      position: start + i,
    })),
  );
}
async function snapshot(tx: Transaction, workspaceId: string) {
  const teamRows = await tx
    .select()
    .from(teams)
    .where(eq(teams.workspaceId, workspaceId))
    .orderBy(teams.id);
  const ids = teamRows.map((t) => t.id);
  const itemRows = ids.length
    ? await tx
        .select()
        .from(issues)
        .where(inArray(issues.teamId, ids))
        .orderBy(issues.id)
    : [];
  const projectRows = ids.length
    ? await tx
        .select()
        .from(projects)
        .where(inArray(projects.teamId, ids))
        .orderBy(projects.id)
    : [];
  const links = itemRows.length
    ? await tx
        .select()
        .from(cycleIssues)
        .where(
          inArray(
            cycleIssues.issueId,
            itemRows.map((i) => i.id),
          ),
        )
        .orderBy(cycleIssues.issueId, cycleIssues.cycleId)
    : [];
  const drafts = projectRows.length
    ? await tx
        .select()
        .from(scheduleDrafts)
        .where(
          inArray(
            scheduleDrafts.projectId,
            projectRows.map((p) => p.id),
          ),
        )
        .orderBy(scheduleDrafts.projectId, scheduleDrafts.userId)
    : [];
  const statusRows = ids.length
    ? await tx
        .select()
        .from(statuses)
        .where(inArray(statuses.teamId, ids))
        .orderBy(statuses.id)
    : [];
  const cycleRows = ids.length
    ? await tx
        .select()
        .from(cycles)
        .where(inArray(cycles.teamId, ids))
        .orderBy(cycles.id)
    : [];
  const projectIds = projectRows.map((p) => p.id);
  const metadata = projectIds.length
    ? await tx
        .select()
        .from(taskSchedules)
        .where(inArray(taskSchedules.projectId, projectIds))
        .orderBy(taskSchedules.issueId)
    : [];
  const dependencies = projectIds.length
    ? await tx
        .select()
        .from(scheduleDependencies)
        .where(inArray(scheduleDependencies.projectId, projectIds))
        .orderBy(
          scheduleDependencies.projectId,
          scheduleDependencies.successorId,
          scheduleDependencies.predecessorId,
        )
    : [];
  const plan = planClassification(itemRows, links);
  for (const item of itemRows) {
    if (
      !statusRows.some(
        (s) =>
          s.id === item.statusId &&
          s.teamId === item.teamId &&
          s.workflowScope === "delivery",
      )
    )
      plan.errors.push(`${item.identifier}: invalid delivery status`);
    if (
      item.projectId &&
      !projectRows.some(
        (p) => p.id === item.projectId && p.teamId === item.teamId,
      )
    )
      plan.errors.push(`${item.identifier}: invalid project`);
    if (
      links.some(
        (l) =>
          l.issueId === item.id &&
          !cycleRows.some(
            (c) => c.id === l.cycleId && c.teamId === item.teamId,
          ),
      )
    )
      plan.errors.push(`${item.identifier}: invalid sprint membership`);
    if (
      item.wbsParentId &&
      !itemRows.some(
        (p) =>
          p.id === item.wbsParentId &&
          p.teamId === item.teamId &&
          p.projectId === item.projectId,
      )
    )
      plan.errors.push(`${item.identifier}: invalid WBS parent`);
    const visited = new Set([item.id]);
    let p = item;
    while (p.wbsParentId) {
      const parent = itemRows.find((i) => i.id === p.wbsParentId);
      if (!parent) break;
      if (visited.has(parent.id)) {
        plan.errors.push(`${item.identifier}: cyclic WBS parent`);
        break;
      }
      visited.add(parent.id);
      p = parent;
    }
  }
  for (const row of metadata)
    if (
      !itemRows.some(
        (i) => i.id === row.issueId && i.projectId === row.projectId,
      )
    )
      plan.errors.push("Schedule metadata references work outside its project");
  return {
    ...plan,
    hash: createHash("sha256")
      .update(
        JSON.stringify({
          teamRows,
          itemRows,
          projectRows,
          links,
          drafts,
          statusRows,
          cycleRows,
          metadata,
          dependencies,
        }),
      )
      .digest("hex"),
    teamIds: ids,
  };
}
export async function classificationPreview(
  actor: string,
  workspaceId: string,
) {
  return getDb().transaction(async (tx) => {
    const member = await workspaceAccess(actor, workspaceId, tx, "read");
    if (member.role !== "Admin")
      throw new ServiceError(
        403,
        "ACCESS_DENIED",
        "Only workspace admins can activate classification.",
      );
    await lockEstimationWorkspace(tx, workspaceId);
    const [workspace] = await tx
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId));
    return {
      ...(await snapshot(tx, workspaceId)),
      activated: !!workspace.classificationActivatedAt,
    };
  });
}
export async function activateClassification(
  actor: string,
  workspaceId: string,
  expectedHash: string,
) {
  return getDb().transaction(async (tx) => {
    const member = await workspaceAccess(actor, workspaceId, tx);
    if (member.role !== "Admin")
      throw new ServiceError(
        403,
        "ACCESS_DENIED",
        "Only workspace admins can activate classification.",
      );
    await lockEstimationWorkspace(tx, workspaceId);
    await tx
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .for("update");
    // Match the task writer lock order: workspace estimation lock, then team locks.
    const workspaceTeams = await tx
      .select()
      .from(teams)
      .where(eq(teams.workspaceId, workspaceId))
      .orderBy(teams.id);
    for (const team of workspaceTeams) await lockScheduleTeam(tx, team.id);
    const [existing] = await tx
      .select()
      .from(classificationMigrations)
      .where(eq(classificationMigrations.workspaceId, workspaceId));
    if (existing) return;
    const preview = await snapshot(tx, workspaceId);
    if (preview.hash !== expectedHash)
      throw new ServiceError(
        409,
        "STALE_PREVIEW",
        "Workspace changed. Refresh and review the migration preview.",
      );
    if (preview.errors.length)
      throw new ServiceError(
        400,
        "INVALID_HIERARCHY",
        preview.errors.join("; "),
      );
    for (const teamId of preview.teamIds) await ensureEpicStatuses(tx, teamId);
    for (const change of preview.changes) {
      if (change.workType === "subtask")
        await tx.delete(cycleIssues).where(eq(cycleIssues.issueId, change.id));
      await tx
        .update(issues)
        .set({ workType: change.workType, parentId: change.parentId })
        .where(eq(issues.id, change.id));
    }
    await tx
      .update(workspaces)
      .set({ classificationActivatedAt: new Date() })
      .where(eq(workspaces.id, workspaceId));
    await tx
      .insert(classificationMigrations)
      .values({
        workspaceId,
        actorId: actor,
        previewHash: expectedHash,
        audit: preview,
      });
  });
}
