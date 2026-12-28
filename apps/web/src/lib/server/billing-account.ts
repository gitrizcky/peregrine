import "server-only";
import { getDb } from "@peregrine/database";
import { attachments, billingAccounts, issues, orders, teams, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { isBillingPeriod, plans, type Plan } from "@/lib/billing/plans";
import { buildSegments, currentSubscription } from "@/lib/billing/subscription";
import { ServiceError } from "./errors";
import type { Transaction } from "./tasks";

/**
 * A subscription belongs to a billing account and covers all of its workspaces (decided 2026-11-09):
 * - the plan's member limit counts unique people across the account's workspaces;
 * - the first `plan.workspaces` workspaces stay editable and the rest are read-only, so a lapsed or downgraded
 *   account keeps its data. Writability is derived on each request, so paid time running out needs no job.
 */
type Connection = ReturnType<typeof getDb> | Transaction;

export const readOnlyMessage =
  "This workspace is read-only because the billing plan's workspace limit is reached. An owner can upgrade or choose which workspaces stay active in Settings → Plan & billing.";

/** The account a user's new workspaces join: the oldest one they own, created on first use. */
export async function ownedBillingAccount(tx: Transaction, ownerId: string) {
  // Serialise per owner so two first workspaces cannot each create an account.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"billing-owner:" + ownerId}, 0))`);
  const [existing] = await tx.select({ id: billingAccounts.id }).from(billingAccounts)
    .where(eq(billingAccounts.ownerId, ownerId)).orderBy(asc(billingAccounts.createdAt), asc(billingAccounts.id)).limit(1);
  if (existing) return existing.id;
  const [created] = await tx.insert(billingAccounts).values({ ownerId }).returning({ id: billingAccounts.id });
  return created.id;
}

/** Serialises seat-changing writes for an account; replaces the former per-workspace "members:" lock. */
export async function lockAccountMembers(tx: Transaction, accountId: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"members:" + accountId}, 0))`);
}

export async function workspaceAccountId(workspaceId: string, db: Connection = getDb()) {
  const [row] = await db.select({ id: workspaces.billingAccountId }).from(workspaces).where(eq(workspaces.id, workspaceId));
  if (!row) throw new ServiceError(404, "NOT_FOUND", "Workspace not found.");
  return row.id;
}

/** The account's paid time, derived from its paid orders. Refunded ones are passed along to void upgrades built on them. */
export async function accountSegments(accountId: string, db: Connection = getDb()) {
  const paid = await db.select({ plan: orders.plan, billingPeriod: orders.billingPeriod, kind: orders.kind, paidAt: orders.paidAt, status: orders.status })
    .from(orders).where(and(eq(orders.billingAccountId, accountId), inArray(orders.status, ["paid", "refunded"]), isNotNull(orders.paidAt)));
  return buildSegments(paid.flatMap((order) => isBillingPeriod(order.billingPeriod) && order.paidAt
    ? [{ plan: order.plan, billingPeriod: order.billingPeriod, kind: order.kind, paidAt: order.paidAt, refunded: order.status === "refunded" }] : []));
}

/** The plan in force for an account now: its paid plan, or Gratis. */
export async function accountPlan(accountId: string, db: Connection = getDb(), now = new Date()): Promise<{ plan: Plan; paidUntil: Date | null }> {
  const current = currentSubscription(await accountSegments(accountId, db), now);
  return { plan: current?.plan ?? plans[0], paidUntil: current?.paidUntil ?? null };
}

/** Unique people across all of the account's workspaces. */
export async function accountMemberCount(accountId: string, db: Connection = getDb()) {
  const [{ members }] = await db.select({ members: sql<number>`count(distinct ${workspaceMembers.userId})::int` })
    .from(workspaceMembers).innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(eq(workspaces.billingAccountId, accountId));
  return members;
}

/** The account's workspaces in priority order, each marked active (editable) or read-only for the given quota. */
export async function accountWorkspaces(accountId: string, quota: number, db: Connection = getDb()) {
  const rows = await db.select({ id: workspaces.id, name: workspaces.name, slug: workspaces.slug, billingRank: workspaces.billingRank, createdAt: workspaces.createdAt })
    .from(workspaces).where(eq(workspaces.billingAccountId, accountId))
    .orderBy(sql`${workspaces.billingRank} asc nulls last`, asc(workspaces.createdAt), asc(workspaces.id));
  return rows.map((row, index) => ({ ...row, active: index < quota }));
}

/** Member and workspace limits for the account a workspace belongs to. */
export async function workspaceLimits(workspaceId: string, db: Connection = getDb()) {
  const accountId = await workspaceAccountId(workspaceId, db);
  const { plan } = await accountPlan(accountId, db);
  return { accountId, plan, limit: plan.upTo, planName: plan.name, workspaceLimit: plan.workspaces };
}

/** Bytes of uploaded files currently stored in a workspace, against the plan's allowance (shared per workspace). */
export async function workspaceStorage(workspaceId: string, db: Connection = getDb()) {
  const { plan } = await workspaceLimits(workspaceId, db);
  const [{ used }] = await db.select({ used: sql<number>`coalesce(sum(${attachments.size}), 0)::float8` })
    .from(attachments).innerJoin(issues, eq(issues.id, attachments.issueId)).innerJoin(teams, eq(teams.id, issues.teamId))
    .where(and(eq(teams.workspaceId, workspaceId), eq(attachments.type, "file")));
  return { used, limit: plan.storageGb * 1024 ** 3, planName: plan.name };
}

export const storageFullMessage = (planName: string, limitGb: number) =>
  `Storage is full: the ${planName} plan includes ${limitGb} GB per workspace. Delete files or upgrade in Settings → Plan & billing.`;

export async function workspaceWritable(workspaceId: string, db: Connection = getDb()) {
  const { accountId, workspaceLimit } = await workspaceLimits(workspaceId, db);
  const list = await accountWorkspaces(accountId, workspaceLimit, db);
  return list.find((item) => item.id === workspaceId)?.active ?? false;
}

export async function assertWorkspaceWritable(workspaceId: string, db: Connection = getDb()) {
  if (!(await workspaceWritable(workspaceId, db))) throw new ServiceError(403, "READ_ONLY", readOnlyMessage);
}

/** Workspace quota of the account a user's new workspaces would join, without creating one. */
export async function ownerWorkspaceQuota(ownerId: string, db: Connection = getDb()) {
  const [account] = await db.select({ id: billingAccounts.id }).from(billingAccounts)
    .where(eq(billingAccounts.ownerId, ownerId)).orderBy(asc(billingAccounts.createdAt), asc(billingAccounts.id)).limit(1);
  if (!account) return { plan: plans[0] as Plan, used: 0, billingSlug: null };
  const { plan } = await accountPlan(account.id, db);
  const list = await accountWorkspaces(account.id, plan.workspaces, db);
  return { plan, used: list.length, billingSlug: list.find((item) => item.active)?.slug ?? list[0]?.slug ?? null };
}

/**
 * Lets the account owner choose which workspaces stay editable when the account has more than its quota.
 * Chosen workspaces are ranked in the given order; the rest fall back to oldest-first after them.
 */
export async function chooseActiveWorkspaces(actorId: string, workspaceId: string, activeIds: string[]) {
  return getDb().transaction(async (tx) => {
    const accountId = await workspaceAccountId(workspaceId, tx);
    const [account] = await tx.select({ ownerId: billingAccounts.ownerId }).from(billingAccounts).where(eq(billingAccounts.id, accountId)).for("update");
    if (account?.ownerId !== actorId) return { error: "Only the billing account owner can choose active workspaces." };
    const { plan } = await accountPlan(accountId, tx);
    const ids = [...new Set(activeIds)];
    if (!ids.length || ids.length > plan.workspaces) return { error: `Choose between 1 and ${plan.workspaces} workspaces.` };
    const owned = await tx.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.billingAccountId, accountId));
    const ownedIds = new Set(owned.map((row) => row.id));
    if (ids.some((id) => !ownedIds.has(id))) return { error: "Choose workspaces from this billing account." };
    await tx.update(workspaces).set({ billingRank: null }).where(eq(workspaces.billingAccountId, accountId));
    for (const [index, id] of ids.entries()) await tx.update(workspaces).set({ billingRank: index + 1 }).where(eq(workspaces.id, id));
    return { success: true as const };
  });
}
