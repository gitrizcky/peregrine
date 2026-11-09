import { describe, expect, it } from "vitest";
import { findPaidPlan, isBillingPeriod, orderAmount, paidPlans, plans } from "./plans";

describe("plans", () => {
  it("prices annual billing at 10 months", () => {
    const tim = findPaidPlan("tim")!;
    expect(orderAmount(tim, "bulanan")).toBe(299_000);
    expect(orderAmount(tim, "tahunan")).toBe(2_990_000);
  });

  it("only sells paid plans", () => {
    expect(findPaidPlan("gratis")).toBeUndefined();
    expect(paidPlans.every((plan) => plan.monthly > 0)).toBe(true);
  });

  it("grows the workspace quota with the plan and keeps Gratis to one workspace", () => {
    expect(plans.map((plan) => [plan.id, plan.workspaces])).toEqual([["gratis", 1], ["tim", 2], ["tumbuh", 5], ["skala", 10], ["50-plus", 20]]);
    expect(plans.every((plan, index) => index === 0 || plan.workspaces > plans[index - 1].workspaces)).toBe(true);
  });

  it("rejects unknown billing periods", () => {
    expect(isBillingPeriod("tahunan")).toBe(true);
    expect(isBillingPeriod("toString")).toBe(false);
    expect(isBillingPeriod(undefined)).toBe(false);
  });
});
