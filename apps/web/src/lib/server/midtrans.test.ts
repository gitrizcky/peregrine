import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { jakartaTimestamp, orderNumberFromGatewayId, paymentOutcome, validSignature } = await import("./midtrans");

describe("midtrans", () => {
  const serverKey = "SB-Mid-server-test";
  const notification = { order_id: "KK-20261108-7GQ2XM-1", status_code: "200", gross_amount: "299000.00" };
  const sign = (body: typeof notification) => createHash("sha512").update(body.order_id + body.status_code + body.gross_amount + serverKey).digest("hex");

  it("accepts only correctly signed notifications", () => {
    expect(validSignature({ ...notification, signature_key: sign(notification) }, serverKey)).toBe(true);
    expect(validSignature({ ...notification, gross_amount: "1.00", signature_key: sign(notification) }, serverKey)).toBe(false);
    expect(validSignature({ ...notification, signature_key: sign(notification) }, "other-key")).toBe(false);
    expect(validSignature(notification, serverKey)).toBe(false);
  });

  it("treats settlement and accepted card captures as paid", () => {
    expect(paymentOutcome({ transaction_status: "settlement" })).toBe("paid");
    expect(paymentOutcome({ transaction_status: "settlement", fraud_status: "accept" })).toBe("paid");
    expect(paymentOutcome({ transaction_status: "capture", fraud_status: "accept" })).toBe("paid");
    expect(paymentOutcome({ transaction_status: "capture", fraud_status: "challenge" })).toBe("pending");
    expect(paymentOutcome({ transaction_status: "pending" })).toBe("pending");
    for (const status of ["deny", "cancel", "expire", "failure"]) expect(paymentOutcome({ transaction_status: status })).toBe("failed");
    expect(paymentOutcome({ transaction_status: "refund" })).toBe("refunded");
    expect(paymentOutcome({ transaction_status: "partial_refund" })).toBe("partially-refunded");
  });

  it("maps attempt ids back to order numbers", () => {
    expect(orderNumberFromGatewayId("KK-20261108-7GQ2XM-3")).toBe("KK-20261108-7GQ2XM");
    expect(orderNumberFromGatewayId("KK-20261108-7GQ2XM")).toBeNull();
    expect(orderNumberFromGatewayId("other-1")).toBeNull();
  });

  it("formats Snap expiry start times in WIB", () => {
    expect(jakartaTimestamp(new Date("2026-11-08T17:30:05Z"))).toBe("2026-11-09 00:30:05 +0700");
  });
});
