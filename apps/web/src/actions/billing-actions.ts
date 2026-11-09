"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { chooseActiveWorkspaces } from "@/lib/server/billing-account";

export async function chooseActiveWorkspacesAction(workspaceId: string, activeIds: string[]) {
  const user = await requireUser();
  const input = z.object({ workspaceId: z.uuid(), activeIds: z.array(z.uuid()).max(100) }).safeParse({ workspaceId, activeIds });
  if (!input.success) return { error: "Choose valid workspaces." };
  const result = await chooseActiveWorkspaces(user.id, input.data.workspaceId, input.data.activeIds);
  if ("success" in result) revalidatePath("/", "layout");
  return result;
}
