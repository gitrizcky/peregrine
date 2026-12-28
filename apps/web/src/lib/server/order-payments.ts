import "server-only";
import { getDb } from "@peregrine/database";
import { duplicatePayments, orders } from "@peregrine/database/schema";
import { and, eq, isNull, ne, not, sql } from "drizzle-orm";
import { requireUser } from "./auth";
import {
  createSnapTransaction, expireTransaction, fetchTransactionStatus, midtransConfig, orderNumberFromGatewayId, paymentOutcome, validSignature,
  type MidtransConfig, type MidtransStatus,
} from "./midtrans";
import { createOrder, getOrderForUser, type OrderError } from "./orders";

type OrderRow = typeof orders.$inferSelect;
type PayableOrder = Pick<OrderRow, "id" | "amount" | "gatewayOrderId">;
/** Snap tokens live 24 hours; renew a little early so a buyer never opens a dead popup. */
const snapTokenLifetimeMs = 23 * 60 * 60 * 1000;

export type SnapTokenResult = { token: string } | { paid: true } | { error: "unavailable" | "not-payable" | "gateway" };

/** Returns a Snap token for a pending order the user administers, reusing the current one while it is valid. */
export async function snapTokenForOrder(orderId: string): Promise<SnapTokenResult> {
  const config = midtransConfig();
  if (!config) return { error: "unavailable" };
  const user = await requireUser();
  const order = await getOrderForUser(orderId, user.id);
  if (!order || order.status !== "pending") return { error: "not-payable" };
  const now = new Date();
  if (order.snapToken && order.snapTokenExpiresAt && order.snapTokenExpiresAt > now) return { token: order.snapToken };

  // An earlier attempt may already be paid, or its virtual account may outlive the Snap token. Close it before
  // opening another, so one order never has two payable attempts.
  const closed = await closeAttempt(config, order);
  if (closed === "paid") return { paid: true };
  if (closed === "open") return { error: "gateway" };

  // Matching the attempt count lets only one of two simultaneous requests open the next attempt.
  const [attempt] = await getDb().update(orders)
    .set({ paymentAttempts: sql`${orders.paymentAttempts} + 1`, gatewayOrderId: sql`${orders.orderNumber} || '-' || (${orders.paymentAttempts} + 1)`, snapToken: null, snapTokenExpiresAt: null })
    .where(and(eq(orders.id, order.id), eq(orders.status, "pending"), eq(orders.paymentAttempts, order.paymentAttempts)))
    .returning({ gatewayOrderId: orders.gatewayOrderId });
  if (!attempt?.gatewayOrderId) return { error: "gateway" };

  try {
    const token = await createSnapTransaction(config, {
      gatewayOrderId: attempt.gatewayOrderId, amount: order.amount, itemId: order.kind === "upgrade" ? `upgrade-${order.plan.id}` : `${order.plan.id}-${order.billingPeriod}`,
      itemName: order.kind === "upgrade" ? `KanbanKita upgrade ke ${order.plan.name}` : `KanbanKita ${order.plan.name} ${order.period.label}`, customer: { name: user.name, email: user.email },
      expiresAt: order.expiresAt, finishUrl: `${process.env.APP_URL ?? "https://kanbankita.my.id"}/pesan/${order.id}`,
    }, now);
    const expiresAt = new Date(Math.min(now.getTime() + snapTokenLifetimeMs, order.expiresAt.getTime()));
    await getDb().update(orders).set({ snapToken: token, snapTokenExpiresAt: expiresAt })
      .where(and(eq(orders.id, order.id), eq(orders.gatewayOrderId, attempt.gatewayOrderId)));
    return { token };
  } catch (error) {
    console.error("Midtrans Snap token request failed", error);
    return { error: "gateway" };
  }
}

export type ChangeMethodResult = { ok: true } | { paid: true } | { error: "unavailable" | "not-payable" | "gateway" };

/**
 * Lets the buyer pick another payment method after one was chosen (e.g. a BCA virtual account was issued).
 * Midtrans binds a transaction to its method, so the current attempt is expired (its VA or QR code stops
 * accepting money) and its token dropped; the next "Bayar sekarang" opens a new attempt with every method.
 * If the old attempt was paid in the meantime, Midtrans refuses to expire it and the order is marked paid instead.
 */
export async function changePaymentMethod(orderId: string): Promise<ChangeMethodResult> {
  const config = midtransConfig();
  if (!config) return { error: "unavailable" };
  const user = await requireUser();
  const order = await getOrderForUser(orderId, user.id);
  if (!order || order.status !== "pending") return { error: "not-payable" };
  if (!order.gatewayOrderId) return { ok: true };

  const closed = await closeAttempt(config, order);
  if (closed === "paid") return { paid: true };
  if (closed === "open") return { error: "gateway" };
  // A transaction that never existed (popup opened, no method chosen) or one now expired: start over.
  await getDb().update(orders).set({ snapToken: null, snapTokenExpiresAt: null })
    .where(and(eq(orders.id, order.id), eq(orders.gatewayOrderId, order.gatewayOrderId)));
  return { ok: true };
}

