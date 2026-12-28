import "server-only";
import { getDb } from "@peregrine/database";
import { emailHash } from "@peregrine/database/email-crypto";
import { billingAccounts, duplicatePayments, founderActions, orders, users, vouchers, workspaces } from "@peregrine/database/schema";
import { and, count, desc, eq, gt, ilike, inArray, isNotNull, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { billingPeriods, isBillingPeriod, paidPlans } from "@/lib/billing/plans";
import { buildSegments, currentSubscription } from "@/lib/billing/subscription";
import { normalizeVoucherCode } from "@/lib/billing/vouchers";
import { midtransConfig } from "./midtrans";
import { cancelPendingUpgrades, closeAttempt } from "./order-payments";
import type { Transaction } from "./tasks";

/**
 * Data and actions for the private /founder dashboard: billing and accounts only, never the contents of customers'
 * workspaces. Callers must pass requireFounder() first.
 */
const endingSoonMs = 14 * 24 * 60 * 60 * 1000;
export const ordersPerPage = 50;
const monthStart = sql`date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta'`;
const lastMonthStart = sql`(date_trunc('month', now() at time zone 'Asia/Jakarta') - interval '1 month') at time zone 'Asia/Jakarta'`;

const record = (tx: Transaction, actorId: string, action: typeof founderActions.$inferInsert.action, target: string, detail?: string) =>
  tx.insert(founderActions).values({ actorId, action, target, detail });

export async function founderOverview(now = new Date()) {
  const db = getDb();
  const [[money], [people], [spaces], paid, duplicates, actions] = await Promise.all([
    // Orders later refunded in full are not revenue, so they drop out of the month they were paid in.
    db.select({
      thisMonth: sql<number>`coalesce(sum(${orders.amount}) filter (where ${orders.status} = 'paid' and ${orders.paidAt} >= ${monthStart}), 0)::float8`,
      lastMonth: sql<number>`coalesce(sum(${orders.amount}) filter (where ${orders.status} = 'paid' and ${orders.paidAt} >= ${lastMonthStart} and ${orders.paidAt} < ${monthStart}), 0)::float8`,
      refundedThisMonth: sql<number>`coalesce(sum(${orders.amount}) filter (where ${orders.status} = 'refunded' and ${orders.refundedAt} >= ${monthStart}), 0)::float8`,
      awaiting: sql<number>`count(*) filter (where ${orders.status} = 'pending' and ${orders.expiresAt} > now())::int`,
    }).from(orders),
    db.select({
      total: count(),
      thisMonth: sql<number>`count(*) filter (where ${users.createdAt} >= ${monthStart})::int`,
      lastMonth: sql<number>`count(*) filter (where ${users.createdAt} >= ${lastMonthStart} and ${users.createdAt} < ${monthStart})::int`,
      unverified: sql<number>`count(*) filter (where ${users.emailVerifiedAt} is null)::int`,
    }).from(users),
    db.select({ total: count() }).from(workspaces),
    db.select({
      accountId: orders.billingAccountId, plan: orders.plan, billingPeriod: orders.billingPeriod, kind: orders.kind, paidAt: orders.paidAt, status: orders.status,
      ownerName: users.name, ownerEmail: users.email,
    }).from(orders).innerJoin(billingAccounts, eq(billingAccounts.id, orders.billingAccountId)).innerJoin(users, eq(users.id, billingAccounts.ownerId))
      .where(and(inArray(orders.status, ["paid", "refunded"]), isNotNull(orders.paidAt))),
    db.select({ id: duplicatePayments.id, gatewayOrderId: duplicatePayments.gatewayOrderId, transactionId: duplicatePayments.transactionId, createdAt: duplicatePayments.createdAt, orderNumber: orders.orderNumber, amount: orders.amount })
      .from(duplicatePayments).innerJoin(orders, eq(orders.id, duplicatePayments.orderId)).where(isNull(duplicatePayments.resolvedAt)).orderBy(desc(duplicatePayments.createdAt)),
    db.select({ id: founderActions.id, action: founderActions.action, target: founderActions.target, detail: founderActions.detail, createdAt: founderActions.createdAt, actor: users.name })
      .from(founderActions).leftJoin(users, eq(users.id, founderActions.actorId)).orderBy(desc(founderActions.createdAt)).limit(10),
  ]);

  const accounts = new Map<string, typeof paid>();
  for (const order of paid) accounts.set(order.accountId, [...(accounts.get(order.accountId) ?? []), order]);
  const active = [...accounts].flatMap(([accountId, list]) => {
    const segments = buildSegments(list.flatMap((order) => isBillingPeriod(order.billingPeriod) && order.paidAt
      ? [{ plan: order.plan, billingPeriod: order.billingPeriod, kind: order.kind, paidAt: order.paidAt, refunded: order.status === "refunded" }] : []));
    const current = currentSubscription(segments, now);
    return current ? [{ accountId, planId: current.plan.id, planName: current.plan.name, paidUntil: current.paidUntil, ownerName: list[0].ownerName, ownerEmail: list[0].ownerEmail }] : [];
  });
  const config = midtransConfig();
  return {
    money, people, workspaces: spaces.total, duplicates, actions,
    activePlans: active.length,
    plans: paidPlans.map((plan) => ({ name: plan.name, accounts: active.filter((item) => item.planId === plan.id).length })),
    endingSoon: active.filter((item) => item.paidUntil.getTime() - now.getTime() <= endingSoonMs).sort((a, b) => a.paidUntil.getTime() - b.paidUntil.getTime()),
    payments: config ? (config.production ? "production" as const : "sandbox" as const) : "off" as const,
  };
}

export const orderFilters = ["all", "pending", "paid", "refunded", "expired", "cancelled"] as const;
export type OrderFilter = (typeof orderFilters)[number];

export async function founderOrders({ query, filter, page }: { query: string; filter: OrderFilter; page: number }) {
  const now = new Date();
  const conditions: (SQL | undefined)[] = [];
  if (query) {
    const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
    // Stored emails are encrypted, so only a complete address can be found.
    conditions.push(or(ilike(orders.orderNumber, pattern), ilike(workspaces.name, pattern), ilike(users.name, pattern), query.includes("@") ? eq(users.emailHash, emailHash(query)) : undefined));
  }
  if (filter === "pending") conditions.push(eq(orders.status, "pending"), gt(orders.expiresAt, now));
  else if (filter === "expired") conditions.push(or(eq(orders.status, "expired"), and(eq(orders.status, "pending"), lte(orders.expiresAt, now))));
  else if (filter !== "all") conditions.push(eq(orders.status, filter));

  const rows = await getDb().select({
    id: orders.id, orderNumber: orders.orderNumber, plan: orders.plan, kind: orders.kind, billingPeriod: orders.billingPeriod, amount: orders.amount, discountAmount: orders.discountAmount,
    storedStatus: orders.status, provider: orders.paymentProvider, reference: orders.paymentReference, createdAt: orders.createdAt, expiresAt: orders.expiresAt, paidAt: orders.paidAt, refundedAt: orders.refundedAt,
    voucher: vouchers.code, workspace: workspaces.name, buyerName: users.name, buyerEmail: users.email,
  }).from(orders).innerJoin(users, eq(users.id, orders.userId)).leftJoin(workspaces, eq(workspaces.id, orders.workspaceId)).leftJoin(vouchers, eq(vouchers.id, orders.voucherId))
    .where(and(...conditions)).orderBy(desc(orders.createdAt), desc(orders.id)).limit(ordersPerPage + 1).offset((page - 1) * ordersPerPage);
  return {
    more: rows.length > ordersPerPage,
    orders: rows.slice(0, ordersPerPage).map((row) => ({
      ...row, status: row.storedStatus === "pending" && row.expiresAt <= now ? "expired" as const : row.storedStatus,
      // An expired order can still be marked paid: a transfer may arrive late, and it is still money received.
      canMarkPaid: row.storedStatus === "pending", canMarkRefunded: row.storedStatus === "paid",
      planName: paidPlans.find((plan) => plan.id === row.plan)?.name ?? row.plan,
    })),
  };
}

export type FounderNotice =
  | "order-paid" | "order-refunded" | "voucher-created" | "voucher-stopped" | "voucher-resumed" | "duplicate-resolved"
  | "changed" | "already-paid" | "payment-open" | "invalid-note" | "invalid-voucher" | "voucher-exists";

/** Records a bank transfer or other payment received outside Midtrans, which starts the plan. */
export async function markOrderPaid(actorId: string, orderId: string, note: string): Promise<FounderNotice> {
  if (!z.uuid().safeParse(orderId).success) return "changed";
  const [order] = await getDb().select().from(orders).where(eq(orders.id, orderId));
  if (order?.status !== "pending") return "changed";
  // The buyer may also have an open virtual account; close it so the order cannot be paid a second time.
  const config = midtransConfig();
  const closed = config ? await closeAttempt(config, order) : "closed";
  if (closed !== "closed") return closed === "paid" ? "already-paid" : "payment-open";
  return getDb().transaction(async (tx) => {
    const [updated] = await tx.update(orders).set({ status: "paid", paidAt: new Date(), paymentProvider: "manual", paymentReference: note, snapToken: null, snapTokenExpiresAt: null })
      .where(and(eq(orders.id, order.id), eq(orders.status, "pending"), eq(orders.paymentAttempts, order.paymentAttempts))).returning({ id: orders.id });
    if (!updated) return "changed" as const;
    await record(tx, actorId, "order-paid", order.orderNumber, note);
    return "order-paid" as const;
  });
}

/** Records a refund sent outside Midtrans, which ends the plan the order bought. It does not move any money. */
export async function markOrderRefunded(actorId: string, orderId: string, note: string): Promise<FounderNotice> {
  if (!z.uuid().safeParse(orderId).success) return "changed";
  const refunded = await getDb().transaction(async (tx) => {
    const [order] = await tx.update(orders).set({ status: "refunded", refundedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, "paid"))).returning({ orderNumber: orders.orderNumber, billingAccountId: orders.billingAccountId });
    if (order) await record(tx, actorId, "order-refunded", order.orderNumber, note);
    return order;
  });
  if (!refunded) return "changed";
  await cancelPendingUpgrades(midtransConfig(), refunded.billingAccountId);
  return "order-refunded";
}

