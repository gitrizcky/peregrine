"use server";
import { createHash } from "node:crypto";
import { getDb } from "@peregrine/database";
import { issues, cycleIssues, teams } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { workTypeSchema, isDeliveryType } from "@peregrine/types";
import { requireUser } from "@/lib/server/auth";
import { taskAccess, updateTaskTx, type Transaction } from "@/lib/server/tasks";
import { lockEstimationWorkspace } from "@/lib/server/estimation";
import { lockScheduleTeam } from "@/lib/server/scheduling";
import { revalidatePath } from "next/cache";
async function conversionSnapshot(tx: Transaction, actor: string, id: string) {
  const item = await taskAccess(actor, id, tx, "read");
  const [team] = await tx.select().from(teams).where(eq(teams.id, item.teamId));
  await lockEstimationWorkspace(tx, team.workspaceId);
  await lockScheduleTeam(tx, item.teamId);
  // Preview only reads; converting writes through updateTaskTx, which requires a writable workspace.
  const current = await taskAccess(actor, id, tx, "read");
  const links = await tx
    .select()
    .from(cycleIssues)
    .where(eq(cycleIssues.issueId, id))
    .orderBy(cycleIssues.cycleId);
  const children = await tx
    .select()
    .from(issues)
    .where(eq(issues.parentId, id))
    .orderBy(issues.id);
  return {
    item: current,
    cycleIds: links.map((l) => l.cycleId),
    children: children.map((c) => ({
      id: c.id,
      identifier: c.identifier,
      workType: c.workType,
    })),
    hash: createHash("sha256")
      .update(JSON.stringify({ current, links, children }))
      .digest("hex"),
  };
}
export async function previewWorkConversionAction(id: string) {
  const user = await requireUser();
  try {
    const preview = await getDb().transaction((tx) =>
      conversionSnapshot(tx, user.id, id),
    );
    return {
      ok: true as const,
      hash: preview.hash,
      cycleIds: preview.cycleIds,
      children: preview.children,
      storyPoints: preview.item.storyPoints,
      allocations: preview.item.storyPointAllocations,
    };
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "Unable to preview conversion.",
    };
  }
}
export async function convertWorkAction(input: {
  id: string;
  type: string;
  parentId: string | null;
  statusId: string;
  hash: string;
  clearEstimates: boolean;
  removeSprints: boolean;
}) {
  const user = await requireUser();
  try {
    const type = workTypeSchema.parse(input.type);
    await getDb().transaction(async (tx) => {
      const preview = await conversionSnapshot(tx, user.id, input.id);
      if (preview.hash !== input.hash)
        throw new Error("This item changed. Refresh the conversion preview.");
      const delivery = isDeliveryType(type);
      if (!delivery && preview.cycleIds.length && !input.removeSprints)
        throw new Error("Confirm removal of direct sprint memberships.");
      if (
        !delivery &&
        (preview.item.storyPoints !== null ||
          Object.keys(preview.item.storyPointAllocations).length) &&
        !input.clearEstimates
      )
        throw new Error("Confirm clearing estimates and allocations.");
      if (!delivery && input.removeSprints)
        await tx.delete(cycleIssues).where(eq(cycleIssues.issueId, input.id));
      await updateTaskTx(tx, user.id, input.id, {
        workType: type,
        parentId: input.parentId,
        statusId: input.statusId,
        ...(!delivery && input.clearEstimates
          ? { storyPoints: null, storyPointAllocations: {} }
          : {}),
      });
    });
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "Unable to convert work.",
    };
  }
}
