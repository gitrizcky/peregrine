import "server-only";
import { getDb } from "@peregrine/database";
import { orders, vouchers } from "@peregrine/database/schema";
import { and, eq, gt, inArray, or } from "drizzle-orm";
import type { BillingPeriod, PaidPlan } from "@/lib/billing/plans";
import type { OrderKind } from "@/lib/billing/subscription";
import { applyVoucher, normalizeVoucherCode, type VoucherError } from "@/lib/billing/vouchers";
import type { Transaction } from "./tasks";

type VoucherRow = typeof vouchers.$inferSelect;
export type VoucherOrder = { accountId: string; plan: PaidPlan; period: BillingPeriod; kind: OrderKind; price: number };
export type VoucherCheck =
  | { error: VoucherError }
  | {
      voucher: VoucherRow; amount: number; discount: number;
      /** This account's unpaid order already holding the voucher; it must be withdrawn before another can use it. */
      heldBy: { id: string; plan: string; billingPeriod: string; amount: number } | null;
    };

/**
 * Whether a voucher can be used for an order, and what the order then costs. Uses are counted from orders, never
 * stored: a paid or refunded order uses the voucher for good, an unpaid one only until it expires or is cancelled.
 * Pass a transaction to lock the voucher, so simultaneous orders cannot exceed its limit.
 */
export async function checkVoucher(input: unknown, order: VoucherOrder, now = new Date(), tx?: Transaction): Promise<VoucherCheck> {
  const code = normalizeVoucherCode(input);
  if (!code) return { error: "voucher-invalid" };
  const db = tx ?? getDb();
  const query = db.select().from(vouchers).where(eq(vouchers.code, code));
  const [voucher] = tx ? await query.for("update") : await query;
  if (!voucher?.active || (voucher.startsAt && voucher.startsAt > now)) return { error: "voucher-invalid" };
  if (voucher.expiresAt && voucher.expiresAt <= now) return { error: "voucher-expired" };
  if (order.kind === "upgrade") return { error: "voucher-upgrade" };
  if ((voucher.plans && !voucher.plans.includes(order.plan.id)) || (voucher.billingPeriods && !voucher.billingPeriods.includes(order.period))) return { error: "voucher-not-applicable" };

  const uses = await db.select({ id: orders.id, accountId: orders.billingAccountId, status: orders.status, plan: orders.plan, billingPeriod: orders.billingPeriod, amount: orders.amount })
    .from(orders).where(and(eq(orders.voucherId, voucher.id), or(inArray(orders.status, ["paid", "refunded"]), and(eq(orders.status, "pending"), gt(orders.expiresAt, now)))));
  const own = uses.filter((use) => use.accountId === order.accountId);
  if (own.some((use) => use.status !== "pending")) return { error: "voucher-used" };
  if (voucher.maxUses !== null && uses.length - own.length >= voucher.maxUses) return { error: "voucher-used-up" };
  const { amount, discount } = applyVoucher(order.price, voucher);
  if (discount <= 0) return { error: "voucher-not-applicable" };
  return { voucher, amount, discount, heldBy: own[0] ?? null };
}
