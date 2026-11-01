import "server-only";
import {
  issues,
  statuses,
  teams,
  workspaces,
  cycleIssues,
} from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { isDeliveryType, validWorkParent } from "@peregrine/types";
import type { TaskCreate, TaskPatch } from "@peregrine/types/tasks";
import type { Transaction } from "./tasks";
import { ServiceError } from "./errors";

export async function validateWork(
  tx: Transaction,
  teamId: string,
  patch: TaskCreate | TaskPatch,
  current?: typeof issues.$inferSelect,
) {
  const [team] = await tx.select().from(teams).where(eq(teams.id, teamId));
  const [workspace] = await tx
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, team.workspaceId));
  if (!workspace.classificationActivatedAt) {
    if (patch.workType)
      throw new ServiceError(
        400,
        "CLASSIFICATION_DISABLED",
        "An administrator must review and activate work classification first.",
      );
    return;
  }
  const fail = (message: string): never => {
    throw new ServiceError(400, "INVALID_HIERARCHY", message);
  };
  const parentId =
    patch.parentId === undefined ? current?.parentId : patch.parentId;
  const [parent] = parentId
    ? await tx.select().from(issues).where(eq(issues.id, parentId))
    : [];
  if (parentId && (!parent || parent.teamId !== teamId))
    fail("Parent must belong to this team.");
  if (!current && parent && patch.projectId === undefined)
    patch.projectId = parent.projectId;
  const type =
    patch.workType ??
    current?.workType ??
    (parent ? (parent.workType === "epic" ? "story" : "subtask") : "task");
  if (!validWorkParent(type, parent?.workType ?? null))
    fail(
      "Invalid parent for this work type. Choose an Epic for delivery work or a delivery item for a Subtask.",
    );
  const [status] = await tx
    .select()
    .from(statuses)
    .where(eq(statuses.id, patch.statusId ?? current!.statusId));
  if (
    !status ||
    status.teamId !== teamId ||
    status.workflowScope !== (type === "epic" ? "epic" : "delivery")
  )
    fail("Select a status from the destination work type's workflow.");
  if (current) {
    const children = await tx
      .select()
      .from(issues)
      .where(eq(issues.parentId, current.id));
    if (children.some((c) => !c.workType || !validWorkParent(c.workType, type)))
      fail(
        "Move or convert incompatible children before changing this work type.",
      );
    if (!isDeliveryType(type)) {
      const links = await tx
        .select()
        .from(cycleIssues)
        .where(eq(cycleIssues.issueId, current.id));
      if (links.length)
        fail(
          "Review and remove direct sprint memberships before converting this item.",
        );
    }
  }
  patch.workType = type;
}

export async function detachDeletedChildren(
  tx: Transaction,
  deletedIds: string[],
) {
  if (!deletedIds.length) return;
  const { inArray } = await import("drizzle-orm");
  const children = await tx
    .select()
    .from(issues)
    .where(inArray(issues.parentId, deletedIds));
  for (const child of children.filter((c) => !deletedIds.includes(c.id))) {
    if (child.workType === "subtask" && child.parentId) {
      const links = await tx
        .select()
        .from(cycleIssues)
        .where(eq(cycleIssues.issueId, child.parentId));
      await tx
        .update(issues)
        .set({ parentId: null, workType: "task" })
        .where(eq(issues.id, child.id));
      if (links.length)
        await tx
          .insert(cycleIssues)
          .values(links.map((l) => ({ cycleId: l.cycleId, issueId: child.id })))
          .onConflictDoNothing();
    } else
      await tx
        .update(issues)
        .set({ parentId: null })
        .where(eq(issues.id, child.id));
  }
  await tx
    .update(issues)
    .set({ wbsParentId: null })
    .where(inArray(issues.wbsParentId, deletedIds));
}
