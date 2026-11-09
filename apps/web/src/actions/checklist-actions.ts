"use server";
import { revalidatePath } from "next/cache";
import { getDb } from "@peregrine/database";
import { checklistItems, issues } from "@peregrine/database/schema";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { taskAccess } from "@/lib/server/tasks";
export async function addChecklistItemsAction(issueId: string, texts: string[]) {
  const actor = await requireUser();
  z.uuid().parse(issueId);
  const values = z.array(z.string().trim().min(1).max(2000)).min(1).max(200).parse(texts);
  const items = await getDb().transaction(async (tx) => {
    await taskAccess(actor.id, issueId, tx);
    await tx.select({ id: issues.id }).from(issues).where(eq(issues.id, issueId)).for("update");
    const [last] = await tx.select({ position: sql<number>`coalesce(max(${checklistItems.position}), -1)` })
      .from(checklistItems).where(eq(checklistItems.issueId, issueId));
    return tx.insert(checklistItems).values(values.map((text, index) => ({
      issueId, text, position: Number(last.position) + index + 1,
    }))).returning();
  });
  revalidatePath("/", "layout");
  return items;
}

export async function addChecklistItemAction(issueId: string, text: string) {
  const actor = await requireUser();
  z.uuid().parse(issueId); const value = z.string().trim().min(1).max(2000).parse(text);
  await taskAccess(actor.id, issueId);
  const [item] = await getDb()
    .insert(checklistItems)
    .values({
      issueId,
      text: value,
      position: sql`(SELECT coalesce(max(${checklistItems.position}), -1) + 1 FROM ${checklistItems} WHERE ${checklistItems.issueId} = ${issueId})`,
    })
    .returning();
  revalidatePath("/", "layout");
  return item;
}
export async function changeChecklistItemAction(id: string, checked: boolean | null) {
  const actor = await requireUser(); z.uuid().parse(id);
  if (checked !== null) z.boolean().parse(checked);
  const [item] = await getDb().select().from(checklistItems).where(eq(checklistItems.id, id));
  if (!item) throw new Error("Checklist item not found.");
  await taskAccess(actor.id, item.issueId);
  if (checked === null) await getDb().delete(checklistItems).where(eq(checklistItems.id,id));
  else await getDb().update(checklistItems).set({ checked }).where(eq(checklistItems.id,id));
  revalidatePath("/", "layout");
}
