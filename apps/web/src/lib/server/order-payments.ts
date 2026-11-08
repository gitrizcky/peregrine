import "server-only";
import { getDb } from "@peregrine/database";
import { orders } from "@peregrine/database/schema";
import { and, eq, ne, sql } from "drizzle-orm";
import { requireUser } from "./auth";
import {
  createSnapTransaction, expireTransaction, fetchTransactionStatus, midtransConfig, orderNumberFromGatewayId, paymentOutcome, validSignature,
  type MidtransConfig, type MidtransStatus,
} from "./midtrans";
import { getOrderForUser } from "./orders";

type OrderRow = typeof orders.$inferSelect;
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

  // Midtrans accepts each order_id once, so an earlier attempt may already be paid; check before opening another.
  if (order.gatewayOrderId && (await syncOrder(config, order)) === "paid") return { paid: true };

  const [attempt] = await getDb().update(orders)
    .set({ paymentAttempts: sql`${orders.paymentAttempts} + 1`, gatewayOrderId: sql`${orders.orderNumber} || '-' || (${orders.paymentAttempts} + 1)`, snapToken: null, snapTokenExpiresAt: null })
    .where(and(eq(orders.id, order.id), eq(orders.status, "pending")))
    .returning({ gatewayOrderId: orders.gatewayOrderId });
  if (!attempt?.gatewayOrderId) return { error: "not-payable" };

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

  try {
    await expireTransaction(config, order.gatewayOrderId);
    // Trust only a fresh status read: the attempt may have been paid just before the expiry request.
    const status = await fetchTransactionStatus(config, order.gatewayOrderId);
    const outcome = status ? await applyStatus(order, status) : "failed";
    if (outcome === "paid") return { paid: true };
    if (outcome === "pending") return { error: "gateway" };
  } catch (error) {
    console.error("Midtrans expire failed", error);
    return { error: "gateway" };
  }
  // A transaction that never existed (popup opened, no method chosen) or one now expired: start over.
  await getDb().update(orders).set({ snapToken: null, snapTokenExpiresAt: null })
    .where(and(eq(orders.id, order.id), eq(orders.gatewayOrderId, order.gatewayOrderId)));
  return { ok: true };
}

/** Re-reads an order's latest Midtrans attempt, e.g. right after the popup closes, without waiting for the notification. */
export async function refreshOrderPayment(orderId: string) {
  const config = midtransConfig();
  const user = await requireUser();
  const order = await getOrderForUser(orderId, user.id);
  if (!config || !order?.gatewayOrderId || order.status === "paid") return;
  await syncOrder(config, order);
}

/**
 * Handles Midtrans's HTTP notification. The body is only trusted to name the transaction: the status is always
 * re-read from Midtrans with our server key, so a replayed or crafted body cannot mark an order paid.
 *
 * The signature is checked but not required. Midtrans signs with the account's current server key, which can
 * differ from an older key that still authenticates API calls; rejecting then makes Midtrans retry for days
 * while orders wait. A mismatch is logged so the configured key can be updated. Bodies that name no known
 * order are dropped before any request to Midtrans, so the endpoint cannot be used to make us call out freely.
 */
export async function handleMidtransNotification(body: unknown): Promise<"ok" | "ignored" | "unavailable"> {
  const config = midtransConfig();
  if (!config) return "unavailable";
  const notification = (body ?? {}) as Partial<MidtransStatus>;
  if (typeof notification.order_id !== "string") return "ignored";
  const orderNumber = orderNumberFromGatewayId(notification.order_id);
  if (!orderNumber) return "ignored";
  if (!validSignature(notification, config.serverKey)) {
    console.warn("Midtrans notification signature does not match MIDTRANS_SERVER_KEY; verifying through the status API", { gatewayOrderId: notification.order_id });
  }
  const [order] = await getDb().select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
  if (!order) return "ignored";
  const status = await fetchTransactionStatus(config, notification.order_id);
  if (!status) return "ignored";
  await applyStatus(order, status);
  return "ok";
}

async function syncOrder(config: MidtransConfig, order: Pick<OrderRow, "id" | "amount" | "gatewayOrderId">) {
  const status = order.gatewayOrderId ? await fetchTransactionStatus(config, order.gatewayOrderId) : null;
  return status ? applyStatus(order, status) : null;
}

async function applyStatus(order: Pick<OrderRow, "id" | "amount">, status: MidtransStatus) {
  const outcome = paymentOutcome(status);
  if (outcome === "paid") {
    // Never accept a payment for a different amount than the order, whatever Midtrans reports.
    if (Math.round(Number(status.gross_amount)) !== order.amount) {
      console.error("Midtrans amount mismatch", { orderId: order.id, gatewayOrderId: status.order_id, gross: status.gross_amount });
      return "pending";
    }
    // A late payment on an expired order is still money received, so it counts.
    await getDb().update(orders).set({
      status: "paid", paidAt: new Date(), paymentProvider: "midtrans", paymentReference: status.transaction_id ?? status.order_id,
      snapToken: null, snapTokenExpiresAt: null,
    }).where(and(eq(orders.id, order.id), ne(orders.status, "paid")));
  } else if (outcome === "failed") {
    // That attempt is finished; drop its token so the next "Bayar" opens a fresh attempt.
    await getDb().update(orders).set({ snapToken: null, snapTokenExpiresAt: null })
      .where(and(eq(orders.id, order.id), eq(orders.gatewayOrderId, status.order_id)));
  } else if (outcome === "refunded") {
    // Refunds are issued by hand from the Midtrans dashboard; the plan change is handled manually too.
    console.warn("Midtrans refund reported", { orderId: order.id, gatewayOrderId: status.order_id, status: status.transaction_status });
  }
  return outcome;
}
