import "server-only";
import {
  checklistItems,
  issueDeliverables,
  issueFieldValues,
  issues,
  labels,
  statuses,
  teamDeliverables,
  teamFields,
  teams,
} from "@peregrine/database/schema";
import type { IssueDeliverable, IssueFieldValue, TeamDeliverable, TeamField } from "@peregrine/types";
import { sql, and, eq, inArray, notInArray } from "drizzle-orm";
import { findWorkflowTemplate } from "../workflow/templates";
import type { Transaction } from "./tasks";

export function serializeTeamField(row: typeof teamFields.$inferSelect): TeamField {
  return {
    id: row.id,
    teamId: row.teamId,
    name: row.name,
    type: row.type,
    options: row.options,
    position: row.position,
    requiredFromStatusId: row.requiredFromStatusId,
  };
}

export function serializeTeamDeliverable(row: typeof teamDeliverables.$inferSelect): TeamDeliverable {
  return {
    id: row.id,
    teamId: row.teamId,
    name: row.name,
    position: row.position,
    readyFromStatusId: row.readyFromStatusId,
    signedFromStatusId: row.signedFromStatusId,
    condition: row.condition ?? null,
  };
}

export function serializeIssueFieldValue(row: typeof issueFieldValues.$inferSelect): IssueFieldValue {
  return { issueId: row.issueId, fieldId: row.fieldId, value: row.value };
}

export function serializeIssueDeliverable(row: typeof issueDeliverables.$inferSelect): IssueDeliverable {
  return { issueId: row.issueId, deliverableId: row.deliverableId, state: row.state, attachmentId: row.attachmentId };
}

export async function seedTaskChecklistTx(tx: Transaction, issueIds: string[], items: string[]) {
  if (!issueIds.length || !items.length) return [];
  return tx
    .insert(checklistItems)
    .values(issueIds.flatMap((issueId) => items.map((text, position) => ({ issueId, text, position }))))
    .returning();
}

/**
 * Replaces a team's statuses with the template's, remapping every task, and adds the template's
 * labels, fields and deliverables (matched by name, so re-applying is safe).
 * `statusMapping` maps existing status ids to template status keys; unmapped statuses fall back
 * to the first template status of the same type.
 */
