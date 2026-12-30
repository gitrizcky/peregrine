/** Planned AI Asisten add-on. Nothing is built or sold yet; the price is shown so "Notify me" measures real demand. */
export const aiAsisten = { monthly: 49_000, usesPerMonth: 100 } as const;

/** Teams that must ask for it before it gets built, besides two that confirm the price (docs/plans/monetization_launch_plan.md). */
export const aiAsistenGoal = { teams: 5, decideOn: "22 February 2027" } as const;
