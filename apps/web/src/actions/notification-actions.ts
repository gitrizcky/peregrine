"use server";

import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { listNotifications, markNotificationsRead } from "@/lib/server/notifications";
import { workspaceAccess } from "@/lib/server/tasks";
import { getDb } from "@peregrine/database";

const idSchema = z.string().uuid();

export async function listNotificationsAction(workspaceId: string) {
  const user = await requireUser();
  if (!idSchema.safeParse(workspaceId).success) return [];
  await workspaceAccess(user.id, workspaceId, getDb(), "read");
  return listNotifications(user.id, workspaceId);
}

export async function markNotificationsReadAction(ids?: string[]) {
  const user = await requireUser();
  const valid = ids?.filter((id) => idSchema.safeParse(id).success);
  await markNotificationsRead(user.id, valid);
}
