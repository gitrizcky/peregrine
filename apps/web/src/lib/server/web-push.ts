import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { getDb } from "@peregrine/database";
import { issues, pushSubscriptions, teams, userNotifications, users, workspaces } from "@peregrine/database/schema";
import { eq, inArray } from "drizzle-orm";

/**
 * Web Push needs a VAPID key pair (generate once: `npx web-push generate-vapid-keys`) in
 * NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY. Without them push is silently disabled.
 */
let configured: boolean | null = null;
function ensureConfigured() {
  if (configured !== null) return configured;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return (configured = false);
  setVapidDetails(process.env.VAPID_SUBJECT || `mailto:${process.env.VAPID_CONTACT_EMAIL || "no-reply@kanbankita.my.id"}`, publicKey, privateKey);
  return (configured = true);
}

export type PushPayload = { title: string; body: string; url: string; tag: string };

/** Sends to every subscription of the user; drops subscriptions the push service reports as gone (404/410). */
export async function sendPushToUser(userId: string, payload: PushPayload) {
  if (!ensureConfigured()) return;
  const db = getDb();
  const subscriptions = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  const gone: string[] = [];
  await Promise.all(subscriptions.map(async (subscription) => {
    try {
      await sendNotification(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        JSON.stringify(payload),
        { TTL: 60 * 60 * 24, urgency: "normal" },
      );
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) gone.push(subscription.id);
      else console.error("web-push send failed", status ?? error);
    }
  }));
  if (gone.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, gone));
}

function describe(kind: string, title: string, detail: string | null, actor: string) {
  if (kind === "assignment") return `${actor} assigned you to ${title}`;
  if (kind === "status_change") return `${actor} moved ${title} to ${detail ?? "a new status"}`;
  return `${actor} mentioned you${detail ? `: ${detail}` : ""}`;
}

async function deliver(notificationIds: string[]) {
  const db = getDb();
  const rows = await db
    .select({
      id: userNotifications.id,
      userId: userNotifications.userId,
      issueId: userNotifications.issueId,
      kind: userNotifications.kind,
      detail: userNotifications.detail,
      identifier: issues.identifier,
      title: issues.title,
      actorName: users.name,
      slug: workspaces.slug,
    })
    .from(userNotifications)
    .innerJoin(issues, eq(issues.id, userNotifications.issueId))
    .innerJoin(teams, eq(teams.id, issues.teamId))
    .innerJoin(workspaces, eq(workspaces.id, teams.workspaceId))
    .leftJoin(users, eq(users.id, userNotifications.actorId))
    .where(inArray(userNotifications.id, notificationIds));
  await Promise.all(rows.map((row) => sendPushToUser(row.userId, {
    title: row.identifier,
    body: describe(row.kind, row.title, row.detail, row.actorName ?? "Someone"),
    url: `/${row.slug}?issue=${row.issueId}`,
    tag: `issue-${row.issueId}`,
  })));
  return rows.length;
}

/**
 * Called from inside the transaction that inserted the notifications. Delivery waits for that transaction to
 * commit (the rows become visible) and gives up if they never do, so a rolled-back change never sends a push.
 */
export function pushNotificationsAfterCommit(notificationIds: string[]) {
  if (!notificationIds.length || !ensureConfigured()) return;
  const attempt = async (delays: number[]): Promise<void> => {
    try {
      if (await deliver(notificationIds)) return;
    } catch (error) {
      console.error("web-push dispatch failed", error);
      return;
    }
    const [next, ...rest] = delays;
    if (next !== undefined) setTimeout(() => void attempt(rest), next);
  };
  setTimeout(() => void attempt([1500, 5000, 15000]), 300);
}
