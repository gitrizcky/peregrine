"use server";

import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { requestAiAsisten } from "@/lib/server/feature-interest";

export async function requestAiAsistenAction(workspaceId: string): Promise<{ success: true } | { error: string }> {
  const user = await requireUser();
  const id = z.uuid().safeParse(workspaceId);
  if (!id.success || !(await requestAiAsisten(user.id, id.data))) return { error: "You no longer have access to this workspace." };
  return { success: true };
}