export async function resolveDuplicatePayment(actorId: string, id: string): Promise<FounderNotice> {
  if (!z.uuid().safeParse(id).success) return "changed";
  return getDb().transaction(async (tx) => {
    const [duplicate] = await tx.update(duplicatePayments).set({ resolvedAt: new Date() })
      .where(and(eq(duplicatePayments.id, id), isNull(duplicatePayments.resolvedAt))).returning();
    if (!duplicate) return "changed" as const;
    await record(tx, actorId, "duplicate-resolved", duplicate.gatewayOrderId, duplicate.transactionId);
    return "duplicate-resolved" as const;
  });
}

export async function founderVouchers() {
  const now = sql`now()`;
  return getDb().select({
    voucher: vouchers,
    used: sql<number>`count(${orders.id}) filter (where ${orders.status} in ('paid', 'refunded'))::int`,
    waiting: sql<number>`count(${orders.id}) filter (where ${orders.status} = 'pending' and ${orders.expiresAt} > ${now})::int`,
    discount: sql<number>`coalesce(sum(${orders.discountAmount}) filter (where ${orders.status} = 'paid'), 0)::float8`,
    revenue: sql<number>`coalesce(sum(${orders.amount}) filter (where ${orders.status} = 'paid'), 0)::float8`,
  }).from(vouchers).leftJoin(orders, eq(orders.voucherId, vouchers.id)).groupBy(vouchers.id).orderBy(desc(vouchers.createdAt));
}

