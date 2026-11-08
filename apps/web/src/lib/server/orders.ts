import "server-only";
import { getDb } from "@peregrine/database";
import { orders, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { and, count, desc, eq, gt, isNotNull } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { billingPeriods, findPaidPlan, isBillingPeriod, orderAmount, plans, type BillingPeriod, type PaidPlan } from "@/lib/billing/plans";
import { buildSegments, currentSubscription, upgradeQuote, type OrderKind } from "@/lib/billing/subscription";
import { requireUser } from "./auth";

/** How long a pending order and its payment instructions stay valid. */
const orderLifetimeMs = 3 * 24 * 60 * 60 * 1000;
/** Upgrade prices shrink as paid time runs down, so their quotes are short-lived. */
const upgradeLifetimeMs = 24 * 60 * 60 * 1000;
/** Error codes the checkout page turns into messages; codes keep free text out of URLs. */
export type OrderError = "invalid" | "not-admin" | "too-many-members";
const orderSchema = z.object({ workspaceId: z.uuid(), plan: z.string(), period: z.string() });

/** Human-friendly reference buyers quote in transfer notes and support chats, e.g. KK-20261108-7GQ2XM. */
function newOrderNumber(now: Date) {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const suffix = Array.from(randomBytes(6), (byte) => alphabet[byte % alphabet.length]).join("");
  return `KK-${now.toISOString().slice(0, 10).replaceAll("-", "")}-${suffix}`;
}

/** Creates a pending order for a workspace the signed-in user administers, or reuses an identical one still awaiting payment. */
export async function createOrder(input: unknown): Promise<{ orderId: string } | { error: OrderError }> {
  const user = await requireUser();
  const parsed = orderSchema.safeParse(input);
  const plan = findPaidPlan(parsed.data?.plan);
  if (!parsed.success || !plan || !isBillingPeriod(parsed.data.period)) return { error: "invalid" };
  const { workspaceId, period } = parsed.data;
  const db = getDb();

  const [membership] = await db.select({ role: workspaceMembers.role }).from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, user.id)));
  if (membership?.role !== "Admin") return { error: "not-admin" };

  const [{ members }] = await db.select({ members: count() }).from(workspaceMembers).where(eq(workspaceMembers.workspaceId, workspaceId));
  if (members > plan.upTo) return { error: "too-many-members" };

  const now = new Date();
  const price = await priceOrder(workspaceId, plan, period, now);
  const [existing] = await db.select({ id: orders.id }).from(orders).where(and(
    eq(orders.workspaceId, workspaceId), eq(orders.plan, plan.id), eq(orders.billingPeriod, price.billingPeriod),
    eq(orders.kind, price.kind), eq(orders.amount, price.amount), eq(orders.status, "pending"), gt(orders.expiresAt, now),
  )).limit(1);
  if (existing) return { orderId: existing.id };

  const [order] = await db.insert(orders).values({
    orderNumber: newOrderNumber(now), workspaceId, userId: user.id, plan: plan.id, billingPeriod: price.billingPeriod, kind: price.kind,
    memberLimit: plan.upTo, amount: price.amount, expiresAt: price.expiresAt,
  }).returning({ id: orders.id });
  return { orderId: order.id };
}

/** The workspace's paid time, derived from its paid orders. */
export async function workspaceSegments(workspaceId: string) {
  const paid = await getDb().select({ plan: orders.plan, billingPeriod: orders.billingPeriod, kind: orders.kind, paidAt: orders.paidAt })
    .from(orders).where(and(eq(orders.workspaceId, workspaceId), eq(orders.status, "paid"), isNotNull(orders.paidAt)));
  return buildSegments(paid.flatMap((order) => isBillingPeriod(order.billingPeriod) && order.paidAt
    ? [{ plan: order.plan, billingPeriod: order.billingPeriod, kind: order.kind, paidAt: order.paidAt }] : []));
}

export type OrderPrice = {
  kind: OrderKind; amount: number; billingPeriod: BillingPeriod; expiresAt: Date;
  current: ReturnType<typeof currentSubscription>; startsAt: Date; endsAt: Date | null;
};

/**
 * What ordering `plan` costs this workspace right now. A bigger plan during paid time is an upgrade priced as the
 * difference for the time left (same end date); anything else buys a new period that starts when paid time ends.
 */