export async function applyTemplateTx(
  tx: Transaction,
  teamId: string,
  templateId: string,
  options: { statusMapping?: Record<string, string>; seedOpenTasks?: boolean } = {},
) {
  const template = findWorkflowTemplate(templateId);
  if (!template) throw new Error("Unknown workflow template.");
  await tx.select({ id: teams.id }).from(teams).where(eq(teams.id, teamId)).for("update");

  const current = await tx.select().from(statuses).where(and(eq(statuses.teamId, teamId), eq(statuses.workflowScope, "delivery"))).for("update");
  const allStatuses = await tx.select().from(statuses).where(eq(statuses.teamId, teamId));
  const temporaryStart = Math.max(-1, ...allStatuses.map((status) => status.position)) + 1;
  const created = await tx
    .insert(statuses)
    .values(template.statuses.map(({ name, color, type }, index) => ({ name, color, type, teamId, position: temporaryStart + index })))
    .returning();
  const statusByKey = new Map(template.statuses.map((status, index) => [status.key, created[index]]));

  for (const old of current) {
    const mapped = options.statusMapping?.[old.id];
    const target =
      (mapped ? statusByKey.get(mapped) : undefined) ??
      created.find((status) => status.type === old.type) ??
      created[0];
    await tx.update(issues).set({ statusId: target.id }).where(and(eq(issues.teamId, teamId), eq(issues.statusId, old.id)));
  }
  if (current.length) await tx.delete(statuses).where(inArray(statuses.id, current.map((status) => status.id)));
  // Positions are unique per team; ascending reassignment never collides because the temporary range starts above every target.
  for (const [position, status] of created.entries()) {
    await tx.update(statuses).set({ position }).where(eq(statuses.id, status.id));
    status.position = position;
  }

  const existingLabels = await tx.select().from(labels).where(eq(labels.teamId, teamId));
  const labelNames = new Set(existingLabels.map((label) => label.name.toLowerCase()));
  const newLabels = template.labels.filter((label) => !labelNames.has(label.name.toLowerCase()));
  if (newLabels.length) await tx.insert(labels).values(newLabels.map((label) => ({ ...label, teamId })));

  const statusId = (key?: string) => (key ? statusByKey.get(key)?.id ?? null : null);
  const existingFields = await tx.select().from(teamFields).where(eq(teamFields.teamId, teamId));
  const fieldIdByKey = new Map<string, string>();
  let fieldPosition = Math.max(-1, ...existingFields.map((field) => field.position)) + 1;
  for (const field of template.fields) {
    const values = { name: field.name, type: field.type, options: field.options ?? [], requiredFromStatusId: statusId(field.requiredFrom) };
    const existing = existingFields.find((candidate) => candidate.name.toLowerCase() === field.name.toLowerCase());
    if (existing) {
      await tx.update(teamFields).set(values).where(eq(teamFields.id, existing.id));
      fieldIdByKey.set(field.key, existing.id);
    } else {
      const [row] = await tx.insert(teamFields).values({ ...values, teamId, position: fieldPosition++ }).returning();
      fieldIdByKey.set(field.key, row.id);
    }
  }

  const existingDeliverables = await tx.select().from(teamDeliverables).where(eq(teamDeliverables.teamId, teamId));
  let deliverablePosition = Math.max(-1, ...existingDeliverables.map((deliverable) => deliverable.position)) + 1;
  for (const deliverable of template.deliverables) {
    const conditionFieldId = deliverable.condition && fieldIdByKey.get(deliverable.condition.field);
    const values = {
      name: deliverable.name,
      readyFromStatusId: statusId(deliverable.readyFrom),
      signedFromStatusId: statusId(deliverable.signedFrom),
      condition: deliverable.condition && conditionFieldId ? { fieldId: conditionFieldId, in: deliverable.condition.in } : null,
    };
    const existing = existingDeliverables.find((candidate) => candidate.name.toLowerCase() === deliverable.name.toLowerCase());
    if (existing) await tx.update(teamDeliverables).set(values).where(eq(teamDeliverables.id, existing.id));
    else await tx.insert(teamDeliverables).values({ ...values, teamId, position: deliverablePosition++ });
  }

  const [team] = await tx
    .update(teams)
    .set({ workflowTemplate: template.id, taskChecklistTemplate: template.checklist })
    .where(eq(teams.id, teamId))
    .returning();

  if (options.seedOpenTasks && template.checklist.length) {
    const openStatusIds = created.filter((status) => status.type === "backlog" || status.type === "started").map((status) => status.id);
    const withChecklist = tx.select({ issueId: checklistItems.issueId }).from(checklistItems);
    const candidates = await tx
      .select({ id: issues.id })
      .from(issues)
      .where(and(
        eq(issues.teamId, teamId),
        sql`((${issues.workType} IS NULL AND ${issues.parentId} IS NULL) OR ${issues.workType} IN ('story','task','bug'))`,
        inArray(issues.statusId, openStatusIds),
        notInArray(issues.id, withChecklist),
      ));
    await seedTaskChecklistTx(tx, candidates.map((candidate) => candidate.id), template.checklist);
  }

  return {
    team,
    statuses: await tx.select().from(statuses).where(eq(statuses.teamId, teamId)),
    labels: await tx.select().from(labels).where(eq(labels.teamId, teamId)).orderBy(labels.name),
    fields: (await tx.select().from(teamFields).where(eq(teamFields.teamId, teamId))).map(serializeTeamField),
    deliverables: (await tx.select().from(teamDeliverables).where(eq(teamDeliverables.teamId, teamId))).map(serializeTeamDeliverable),
  };
}
