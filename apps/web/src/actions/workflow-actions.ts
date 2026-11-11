"use server";

import { getDb } from "@peregrine/database";
import {
  attachments,
  issueDeliverables,
  issueFieldValues,
  reportingEvents,
  statuses,
  teamDeliverables,
  teamFields,
  teams,
} from "@peregrine/database/schema";
import { deliverableStateSchema, teamFieldTypeSchema, type DeliverableState, type TeamFieldType } from "@peregrine/types";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { requireTeamAccess } from "@/lib/server/planning-access";
import { taskAccess } from "@/lib/server/tasks";
import {
  applyTemplateTx,
  serializeIssueDeliverable,
  serializeIssueFieldValue,
  serializeTeamDeliverable,
  serializeTeamField,
} from "@/lib/server/workflow-templates";

const name = z.string().trim().min(1).max(120);
const nullableId = z.uuid().nullable();

async function assertTeamStatuses(teamId: string, ids: Array<string | null | undefined>) {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!wanted.length) return;
  const rows = await getDb()
    .select({ id: statuses.id })
    .from(statuses)
    .where(and(eq(statuses.teamId, teamId), inArray(statuses.id, wanted)));
  if (rows.length !== wanted.length) throw new Error("Status does not belong to this team.");
}

export async function applyWorkflowTemplateAction(input: {
  teamId: string;
  templateId: string;
  statusMapping: Record<string, string>;
  seedOpenTasks: boolean;
}) {
  await requireTeamAccess(input.teamId);
  await getDb().transaction((tx) =>
    applyTemplateTx(tx, input.teamId, input.templateId, {
      statusMapping: input.statusMapping,
      seedOpenTasks: input.seedOpenTasks,
    }),
  );
  revalidatePath("/", "layout");
}

export async function createTeamFieldAction(input: {
  teamId: string;
  name: string;
  type: TeamFieldType;
  options: string[];
  requiredFromStatusId: string | null;
}) {
  await requireTeamAccess(input.teamId);
  const type = teamFieldTypeSchema.parse(input.type);
  const options = z.array(name).max(50).parse(input.options);
  if (type === "select" && !options.length) throw new Error("Add at least one option.");
  await assertTeamStatuses(input.teamId, [input.requiredFromStatusId]);
  const db = getDb();
  const [{ position }] = await db
    .select({ position: sql<number>`coalesce(max(${teamFields.position}), -1) + 1` })
    .from(teamFields)
    .where(eq(teamFields.teamId, input.teamId));
  const [row] = await db
    .insert(teamFields)
    .values({ teamId: input.teamId, name: name.parse(input.name), type, options, position, requiredFromStatusId: input.requiredFromStatusId })
    .returning();
  revalidatePath("/", "layout");
  return serializeTeamField(row);
}

export async function updateTeamFieldAction(
  fieldId: string,
  patch: Partial<{ name: string; options: string[]; requiredFromStatusId: string | null }>,
) {
  const [field] = await getDb().select().from(teamFields).where(eq(teamFields.id, z.uuid().parse(fieldId)));
  if (!field) throw new Error("Field not found.");
  await requireTeamAccess(field.teamId);
  await assertTeamStatuses(field.teamId, [patch.requiredFromStatusId]);
  const values = {
    ...(patch.name !== undefined && { name: name.parse(patch.name) }),
    ...(patch.options !== undefined && { options: z.array(name).max(50).parse(patch.options) }),
    ...(patch.requiredFromStatusId !== undefined && { requiredFromStatusId: nullableId.parse(patch.requiredFromStatusId) }),
  };
  if (field.type === "select" && values.options && !values.options.length) throw new Error("Add at least one option.");
  const [row] = await getDb().update(teamFields).set(values).where(eq(teamFields.id, field.id)).returning();
  revalidatePath("/", "layout");
  return serializeTeamField(row);
}

export async function deleteTeamFieldAction(fieldId: string) {
  const [field] = await getDb().select().from(teamFields).where(eq(teamFields.id, z.uuid().parse(fieldId)));
  if (!field) return;
  await requireTeamAccess(field.teamId);
  await getDb().transaction(async (tx) => {
    // Conditions point at fields by id inside jsonb, so clear them explicitly.
    await tx
      .update(teamDeliverables)
      .set({ condition: null })
      .where(and(eq(teamDeliverables.teamId, field.teamId), sql`${teamDeliverables.condition}->>'fieldId' = ${field.id}`));
    await tx.delete(teamFields).where(eq(teamFields.id, field.id));
  });
  revalidatePath("/", "layout");
}

export async function createTeamDeliverableAction(input: {
  teamId: string;
  name: string;
  readyFromStatusId: string | null;
  signedFromStatusId: string | null;
}) {
  await requireTeamAccess(input.teamId);
  await assertTeamStatuses(input.teamId, [input.readyFromStatusId, input.signedFromStatusId]);
  const db = getDb();
  const [{ position }] = await db
    .select({ position: sql<number>`coalesce(max(${teamDeliverables.position}), -1) + 1` })
    .from(teamDeliverables)
    .where(eq(teamDeliverables.teamId, input.teamId));
  const [row] = await db
    .insert(teamDeliverables)
    .values({
      teamId: input.teamId,
      name: name.parse(input.name),
      position,
      readyFromStatusId: input.readyFromStatusId,
      signedFromStatusId: input.signedFromStatusId,
    })
    .returning();
  revalidatePath("/", "layout");
  return serializeTeamDeliverable(row);
}

