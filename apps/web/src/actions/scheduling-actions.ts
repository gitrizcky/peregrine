"use server";
import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import {
  readSchedule,
  readPrivateDraft,
  savePrivateDraft,
  discardPrivateDraft,
  applySchedule,
} from "@/lib/server/scheduling";
import {
  schedulePlanSchema,
  type SchedulePlan,
} from "@peregrine/types/scheduling";
import { unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
const revision = z.number().int().nonnegative();
async function result<T>(fn: () => Promise<T>) {
  try {
    return { ok: true as const, data: await fn() };
  } catch (error) {
    unstable_rethrow(error);
    return {
      ok: false as const,
      error:
        error instanceof Error
          ? error.message
          : "Unable to save schedule. Try again.",
    };
  }
}
export async function loadProjectSchedule(projectId: string) {
  return result(async () => {
    const user = await requireUser();
    z.uuid().parse(projectId);
    return {
      snapshot: await readSchedule(user.id, projectId),
      draft: await readPrivateDraft(user.id, projectId),
    };
  });
}
export async function saveScheduleDraft(
  plan: SchedulePlan,
  baseRevision: number,
  draftRevision: number,
) {
  return result(async () => {
    const user = await requireUser();
    return savePrivateDraft(
      user.id,
      schedulePlanSchema.parse(plan),
      revision.parse(baseRevision),
      revision.parse(draftRevision),
    );
  });
}
export async function discardScheduleDraft(
  projectId: string,
  draftRevision: number,
) {
  return result(async () => {
    const user = await requireUser();
    await discardPrivateDraft(
      user.id,
      z.uuid().parse(projectId),
      revision.parse(draftRevision),
    );
    return { discarded: true };
  });
}
export async function applyScheduleDraft(
  plan: SchedulePlan,
  baseRevision: number,
  draftRevision: number,
  acknowledgeWarnings: boolean,
) {
  return result(async () => {
    const user = await requireUser();
    const data = await applySchedule(
      user.id,
      schedulePlanSchema.parse(plan),
      revision.parse(baseRevision),
      revision.parse(draftRevision),
      z.boolean().parse(acknowledgeWarnings),
    );
    revalidatePath("/", "layout");
    return data;
  });
}