/**
 * Makes sure an order's current attempt can no longer be paid. "open" means that could not be confirmed (Midtrans
 * unreachable, or a card payment under review), so no new attempt may be started yet.
 */
export async function closeAttempt(config: MidtransConfig, order: PayableOrder): Promise<"paid" | "open" | "closed"> {
  if (!order.gatewayOrderId) return "closed";
  try {
    let outcome = await syncOrder(config, order);
    if (outcome === "pending") {
      await expireTransaction(config, order.gatewayOrderId);
      // Trust only a fresh status read: the attempt may have been paid just before the expiry request.
      outcome = await syncOrder(config, order);
    }
    if (outcome === "paid") return "paid";
    return outcome === "pending" ? "open" : "closed";
  } catch (error) {
    console.error("Midtrans could not close the previous attempt", { gatewayOrderId: order.gatewayOrderId }, error);
    return "open";
  }
}

/**
 * Creates an order. A voucher works once per billing account, so when an unpaid order of the account already holds
 * it (the buyer went back and picked another plan), that order is withdrawn first and the voucher moves over.
 */
export async function placeOrder(input: unknown): Promise<{ orderId: string } | { error: OrderError }> {
  const result = await createOrder(input);
  if (!("replace" in result)) return result;
  await withdrawOrder(result.replace);
  const retried = await createOrder(input);
  return "replace" in retried ? { error: "voucher-busy" } : retried;
}

/** Cancels an unpaid order once its Midtrans attempt can no longer be paid; otherwise leaves it as it is. */
async function withdrawOrder(orderId: string) {
  const user = await requireUser();
  const order = await getOrderForUser(orderId, user.id);
  if (order?.status !== "pending") return;
  const config = midtransConfig();
  if (config && (await closeAttempt(config, order)) !== "closed") return;
  // Matching the attempt count skips the cancellation if a payment was opened meanwhile.
  await getDb().update(orders).set({ status: "cancelled", snapToken: null, snapTokenExpiresAt: null })
    .where(and(eq(orders.id, order.id), eq(orders.status, "pending"), eq(orders.paymentAttempts, order.paymentAttempts)));
}

/** Re-reads an order's latest Midtrans attempt, e.g. right after the popup closes, without waiting for the notification. */
export async function refreshOrderPayment(orderId: string) {
  const config = midtransConfig();
  const user = await requireUser();
  const order = await getOrderForUser(orderId, user.id);
  if (!config || !order?.gatewayOrderId || order.status === "paid") return;
  // The notification still settles the order if Midtrans cannot be reached now.
  await syncOrder(config, order).catch((error) => console.error("Midtrans status check failed", error));
}

/**
 * Handles Midtrans's HTTP notification. The body is only trusted to name the transaction: the status is always
 * re-read from Midtrans with our server key, so a replayed or crafted body cannot mark an order paid.
 *
 * The signature is checked but not required: it needs MIDTRANS_SIGNATURE_KEY on newer accounts, and rejecting a
 * genuine notification over a missing or wrong key makes Midtrans retry for days while orders wait. A mismatch
 * is logged so the configuration can be fixed. Bodies that name no known
 * order are dropped before any request to Midtrans, so the endpoint cannot be used to make us call out freely.
 * A failed status read throws, and the resulting 500 makes Midtrans send the notification again.
 */
export async function handleMidtransNotification(body: unknown): Promise<"ok" | "ignored" | "unavailable"> {
  const config = midtransConfig();
  if (!config) return "unavailable";
  const notification = (body ?? {}) as Partial<MidtransStatus>;
  if (typeof notification.order_id !== "string") return "ignored";
  const orderNumber = orderNumberFromGatewayId(notification.order_id);
  if (!orderNumber) return "ignored";
  if (!validSignature(notification, config.signatureKey)) {
    console.warn("Midtrans notification signature does not match MIDTRANS_SIGNATURE_KEY (or the server key); verifying through the status API", { gatewayOrderId: notification.order_id });
  }
  const [order] = await getDb().select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
  if (!order) return "ignored";
  const status = await fetchTransactionStatus(config, notification.order_id);
  if (!status) return "ignored";
  await applyStatus(config, order, status);
  return "ok";
}

async function syncOrder(config: MidtransConfig, order: PayableOrder) {
  const status = order.gatewayOrderId ? await fetchTransactionStatus(config, order.gatewayOrderId) : null;
  return status ? applyStatus(config, order, status) : null;
}

