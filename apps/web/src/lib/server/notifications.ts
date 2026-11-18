import "server-only";
import { getDb } from "@peregrine/database";
import { issues, notificationPreferences, statuses, teams, userNotifications } from "@peregrine/database/schema";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import type { Transaction } from "./tasks";
import { pushNotificationsAfterCommit } from "./web-push";

export type NotificationKind = "assignment" | "mention" | "status_change";
export type NotificationCandidate = { userId: string; issueId: string; kind: NotificationKind; detail?: string | null };

const DETAIL_MAX = 200;

export function excerpt(text: string) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > DETAIL_MAX ? `${flat.slice(0, DETAIL_MAX - 1)}…` : flat;
}

/**
 * Records notifications inside the caller's transaction so they commit or roll back with the change that caused them.
 * Never notifies the actor about their own action, and honours each recipient's assignment/mention preferences
 * (status changes follow the "assignments" preference). Recipients are de-duplicated per issue and kind.
 */
export async function notifyTx(tx: Transaction, actor: string, candidates: NotificationCandidate[]) {
  const unique = new Map<string, NotificationCandidate>();
  for (const candidate of candidates) {
    if (candidate.userId === actor) continue;
    unique.set(`${candidate.userId}:${candidate.issueId}:${candidate.kind}`, candidate);
  }
  if (!unique.size) return;
  const recipients = [...new Set([...unique.values()].map((candidate) => candidate.userId))];
  const preferences = await tx.select().from(notificationPreferences).where(inArray(notificationPreferences.userId, recipients));
  const byUser = new Map(preferences.map((row) => [row.userId, row]));
  const rows = [...unique.values()]
    .filter((candidate) => {
      const preference = byUser.get(candidate.userId);
      if (!preference) return true;
      return candidate.kind === "mention" ? preference.mentions : preference.assignments;
    })
    .map((candidate) => ({ ...candidate, actorId: actor }));
  if (!rows.length) return;
  const inserted = await tx.insert(userNotifications).values(rows).returning({ id: userNotifications.id });
  pushNotificationsAfterCommit(inserted.map((row) => row.id));
}

export async function listNotifications(userId: string, workspaceId: string) {
  const rows = await getDb()
    .select({
      id: userNotifications.id,
      issueId: userNotifications.issueId,
      issueIdentifier: issues.identifier,
      issueTitle: issues.title,
      actorId: userNotifications.actorId,
      kind: userNotifications.kind,
      detail: userNotifications.detail,
      readAt: userNotifications.readAt,
      createdAt: userNotifications.createdAt,
    })
    .from(userNotifications)
    .innerJoin(issues, eq(issues.id, userNotifications.issueId))
    .innerJoin(teams, eq(teams.id, issues.teamId))
    .where(and(eq(userNotifications.userId, userId), eq(teams.workspaceId, workspaceId)))
    .orderBy(desc(userNotifications.createdAt))
    .limit(50);
  return rows.map((row) => ({
    id: row.id,
    issueId: row.issueId,
    issueIdentifier: row.issueIdentifier,
    issueTitle: row.issueTitle,
    actorId: row.actorId,
    kind: row.kind,
    detail: row.detail,
    read: row.readAt !== null,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function markNotificationsRead(userId: string, ids?: string[]) {
  const conditions = [eq(userNotifications.userId, userId), isNull(userNotifications.readAt)];
  if (ids) {
    if (!ids.length) return;
    conditions.push(inArray(userNotifications.id, ids));
  }
  await getDb().update(userNotifications).set({ readAt: new Date() }).where(and(...conditions));
}

export async function statusName(tx: Transaction, statusId: string) {
  const [status] = await tx.select({ name: statuses.name }).from(statuses).where(eq(statuses.id, statusId));
  return status?.name ?? null;
}
