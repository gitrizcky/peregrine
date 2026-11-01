"use server";
import { requireUser } from "@/lib/server/auth";
import {
  activateClassification,
  classificationPreview,
} from "@/lib/server/classification";
import { revalidatePath } from "next/cache";
export async function previewClassificationAction(workspaceId: string) {
  const user = await requireUser();
  try {
    return {
      ok: true as const,
      ...(await classificationPreview(user.id, workspaceId)),
    };
  } catch (e) {
    return {
      ok: false as const,
      error:
        e instanceof Error ? e.message : "Unable to preview classification.",
    };
  }
}
export async function activateClassificationAction(
  workspaceId: string,
  hash: string,
) {
  const user = await requireUser();
  try {
    await activateClassification(user.id, workspaceId, hash);
    revalidatePath("/", "layout");
    return { ok: true as const };
  } catch (e) {
    return {
      ok: false as const,
      error:
        e instanceof Error ? e.message : "Unable to activate classification.",
    };
  }
}
