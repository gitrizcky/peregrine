import { describe, expect, it } from "vitest";
import { findPaidPlan } from "./plans";
import { addMonths, buildSegments, currentSubscription, upgradeQuote, type PaidOrder } from "./subscription";

const at = (iso: string) => new Date(iso);
const tim = findPaidPlan("tim")!;
const tumbuh = findPaidPlan("tumbuh")!;
const skala = findPaidPlan("skala")!;

describe("subscription", () => {
  it("clamps month ends", () => {
    expect(addMonths(at("2026-01-31T10:00:00Z"), 1).toISOString()).toBe("2026-02-28T10:00:00.000Z");
    expect(addMonths(at("2026-11-08T06:00:00Z"), 12).toISOString()).toBe("2027-11-08T06:00:00.000Z");
  });

  it("is free without paid orders and after paid time ends", () => {
    expect(currentSubscription([], at("2026-11-08T00:00:00Z"))).toBeNull();
    const segments = buildSegments([{ plan: "tim", billingPeriod: "bulanan", kind: "period", paidAt: at("2026-09-01T00:00:00Z") }]);
    expect(currentSubscription(segments, at("2026-10-05T00:00:00Z"))).toBeNull();
  });

  it("stacks early renewals after the paid time", () => {
    const orders: PaidOrder[] = [
      { plan: "tim", billingPeriod: "bulanan", kind: "period", paidAt: at("2026-11-01T00:00:00Z") },
      { plan: "tim", billingPeriod: "tahunan", kind: "period", paidAt: at("2026-11-20T00:00:00Z") },
    ];
    const subscription = currentSubscription(buildSegments(orders), at("2026-11-25T00:00:00Z"));
    expect(subscription?.plan.id).toBe("tim");
    expect(subscription?.paidUntil.toISOString()).toBe("2027-12-01T00:00:00.000Z");
  });

  it("prices an upgrade as the plan difference for the time left", () => {
    const segments = buildSegments([{ plan: "tim", billingPeriod: "bulanan", kind: "period", paidAt: at("2026-11-01T00:00:00Z") }]);
    // 30-day period, 10 days left: (549.000 − 299.000) × 10/30 = 83.333 → 83.400.
    const quote = upgradeQuote(segments, tumbuh, at("2026-11-21T00:00:00Z"));
    expect(quote).toMatchObject({ amount: 83_400, from: tim, billingPeriod: "bulanan" });
    expect(quote?.paidUntil.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(upgradeQuote(segments, tim, at("2026-11-21T00:00:00Z"))).toBeNull();
    expect(upgradeQuote(segments, tumbuh, at("2026-11-30T12:00:00Z"))).toBeNull();
  });

  it("applies a paid upgrade from payment to the same end date", () => {
    const orders: PaidOrder[] = [
      { plan: "tim", billingPeriod: "bulanan", kind: "period", paidAt: at("2026-11-01T00:00:00Z") },
      { plan: "tumbuh", billingPeriod: "bulanan", kind: "upgrade", paidAt: at("2026-11-21T00:00:00Z") },
    ];
    const segments = buildSegments(orders);
    expect(currentSubscription(segments, at("2026-11-10T00:00:00Z"))?.plan.id).toBe("tim");
    const after = currentSubscription(segments, at("2026-11-22T00:00:00Z"));
    expect(after?.plan.id).toBe("tumbuh");
    expect(after?.paidUntil.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    // A further upgrade is priced from the plan now in force.
    expect(upgradeQuote(segments, skala, at("2026-11-21T00:00:00Z"))?.amount).toBe(100_000);
  });

  it("upgrades stacked renewals too", () => {
    const orders: PaidOrder[] = [
      { plan: "tim", billingPeriod: "bulanan", kind: "period", paidAt: at("2026-11-01T00:00:00Z") },
      { plan: "tim", billingPeriod: "bulanan", kind: "period", paidAt: at("2026-11-15T00:00:00Z") },
    ];
    // 15 of 30 days left in November plus all 31 days of December: 250.000 × (0.5 + 1) = 375.000.
    expect(upgradeQuote(buildSegments(orders), tumbuh, at("2026-11-16T00:00:00Z"))?.amount).toBe(375_000);
    const upgraded = buildSegments([...orders, { plan: "tumbuh", billingPeriod: "bulanan", kind: "upgrade", paidAt: at("2026-11-16T00:00:00Z") }]);
    expect(currentSubscription(upgraded, at("2026-12-20T00:00:00Z"))?.plan.id).toBe("tumbuh");
  });

  it("treats an upgrade paid after the paid time ran out as a new period", () => {
    const segments = buildSegments([
      { plan: "tim", billingPeriod: "bulanan", kind: "period", paidAt: at("2026-09-01T00:00:00Z") },
      { plan: "tumbuh", billingPeriod: "bulanan", kind: "upgrade", paidAt: at("2026-11-01T00:00:00Z") },
    ]);
    expect(currentSubscription(segments, at("2026-11-10T00:00:00Z"))).toMatchObject({ plan: tumbuh });
  });

  describe("refunds", () => {
    const period: PaidOrder = { plan: "tim", billingPeriod: "tahunan", kind: "period", paidAt: at("2026-11-01T00:00:00Z") };
    const upgrade: PaidOrder = { plan: "skala", billingPeriod: "tahunan", kind: "upgrade", paidAt: at("2026-11-10T00:00:00Z") };
    const planOn = (orders: PaidOrder[], iso: string) => currentSubscription(buildSegments(orders), at(iso))?.plan.id ?? null;

    it("never turns an upgrade into a full period when the time it upgraded is refunded", () => {
      expect(planOn([period, upgrade], "2026-11-20T00:00:00Z")).toBe("skala");
      expect(planOn([{ ...period, refunded: true }, upgrade], "2026-11-20T00:00:00Z")).toBeNull();
    });

    it("returns to the earlier plan when only the upgrade is refunded", () => {
      expect(planOn([period, { ...upgrade, refunded: true }], "2026-11-20T00:00:00Z")).toBe("tim");
    });

    it("keeps a new period bought after a refund", () => {
      const again: PaidOrder = { ...period, paidAt: at("2026-12-01T00:00:00Z") };
      expect(planOn([{ ...period, refunded: true }, again], "2026-12-02T00:00:00Z")).toBe("tim");
      expect(currentSubscription(buildSegments([{ ...period, refunded: true }, again]), at("2026-12-02T00:00:00Z"))?.paidUntil.toISOString()).toBe("2027-12-01T00:00:00.000Z");
    });
  });
});