export async function priceOrder(workspaceId: string, plan: PaidPlan, period: BillingPeriod, now = new Date()): Promise<OrderPrice> {
  const segments = await workspaceSegments(workspaceId);
  const current = currentSubscription(segments, now);
  const quote = upgradeQuote(segments, plan, now);
  if (quote) {
    // Never let an upgrade quote outlive the paid time it prices.
    const expiresAt = new Date(Math.min(now.getTime() + upgradeLifetimeMs, quote.paidUntil.getTime()));
    return { kind: "upgrade", amount: quote.amount, billingPeriod: quote.billingPeriod, expiresAt, current, startsAt: now, endsAt: quote.paidUntil };
  }
  const startsAt = current && current.paidUntil > now ? current.paidUntil : now;
  return { kind: "period", amount: orderAmount(plan, period), billingPeriod: period, expiresAt: new Date(now.getTime() + orderLifetimeMs), current, startsAt, endsAt: null };
}

/** Plan, paid-until date, member use, and recent orders for a workspace's billing settings. */
export async function workspaceBilling(workspaceId: string) {
  const db = getDb();
  const [segments, [{ members }], recent] = await Promise.all([
    workspaceSegments(workspaceId),
    db.select({ members: count() }).from(workspaceMembers).where(eq(workspaceMembers.workspaceId, workspaceId)),
    db.select({ id: orders.id, orderNumber: orders.orderNumber, plan: orders.plan, kind: orders.kind, billingPeriod: orders.billingPeriod, amount: orders.amount, status: orders.status, expiresAt: orders.expiresAt, createdAt: orders.createdAt, paidAt: orders.paidAt })
      .from(orders).where(eq(orders.workspaceId, workspaceId)).orderBy(desc(orders.createdAt)).limit(10),
  ]);
  const now = new Date();
  return {
    current: currentSubscription(segments, now), members,
    orders: recent.map((order) => ({ ...order, status: order.status === "pending" && order.expiresAt <= now ? "expired" as const : order.status, planName: findPaidPlan(order.plan)?.name ?? order.plan })),
  };
}

/** An order as its workspace's admins see it, or null when it does not exist or the user may not view it. */
export async function getOrderForUser(orderId: string, userId: string) {
  if (!z.uuid().safeParse(orderId).success) return null;
  const [row] = await getDb()
    .select({ order: orders, workspaceName: workspaces.name, workspaceSlug: workspaces.slug })
    .from(orders)
    .innerJoin(workspaces, eq(workspaces.id, orders.workspaceId))
    .innerJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, orders.workspaceId), eq(workspaceMembers.userId, userId), eq(workspaceMembers.role, "Admin")))
    .where(eq(orders.id, orderId))
    .limit(1);
  if (!row) return null;
  const plan = findPaidPlan(row.order.plan);
  const period = isBillingPeriod(row.order.billingPeriod) ? billingPeriods[row.order.billingPeriod] : null;
  if (!plan || !period) return null;
  const expired = row.order.status === "pending" && row.order.expiresAt <= new Date();
  return { ...row.order, status: expired ? "expired" as const : row.order.status, plan, period, workspaceName: row.workspaceName, workspaceSlug: row.workspaceSlug };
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

/** Workspaces the user administers, with member counts so checkout can rule out plans that are too small. */
export async function orderableWorkspaces(userId: string) {
  const memberCount = getDb().$with("member_count").as(
    getDb().select({ workspaceId: workspaceMembers.workspaceId, members: count().as("members") }).from(workspaceMembers).groupBy(workspaceMembers.workspaceId),
  );
  return getDb().with(memberCount)
    .select({ id: workspaces.id, name: workspaces.name, members: memberCount.members })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .innerJoin(memberCount, eq(memberCount.workspaceId, workspaces.id))
    .where(and(eq(workspaceMembers.userId, userId), eq(workspaceMembers.role, "Admin")))
    .orderBy(workspaces.createdAt);
}

/** Only checkout pages may be used as a post-login destination, so the login form cannot become an open redirect. */
export function safeCheckoutPath(next: unknown) {
  return typeof next === "string" && /^\/pesan(\/[0-9a-f-]{36})?(\?[\w=&%.-]*)?$/.test(next) ? next : null;
}

/** The member limit in force for a workspace: its paid plan's, or Gratis's when nothing is paid for now. */
export async function workspaceMemberLimit(workspaceId: string) {
  const current = currentSubscription(await workspaceSegments(workspaceId));
  return { limit: current?.plan.upTo ?? plans[0].upTo, planName: current?.plan.name ?? plans[0].name };
}
