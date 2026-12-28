import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Midtrans Snap client. Enabled when MIDTRANS_SERVER_KEY and MIDTRANS_CLIENT_KEY are set;
 * MIDTRANS_IS_PRODUCTION=true switches from the sandbox to live payments.
 * Docs: https://docs.midtrans.com/reference/backend-integration
 */
export function midtransConfig() {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  const clientKey = process.env.MIDTRANS_CLIENT_KEY;
  if (!serverKey || !clientKey) return null;
  const production = process.env.MIDTRANS_IS_PRODUCTION === "true";
  return {
    serverKey, clientKey, production,
    // Newer Midtrans accounts sign notifications with a separate "Signature Secret Key" (Access Keys page);
    // older ones sign with the server key.
    signatureKey: process.env.MIDTRANS_SIGNATURE_KEY || serverKey,
    snapUrl: production ? "https://app.midtrans.com/snap/v1/transactions" : "https://app.sandbox.midtrans.com/snap/v1/transactions",
    snapScriptUrl: production ? "https://app.midtrans.com/snap/snap.js" : "https://app.sandbox.midtrans.com/snap/snap.js",
    apiUrl: production ? "https://api.midtrans.com" : "https://api.sandbox.midtrans.com",
  };
}
export type MidtransConfig = NonNullable<ReturnType<typeof midtransConfig>>;

/** The client key and script are public by design; only these reach the browser. */
export function midtransBrowserConfig() {
  const config = midtransConfig();
  return config ? { clientKey: config.clientKey, scriptUrl: config.snapScriptUrl } : null;
}

const authHeader = (config: MidtransConfig) => `Basic ${Buffer.from(`${config.serverKey}:`).toString("base64")}`;

/** "+0700"-style timestamp in Asia/Jakarta, the format Snap's expiry.start_time expects. */
export function jakartaTimestamp(date: Date) {
  const local = new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString();
  return `${local.slice(0, 10)} ${local.slice(11, 19)} +0700`;
}

type SnapRequest = {
  gatewayOrderId: string; amount: number; itemId: string; itemName: string;
  customer: { name: string; email: string }; expiresAt: Date; finishUrl: string;
};

export async function createSnapTransaction(config: MidtransConfig, request: SnapRequest, now = new Date()) {
  const minutes = Math.max(1, Math.floor((request.expiresAt.getTime() - now.getTime()) / 60_000));
  const response = await fetch(config.snapUrl, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: authHeader(config) },
    body: JSON.stringify({
      transaction_details: { order_id: request.gatewayOrderId, gross_amount: request.amount },
      item_details: [{ id: request.itemId, price: request.amount, quantity: 1, name: request.itemName.slice(0, 50) }],
      customer_details: { first_name: request.customer.name.slice(0, 255), email: request.customer.email },
      expiry: { start_time: jakartaTimestamp(now), unit: "minute", duration: minutes },
      callbacks: { finish: request.finishUrl },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({})) as { token?: string; error_messages?: string[] };
  if (!response.ok || !body.token) throw new Error(`Midtrans Snap ${response.status}: ${body.error_messages?.join("; ") ?? "no token"}`);
  return body.token;
}

export type MidtransStatus = {
  order_id: string; status_code: string; gross_amount: string; signature_key?: string;
  transaction_status?: string; fraud_status?: string; transaction_id?: string; payment_type?: string;
};

/** Notifications are authentic when signature_key = SHA512(order_id + status_code + gross_amount + signature key). */
export function validSignature(notification: Partial<MidtransStatus>, signingKey: string) {
  const { order_id, status_code, gross_amount, signature_key } = notification;
  if (typeof order_id !== "string" || typeof status_code !== "string" || typeof gross_amount !== "string" || typeof signature_key !== "string") return false;
  const expected = createHash("sha512").update(order_id + status_code + gross_amount + signingKey).digest("hex");
  return expected.length === signature_key.length && timingSafeEqual(Buffer.from(expected), Buffer.from(signature_key));
}

/**
 * Asks Midtrans directly, so order state never depends on the notification body alone. Null only when Midtrans has
 * no such transaction (e.g. the popup was opened but no method chosen). Anything else unexpected throws: reading an
 * outage, or a server key without Core API read permission, as "no transaction" would drop real payments.
 */
export async function fetchTransactionStatus(config: MidtransConfig, gatewayOrderId: string): Promise<MidtransStatus | null> {
  const response = await fetch(`${config.apiUrl}/v2/${encodeURIComponent(gatewayOrderId)}/status`, {
    headers: { Accept: "application/json", Authorization: authHeader(config) },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const body = await response.json().catch(() => null) as MidtransStatus | null;
  if (body?.transaction_status) return body;
  if (response.status === 404 || body?.status_code === "404") return null;
  throw new Error(`Midtrans status ${response.status}: ${body?.status_code ?? "unreadable response"}`);
}

/** What a Midtrans transaction means for our order: paid, still open, or this attempt is over and a new one is needed. */
export function paymentOutcome(status: Pick<MidtransStatus, "transaction_status" | "fraud_status">): "paid" | "pending" | "failed" | "refunded" | "partially-refunded" {
  const fraudOk = !status.fraud_status || status.fraud_status === "accept";
  switch (status.transaction_status) {
    case "settlement": return fraudOk ? "paid" : "failed";
    case "capture": return status.fraud_status === "accept" ? "paid" : "pending";
    case "pending": case "authorize": return "pending";
    case "refund": return "refunded";
    case "partial_refund": return "partially-refunded";
    default: return "failed";
  }
}

/** Midtrans order ids are our order number plus an attempt counter; strip it to find the order. */
export function orderNumberFromGatewayId(gatewayOrderId: string) {
  return /^(KK-\d{8}-[A-Z0-9]{6})-\d+$/.exec(gatewayOrderId)?.[1] ?? null;
}

/**
 * Ends a pending transaction so its virtual account or QR code stops accepting money (POST /v2/{order_id}/expire).
 * Midtrans refuses for settled transactions; callers re-read the status afterwards instead of trusting this reply.
 */
export async function expireTransaction(config: MidtransConfig, gatewayOrderId: string) {
  const response = await fetch(`${config.apiUrl}/v2/${encodeURIComponent(gatewayOrderId)}/expire`, {
    method: "POST",
    headers: { Accept: "application/json", Authorization: authHeader(config) },
    signal: AbortSignal.timeout(15_000),
  });
  return (await response.json().catch(() => null)) as { status_code?: string; status_message?: string } | null;
}
