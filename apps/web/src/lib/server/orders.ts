import "server-only";
import { getDb } from "@peregrine/database";
import { orders, vouchers, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { billingPeriods, findPaidPlan, isBillingPeriod, orderAmount, type BillingPeriod, type PaidPlan } from "@/lib/billing/plans";
import { currentSubscription, upgradeQuote, type OrderKind } from "@/lib/billing/subscription";
import type { VoucherError } from "@/lib/billing/vouchers";
import { requireUser } from "./auth";
import { accountMemberCount, accountPlan, accountSegments, accountWorkspaces, workspaceAccountId } from "./billing-account";
import { checkVoucher } from "./vouchers";

/** How long a pending order and its payment instructions stay valid. */
const orderLifetimeMs = 3 * 24 * 60 * 60 * 1000;
/** Upgrade prices shrink as paid time runs down, so their quotes are short-lived. */
const upgradeLifetimeMs = 24 * 60 * 60 * 1000;
/** Error codes the checkout page turns into messages; codes keep free text out of URLs. */
export type OrderError = "invalid" | "not-admin" | "too-many-members" | "renewal-too-early" | VoucherError;
/**
 * While paid time remains, only upgrades can be ordered. A renewal or a smaller plan (which would only start
 * after the paid time ends, with no refund) opens this many days before the paid time ends.
 */
export const renewalWindowDays = 30;
const orderSchema = z.object({ workspaceId: z.uuid(), plan: z.string(), period: z.string(), voucher: z.string().optional() });

/** Human-friendly reference buyers quote in transfer notes and support chats, e.g. KK-20261108-7GQ2XM. */
function newOrderNumber(now: Date) {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const suffix = Array.from(randomBytes(6), (byte) => alphabet[byte % alphabet.length]).join("");
  return `KK-${now.toISOString().slice(0, 10).replaceAll("-", "")}-${suffix}`;
}

/**
 * Creates a pending order for the billing account of a workspace the signed-in user administers, or reuses an
 * identical one still awaiting payment. The plan then covers every workspace in that account.
 * `replace` names this account's other unpaid order holding the same voucher: withdraw it, then try again
 * (placeOrder in order-payments.ts does both).
 */
export async function createOrder(input: unknown): Promise<{ orderId: string } | { error: OrderError } | { replace: string }> {
  const user = await requireUser();
  const parsed = orderSchema.safeParse(input);
  const plan = findPaidPlan(parsed.data?.plan);
  if (!parsed.success || !plan || !isBillingPeriod(parsed.data.period)) return { error: "invalid" };
  const { workspaceId, period } = parsed.data;
  const db = getDb();

  const [membership] = await db.select({ role: workspaceMembers.role }).from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, user.id)));
  if (membership?.role !== "Admin") return { error: "not-admin" };

  const accountId = await workspaceAccountId(workspaceId, db);
  if (await accountMemberCount(accountId, db) > plan.upTo) return { error: "too-many-members" };

  const now = new Date();
  const price = await priceOrder(workspaceId, plan, period, now);
  if (price.renewalOpensAt && price.renewalOpensAt > now) return { error: "renewal-too-early" };
  const values = {
    orderNumber: newOrderNumber(now), billingAccountId: accountId, workspaceId, userId: user.id, plan: plan.id, billingPeriod: price.billingPeriod, kind: price.kind,
    memberLimit: plan.upTo, amount: price.amount, expiresAt: price.expiresAt,
  };
  if (parsed.data.voucher) {
    const code = parsed.data.voucher;
    return db.transaction(async (tx) => {
      const check = await checkVoucher(code, { accountId, plan, period: price.billingPeriod, kind: price.kind, price: price.amount }, now, tx);
      if ("error" in check) return check;
      const { heldBy } = check;
      if (heldBy) {
        const same = heldBy.plan === plan.id && heldBy.billingPeriod === price.billingPeriod && heldBy.amount === check.amount;
        return same ? { orderId: heldBy.id } : { replace: heldBy.id };
      }
      const [order] = await tx.insert(orders).values({ ...values, amount: check.amount, discountAmount: check.discount, voucherId: check.voucher.id }).returning({ id: orders.id });
      return { orderId: order.id };
    });
  }

  const [existing] = await db.select({ id: orders.id }).from(orders).where(and(
    eq(orders.billingAccountId, accountId), eq(orders.plan, plan.id), eq(orders.billingPeriod, price.billingPeriod),
    eq(orders.kind, price.kind), eq(orders.amount, price.amount), isNull(orders.voucherId), eq(orders.status, "pending"), gt(orders.expiresAt, now),
  )).limit(1);
  if (existing) return { orderId: existing.id };

  const [order] = await db.insert(orders).values(values).returning({ id: orders.id });
  return { orderId: order.id };
}

