"use server";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@peregrine/database";
import { attachments } from "@peregrine/database/schema";
import { requireUser } from "@/lib/server/auth";
import { taskAccess } from "@/lib/server/tasks";
import { createDownloadUrl, createUploadUrl, isStorageConfigured, MAX_UPLOAD_BYTES, objectSize } from "@/lib/server/storage";

const fileSchema = z.object({
  name: z.string().trim().min(1).max(300),
  size: z.number().int().positive().max(MAX_UPLOAD_BYTES),
  mimeType: z.string().trim().min(1).max(127).regex(/^[\w.+-]+\/[\w.+-]+$/).catch("application/octet-stream"),
});

/** Object key layout: issues/<issueId>/<uuid>-<name>. The issue prefix is re-checked when the upload is confirmed. */
function keyFor(issueId: string, name: string) {
  const safe = name.replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, " ").slice(-120);
  return `issues/${issueId}/${randomUUID()}-${safe}`;
}

export async function requestAttachmentUploadAction(issueId: string, input: { name: string; size: number; mimeType: string }) {
  const actor = await requireUser();
  z.uuid().parse(issueId);
  const file = fileSchema.parse(input);
  if (!isStorageConfigured()) throw new Error("File uploads are not enabled yet.");
  await taskAccess(actor.id, issueId);
  const key = keyFor(issueId, file.name);
  return { key, uploadUrl: await createUploadUrl(key, file.mimeType, file.size) };
}

export async function confirmAttachmentUploadAction(issueId: string, key: string, input: { name: string; size: number; mimeType: string }) {
  const actor = await requireUser();
  z.uuid().parse(issueId);
  const file = fileSchema.parse(input);
  await taskAccess(actor.id, issueId);
  if (!z.string().max(512).startsWith(`issues/${issueId}/`).safeParse(key).success || key.includes("..")) throw new Error("Invalid upload.");
  const stored = await objectSize(key);
  if (stored === null) throw new Error("The upload did not finish. Please try again.");
  const [attachment] = await getDb()
    .insert(attachments)
    .values({ issueId, type: "file", name: file.name, url: key, size: stored, mimeType: file.mimeType })
    .returning();
  revalidatePath("/", "layout");
  return {
    id: attachment.id,
    issueId: attachment.issueId,
    type: "file" as const,
    name: attachment.name,
    url: attachment.url,
    size: attachment.size,
    mimeType: attachment.mimeType,
    createdAt: attachment.createdAt.toISOString(),
  };
}

export async function getAttachmentDownloadUrlAction(attachmentId: string) {
  const actor = await requireUser();
  z.uuid().parse(attachmentId);
  const [attachment] = await getDb().select().from(attachments).where(and(eq(attachments.id, attachmentId), eq(attachments.type, "file")));
  if (!attachment) throw new Error("Attachment not found.");
  await taskAccess(actor.id, attachment.issueId, undefined, "read");
  return createDownloadUrl(attachment.url, attachment.name);
}