async function applyStatus(config: MidtransConfig, order: PayableOrder, status: MidtransStatus) {
  const outcome = paymentOutcome(status);
  if (outcome === "paid") {
    // Never accept a payment for a different amount than the order, whatever Midtrans reports.
    if (Math.round(Number(status.gross_amount)) !== order.amount) {
      console.error("Midtrans amount mismatch", { orderId: order.id, gatewayOrderId: status.order_id, gross: status.gross_amount });
      return "pending";
    }
    // A late payment on an expired order is still money received, so it counts. A payment refunded by hand (virtual
    // accounts) stays settled at Midtrans, so it must not mark its refunded order paid again.
    const reference = status.transaction_id ?? status.order_id;
    const [paid] = await getDb().update(orders).set({
      status: "paid", paidAt: new Date(), paymentProvider: "midtrans", paymentReference: reference,
      snapToken: null, snapTokenExpiresAt: null,
    }).where(and(
      eq(orders.id, order.id), ne(orders.status, "paid"),
      not(and(eq(orders.status, "refunded"), sql`${orders.paymentReference} is not distinct from ${reference}`)!),
    )).returning({ gatewayOrderId: orders.gatewayOrderId });
    if (paid?.gatewayOrderId && paid.gatewayOrderId !== status.order_id) {
      // An older attempt was paid; stop the newer one from taking money for the same order.
      await expireTransaction(config, paid.gatewayOrderId).catch((error) => console.error("Midtrans expire failed", { gatewayOrderId: paid.gatewayOrderId }, error));
    }
    if (!paid) await reportDuplicatePayment(order.id, reference, status.order_id);
  } else if (outcome === "failed") {
    // That attempt is finished; drop its token so the next "Bayar" opens a fresh attempt.
    await getDb().update(orders).set({ snapToken: null, snapTokenExpiresAt: null })
      .where(and(eq(orders.id, order.id), eq(orders.gatewayOrderId, status.order_id)));
  } else if (outcome === "refunded") {
    await applyRefund(config, order.id, status);
  } else if (outcome === "partially-refunded") {
    // A partial refund is a goodwill or proportional repayment; the plan stays.
    console.warn("Midtrans partial refund; plan unchanged", { orderId: order.id, gatewayOrderId: status.order_id });
  }
  return outcome;
}

/** Repeat notifications for the same payment are normal; a different payment on a paid order must be refunded (see /ketentuan). */
async function reportDuplicatePayment(orderId: string, reference: string, gatewayOrderId: string) {
  const [order] = await getDb().select({ orderNumber: orders.orderNumber, paymentReference: orders.paymentReference }).from(orders).where(eq(orders.id, orderId));
  if (!order || order.paymentReference === reference) return;
  const [recorded] = await getDb().insert(duplicatePayments).values({ orderId, gatewayOrderId, transactionId: reference }).onConflictDoNothing().returning({ id: duplicatePayments.id });
  if (!recorded) return;
  console.error("DUPLICATE PAYMENT: order was already paid; refund this transaction", { orderNumber: order.orderNumber, gatewayOrderId, transactionId: reference, paidWith: order.paymentReference });
}

/** The second payment was refunded, or became the one that pays for the order. */
async function resolveDuplicate(transactionId: string) {
  await getDb().update(duplicatePayments).set({ resolvedAt: new Date() }).where(and(eq(duplicatePayments.transactionId, transactionId), isNull(duplicatePayments.resolvedAt)));
}

/**
 * A full refund, issued by hand in the Midtrans dashboard, ends the plan the order bought. Only the payment that
 * bought it counts: refunding a duplicate payment leaves the plan alone, and so does refunding the first of two
 * payments while the second is kept.
 */
async function applyRefund(config: MidtransConfig, orderId: string, status: MidtransStatus) {
  const reference = status.transaction_id ?? status.order_id;
  const [order] = await getDb().select().from(orders).where(eq(orders.id, orderId));
  if (order?.status !== "paid" || order.paymentReference !== reference) return resolveDuplicate(reference);
  const thisPayment = and(eq(orders.id, orderId), eq(orders.status, "paid"), eq(orders.paymentReference, reference));

  for (let attempt = 1; attempt <= order.paymentAttempts; attempt++) {
    const gatewayOrderId = `${order.orderNumber}-${attempt}`;
    if (gatewayOrderId === status.order_id) continue;
    const other = await fetchTransactionStatus(config, gatewayOrderId);
    if (other && paymentOutcome(other) === "paid" && Math.round(Number(other.gross_amount)) === order.amount) {
      const kept = other.transaction_id ?? other.order_id;
      await getDb().update(orders).set({ paymentReference: kept }).where(thisPayment);
      return resolveDuplicate(kept);
    }
  }

  await getDb().update(orders).set({ status: "refunded", refundedAt: new Date() }).where(thisPayment);
  console.warn("Order refunded; its paid time has ended", { orderNumber: order.orderNumber, gatewayOrderId: status.order_id });
  await cancelPendingUpgrades(config, order.billingAccountId);
}

/** Open upgrade quotes were priced on paid time that may be gone now, so they can no longer be paid. */
export async function cancelPendingUpgrades(config: MidtransConfig | null, billingAccountId: string) {
  const cancelled = await getDb().update(orders).set({ status: "cancelled", snapToken: null, snapTokenExpiresAt: null })
    .where(and(eq(orders.billingAccountId, billingAccountId), eq(orders.kind, "upgrade"), eq(orders.status, "pending")))
    .returning({ gatewayOrderId: orders.gatewayOrderId });
  for (const { gatewayOrderId } of cancelled) {
    if (config && gatewayOrderId) await expireTransaction(config, gatewayOrderId).catch((error) => console.error("Midtrans expire failed", { gatewayOrderId }, error));
  }
}
