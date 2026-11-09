/**
 * Plans, priced per team size in Rupiah. Shared by /harga, /pesan, and order creation so prices never drift.
 * A plan covers a whole billing account: `upTo` counts unique people across its workspaces, and `workspaces` is
 * how many of them stay editable (the rest are read-only).
 */
export const plans = [
  { id: "gratis", name: "Gratis", members: "1–8 anggota", monthly: 0, upTo: 8, storageGb: 1, workspaces: 1 },
  { id: "tim", name: "Tim", members: "9–15 anggota", monthly: 299_000, upTo: 15, storageGb: 25, workspaces: 2 },
  { id: "tumbuh", name: "Tumbuh", members: "16–30 anggota", monthly: 549_000, upTo: 30, storageGb: 50, workspaces: 5 },
  { id: "skala", name: "Skala", members: "31–50 anggota", monthly: 849_000, upTo: 50, storageGb: 100, workspaces: 10 },
  { id: "50-plus", name: "50+", members: "51–100 anggota", monthly: 1_499_000, upTo: 100, storageGb: 200, workspaces: 20 },
] as const;

export type Plan = (typeof plans)[number];
export type PaidPlan = Exclude<Plan, { monthly: 0 }>;
export const paidPlans = plans.filter((plan): plan is PaidPlan => plan.monthly > 0);

export const billingPeriods = { bulanan: { label: "Bulanan", months: 1, billedMonths: 1 }, tahunan: { label: "Tahunan", months: 12, billedMonths: 10 } } as const;
export type BillingPeriod = keyof typeof billingPeriods;

export const rupiah = (value: number) => `Rp ${value.toLocaleString("id-ID")}`;

export function findPaidPlan(id: unknown) {
  return paidPlans.find((plan) => plan.id === id);
}

export function isBillingPeriod(value: unknown): value is BillingPeriod {
  return typeof value === "string" && Object.hasOwn(billingPeriods, value);
}

/** Annual billing costs 10 months for 12 months of service. */
export function orderAmount(plan: PaidPlan, period: BillingPeriod) {
  return plan.monthly * billingPeriods[period].billedMonths;
}