export async function updateTeamDeliverableAction(
  deliverableId: string,
  patch: Partial<{
    name: string;
    readyFromStatusId: string | null;
    signedFromStatusId: string | null;
    condition: { fieldId: string; in: string[] } | null;
  }>,
) {
  const [deliverable] = await getDb().select().from(teamDeliverables).where(eq(teamDeliverables.id, z.uuid().parse(deliverableId)));
  if (!deliverable) throw new Error("Deliverable not found.");
  await requireTeamAccess(deliverable.teamId);
  await assertTeamStatuses(deliverable.teamId, [patch.readyFromStatusId, patch.signedFromStatusId]);
  if (patch.condition) {
    const [field] = await getDb()
      .select()
      .from(teamFields)
      .where(and(eq(teamFields.id, patch.condition.fieldId), eq(teamFields.teamId, deliverable.teamId)));
    if (!field) throw new Error("Condition field does not belong to this team.");
    z.array(name).min(1).parse(patch.condition.in);
  }
  const values = {
    ...(patch.name !== undefined && { name: name.parse(patch.name) }),
    ...(patch.readyFromStatusId !== undefined && { readyFromStatusId: nullableId.parse(patch.readyFromStatusId) }),
    ...(patch.signedFromStatusId !== undefined && { signedFromStatusId: nullableId.parse(patch.signedFromStatusId) }),
    ...(patch.condition !== undefined && { condition: patch.condition }),
  };
  const [row] = await getDb().update(teamDeliverables).set(values).where(eq(teamDeliverables.id, deliverable.id)).returning();
  revalidatePath("/", "layout");
  return serializeTeamDeliverable(row);
}

export async function deleteTeamDeliverableAction(deliverableId: string) {
  const [deliverable] = await getDb().select().from(teamDeliverables).where(eq(teamDeliverables.id, z.uuid().parse(deliverableId)));
  if (!deliverable) return;
  await requireTeamAccess(deliverable.teamId);
  await getDb().delete(teamDeliverables).where(eq(teamDeliverables.id, deliverable.id));
  revalidatePath("/", "layout");
}

export async function setIssueFieldValueAction(issueId: string, fieldId: string, value: string) {
  const actor = await requireUser();
  const issue = await taskAccess(actor.id, z.uuid().parse(issueId));
  const [field] = await getDb()
    .select()
    .from(teamFields)
    .where(and(eq(teamFields.id, z.uuid().parse(fieldId)), eq(teamFields.teamId, issue.teamId)));
  if (!field) throw new Error("Field not found.");
  const trimmed = z.string().trim().max(500).parse(value);
  if (field.type === "select" && trimmed && !field.options.includes(trimmed)) throw new Error("Choose one of the field's options.");
  if (field.type === "date" && trimmed && !/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) throw new Error("Enter a valid date.");
  if (!trimmed) {
    await getDb().delete(issueFieldValues).where(and(eq(issueFieldValues.issueId, issue.id), eq(issueFieldValues.fieldId, field.id)));
    revalidatePath("/", "layout");
    return null;
  }
  const [row] = await getDb()
    .insert(issueFieldValues)
    .values({ issueId: issue.id, fieldId: field.id, value: trimmed })
    .onConflictDoUpdate({ target: [issueFieldValues.issueId, issueFieldValues.fieldId], set: { value: trimmed } })
    .returning();
  revalidatePath("/", "layout");
  return serializeIssueFieldValue(row);
}

export async function setIssueDeliverableAction(
  issueId: string,
  deliverableId: string,
  patch: { state?: DeliverableState; attachmentId?: string | null },
) {
  const actor = await requireUser();
  const issue = await taskAccess(actor.id, z.uuid().parse(issueId));
  const [deliverable] = await getDb()
    .select()
    .from(teamDeliverables)
    .where(and(eq(teamDeliverables.id, z.uuid().parse(deliverableId)), eq(teamDeliverables.teamId, issue.teamId)));
  if (!deliverable) throw new Error("Deliverable not found.");
  const state = patch.state === undefined ? undefined : deliverableStateSchema.parse(patch.state);
  const attachmentId = patch.attachmentId === undefined ? undefined : nullableId.parse(patch.attachmentId);
  if (attachmentId) {
    const [attachment] = await getDb()
      .select({ id: attachments.id })
      .from(attachments)
      .where(and(eq(attachments.id, attachmentId), eq(attachments.issueId, issue.id)));
    if (!attachment) throw new Error("Attachment does not belong to this task.");
  }
  const values = {
    ...(state !== undefined && { state }),
    ...(attachmentId !== undefined && { attachmentId }),
    updatedBy: actor.id,
    updatedAt: new Date(),
  };
  const [row] = await getDb()
    .insert(issueDeliverables)
    .values({ issueId: issue.id, deliverableId: deliverable.id, ...values })
    .onConflictDoUpdate({ target: [issueDeliverables.issueId, issueDeliverables.deliverableId], set: values })
    .returning();
  revalidatePath("/", "layout");
  return serializeIssueDeliverable(row);
}

export async function recordGateOverrideAction(issueId: string, statusId: string, missing: string[]) {
  const actor = await requireUser();
  const issue = await taskAccess(actor.id, z.uuid().parse(issueId));
  const [team] = await getDb().select({ workspaceId: teams.workspaceId }).from(teams).where(eq(teams.id, issue.teamId));
  await getDb().insert(reportingEvents).values({
    workspaceId: team.workspaceId,
    entityId: issue.id,
    entityType: "gate_override",
    kind: "gate_override",
    data: { statusId: z.uuid().parse(statusId), missing: z.array(z.string().max(300)).max(50).parse(missing), userId: actor.id },
  });
}