export type OrderPrice = {
  kind: OrderKind; amount: number; billingPeriod: BillingPeriod; expiresAt: Date;
  current: ReturnType<typeof currentSubscription>; startsAt: Date; endsAt: Date | null;
  /** For a renewal or smaller plan during paid time: when it may be ordered. */
  renewalOpensAt: Date | null;
};

/**
 * What ordering `plan` costs the workspace's billing account right now. A bigger plan during paid time is an upgrade priced as the
 * difference for the time left (same end date); anything else buys a new period that starts when paid time ends.
 */
export async function priceOrder(workspaceId: string, plan: PaidPlan, period: BillingPeriod, now = new Date()): Promise<OrderPrice> {
  const segments = await accountSegments(await workspaceAccountId(workspaceId));
  const current = currentSubscription(segments, now);
  const quote = upgradeQuote(segments, plan, now);
  if (quote) {
    // Never let an upgrade quote outlive the paid time it prices.
    const expiresAt = new Date(Math.min(now.getTime() + upgradeLifetimeMs, quote.paidUntil.getTime()));
    return { kind: "upgrade", amount: quote.amount, billingPeriod: quote.billingPeriod, expiresAt, current, startsAt: now, endsAt: quote.paidUntil, renewalOpensAt: null };
  }
  const startsAt = current && current.paidUntil > now ? current.paidUntil : now;
  const renewalOpensAt = current ? new Date(current.paidUntil.getTime() - renewalWindowDays * 86_400_000) : null;
  return { renewalOpensAt, kind: "period", amount: orderAmount(plan, period), billingPeriod: period, expiresAt: new Date(now.getTime() + orderLifetimeMs), current, startsAt, endsAt: null };
}

/** Plan, paid-until date, seat and workspace use, and recent orders for the billing account of a workspace. */
export async function workspaceBilling(workspaceId: string, userId: string) {
  const db = getDb();
  const accountId = await workspaceAccountId(workspaceId, db);
  const now = new Date();
  const [segments, { plan }, members, recent, owner] = await Promise.all([
    accountSegments(accountId, db),
    accountPlan(accountId, db, now),
    accountMemberCount(accountId, db),
    db.select({ id: orders.id, orderNumber: orders.orderNumber, plan: orders.plan, kind: orders.kind, billingPeriod: orders.billingPeriod, amount: orders.amount, status: orders.status, expiresAt: orders.expiresAt, createdAt: orders.createdAt, paidAt: orders.paidAt })
      .from(orders).where(eq(orders.billingAccountId, accountId)).orderBy(desc(orders.createdAt)).limit(10),
    db.execute<{ owner: boolean }>(sql`select owner_id = ${userId}::uuid as owner from peregrine.billing_accounts where id = ${accountId}::uuid`),
  ]);
  const list = await accountWorkspaces(accountId, plan.workspaces, db);
  return {
    current: currentSubscription(segments, now), members, memberLimit: plan.upTo, workspaceLimit: plan.workspaces, planName: plan.name,
    isOwner: owner[0]?.owner === true,
    workspaces: list.map(({ id, name, slug, active, billingRank }) => ({ id, name, slug, active, pinned: billingRank !== null })),
    orders: recent.map((order) => ({ ...order, status: order.status === "pending" && order.expiresAt <= now ? "expired" as const : order.status, planName: findPaidPlan(order.plan)?.name ?? order.plan })),
  };
}