const optional = (schema: z.ZodType) => z.preprocess((value) => (value === "" || value === null ? undefined : value), schema.optional());
const voucherSchema = z.object({
  code: z.string().transform(normalizeVoucherCode).pipe(z.string()),
  type: z.enum(["percent", "amount"]),
  value: z.coerce.number().int().min(1).max(100_000_000),
  maxUses: optional(z.coerce.number().int().min(1).max(1_000_000)) as z.ZodType<number | undefined>,
  /** Last valid day, in Jakarta. */
  lastDay: optional(z.iso.date()) as z.ZodType<string | undefined>,
  plans: z.array(z.enum(paidPlans.map((plan) => plan.id))),
  billingPeriods: z.array(z.enum(Object.keys(billingPeriods) as (keyof typeof billingPeriods)[])),
  note: optional(z.string().trim().max(200)) as z.ZodType<string | undefined>,
}).refine((voucher) => voucher.type === "amount" || voucher.value <= 99);

export async function createVoucher(actorId: string, input: unknown): Promise<FounderNotice> {
  const parsed = voucherSchema.safeParse(input);
  if (!parsed.success) return "invalid-voucher";
  const { code, type, value, maxUses, lastDay, plans, billingPeriods: periods, note } = parsed.data;
  const expiresAt = lastDay ? new Date(`${lastDay}T23:59:59+07:00`) : null;
  if (expiresAt && expiresAt <= new Date()) return "invalid-voucher";
  return getDb().transaction(async (tx) => {
    const [voucher] = await tx.insert(vouchers).values({
      code, note, percentOff: type === "percent" ? value : null, amountOff: type === "amount" ? value : null, maxUses, expiresAt,
      // Nothing ticked means valid for everything.
      plans: plans.length ? plans : null, billingPeriods: periods.length ? periods : null,
    }).onConflictDoNothing({ target: vouchers.code }).returning({ id: vouchers.id });
    if (!voucher) return "voucher-exists" as const;
    await record(tx, actorId, "voucher-created", code, type === "percent" ? `${value}%` : `Rp ${value.toLocaleString("id-ID")}`);
    return "voucher-created" as const;
  });
}

export async function setVoucherActive(actorId: string, id: string, active: boolean): Promise<FounderNotice> {
  if (!z.uuid().safeParse(id).success) return "changed";
  const action = active ? "voucher-resumed" as const : "voucher-stopped" as const;
  return getDb().transaction(async (tx) => {
    const [voucher] = await tx.update(vouchers).set({ active }).where(and(eq(vouchers.id, id), eq(vouchers.active, !active))).returning({ code: vouchers.code });
    if (!voucher) return "changed" as const;
    await record(tx, actorId, action, voucher.code);
    return action;
  });
}
