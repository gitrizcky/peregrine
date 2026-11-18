"use server";

import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { listNotifications, markNotificationsRead } from "@/lib/server/notifications";
import { workspaceAccess } from "@/lib/server/tasks";
import { getDb } from "@peregrine/database";
import { pushSubscriptions } from "@peregrine/database/schema";
import { and, eq } from "drizzle-orm";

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

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(2048).startsWith("https://"),
  keys: z.object({ p256dh: z.string().min(1).max(512), auth: z.string().min(1).max(512) }),
});

export async function savePushSubscriptionAction(input: unknown, userAgent?: string) {
  const user = await requireUser();
  const subscription = subscriptionSchema.parse(input);
  // The endpoint belongs to one browser profile; if a different account signed in there, it moves to this one.
  await getDb()
    .insert(pushSubscriptions)
    .values({ userId: user.id, endpoint: subscription.endpoint, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth, userAgent: userAgent?.slice(0, 300) })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { userId: user.id, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth, userAgent: userAgent?.slice(0, 300) } });
}

export async function removePushSubscriptionAction(endpoint: string) {
  const user = await requireUser();
  await getDb().delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, user.id), eq(pushSubscriptions.endpoint, endpoint)));
}