/**
 * An order as the admins of its billing account's workspaces see it, or null when it does not exist or the user
 * may not view it. Names the workspace it was ordered from when the user administers it, otherwise one they do.
 */
export async function getOrderForUser(orderId: string, userId: string) {
  if (!z.uuid().safeParse(orderId).success) return null;
  const [row] = await getDb()
    .select({ order: orders, voucherCode: vouchers.code, workspaceName: workspaces.name, workspaceSlug: workspaces.slug })
    .from(orders)
    .innerJoin(workspaces, eq(workspaces.billingAccountId, orders.billingAccountId))
    .innerJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, workspaces.id), eq(workspaceMembers.userId, userId), eq(workspaceMembers.role, "Admin")))
    .leftJoin(vouchers, eq(vouchers.id, orders.voucherId))
    .where(eq(orders.id, orderId))
    .orderBy(sql`coalesce(${workspaces.id} = ${orders.workspaceId}, false) desc`, workspaces.createdAt)
    .limit(1);
  if (!row) return null;
  const plan = findPaidPlan(row.order.plan);
  const period = isBillingPeriod(row.order.billingPeriod) ? billingPeriods[row.order.billingPeriod] : null;
  if (!plan || !period) return null;
  const expired = row.order.status === "pending" && row.order.expiresAt <= new Date();
  return { ...row.order, status: expired ? "expired" as const : row.order.status, plan, period, voucherCode: row.voucherCode, workspaceName: row.workspaceName, workspaceSlug: row.workspaceSlug };
}

/**
 * Bank transfer and QRIS details shown on the order page, configured per deployment.
 * Returns null for a method that is not configured, so the page never shows placeholder account numbers.
 */
export function manualPaymentDetails() {
  const bank = process.env.PAYMENT_BANK_NAME && process.env.PAYMENT_BANK_ACCOUNT_NUMBER && process.env.PAYMENT_BANK_ACCOUNT_NAME
    ? { name: process.env.PAYMENT_BANK_NAME, accountNumber: process.env.PAYMENT_BANK_ACCOUNT_NUMBER, accountName: process.env.PAYMENT_BANK_ACCOUNT_NAME }
    : null;
  const qrisImageUrl = process.env.PAYMENT_QRIS_IMAGE_URL || null;
  return { bank, qrisImageUrl };
}

/**
 * Workspaces the user administers, with their billing account's pooled member count and workspace count,
 * so checkout can rule out plans that are too small.
 */
export async function orderableWorkspaces(userId: string) {
  const rows = await getDb().execute<{ id: string; name: string; account_id: string; members: number; workspaces: number }>(sql`
    select w.id, w.name, w.billing_account_id as account_id,
      (select count(distinct m.user_id)::int from peregrine.workspace_members m join peregrine.workspaces aw on aw.id = m.workspace_id
        where aw.billing_account_id = w.billing_account_id) as members,
      (select count(*)::int from peregrine.workspaces aw where aw.billing_account_id = w.billing_account_id) as workspaces
    from peregrine.workspace_members me join peregrine.workspaces w on w.id = me.workspace_id
    where me.user_id = ${userId}::uuid and me.role = 'Admin'
    order by w.created_at`);
  return rows.map((row) => ({ id: row.id, name: row.name, accountId: row.account_id, members: row.members, workspaces: row.workspaces }));
}

/** Only checkout pages and /founder may be used as a post-login destination, so the login form cannot become an open redirect. */
export function safeCheckoutPath(next: unknown) {
  return typeof next === "string" && /^(\/pesan(\/[0-9a-f-]{36})?(\?[\w=&%.-]*)?|\/founder)$/.test(next) ? next : null;
}
