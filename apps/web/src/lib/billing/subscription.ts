import { billingPeriods, findPaidPlan, orderAmount, type BillingPeriod, type PaidPlan } from "./plans";

/**
 * A workspace's plan is derived from its paid orders, never stored separately, so marking an order paid
 * (by Midtrans or by hand in the database) is all it takes to change the plan.
 *
 * - A "period" order adds a billing period. It starts when paid, or when the paid time already bought ends,
 *   so renewing early never loses days.
 * - An "upgrade" order switches the remaining paid time to a bigger plan from the moment it is paid,
 *   keeping the same end date. Its price is the plan difference for that remaining time.
 * - A refunded order buys nothing. An upgrade of time that was refunded buys nothing either: its price only
 *   covered the difference, so it must not turn into a full period of the bigger plan.
 */
export type OrderKind = "period" | "upgrade";
export type PaidOrder = { plan: string; billingPeriod: BillingPeriod; kind: OrderKind; paidAt: Date; refunded?: boolean };
export type Segment = { plan: PaidPlan; billingPeriod: BillingPeriod; start: Date; end: Date; length: number };

const day = 24 * 60 * 60 * 1000;
const rank = (plan: PaidPlan) => plan.upTo;

export function addMonths(date: Date, months: number) {
  const result = new Date(date);
  const dayOfMonth = result.getUTCDate();
  result.setUTCMonth(result.getUTCMonth() + months);
  // 31 January + 1 month would roll into March; clamp to the last day of February instead.
  if (result.getUTCDate() !== dayOfMonth) result.setUTCDate(0);
  return result;
}

/** Paid time as consecutive segments, each with the plan in force during it. */
export function buildSegments(orders: PaidOrder[]) {
  const sorted = [...orders].sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime());
  if (!sorted.some((order) => order.refunded)) return layOut(sorted).segments;
  // Upgrades that had paid time to upgrade before the refunds; if that time is gone they are void.
  const { applied } = layOut(sorted);
  return layOut(sorted.filter((order) => !order.refunded), applied).segments;
}

function layOut(orders: PaidOrder[], voidWithoutChain = new Set<PaidOrder>()) {
  const segments: Segment[] = [];
  const applied = new Set<PaidOrder>();
  for (const order of orders) {
    const plan = findPaidPlan(order.plan);
    if (!plan) continue;
    const at = order.paidAt;
    const chain = order.kind === "upgrade" ? chainFrom(segments, at) : [];
    if (!chain.length && voidWithoutChain.has(order)) continue;
    if (chain.length) {
      applied.add(order);
      for (const segment of chain) {
        if (rank(plan) <= rank(segment.plan)) continue;
        if (segment.start < at) {
          // Split: the old plan keeps the time before the upgrade was paid.
          segments.splice(segments.indexOf(segment), 0, { ...segment, end: at });
          segment.start = at;
        }
        segment.plan = plan;
      }
      continue;
    }
    // A period order, or an upgrade paid after the time it was meant for ran out: money received still buys time.
    const lastEnd = segments.at(-1)?.end;
    const start = lastEnd && lastEnd > at ? lastEnd : at;
    const end = addMonths(start, billingPeriods[order.billingPeriod].months);
    segments.push({ plan, billingPeriod: order.billingPeriod, start, end, length: end.getTime() - start.getTime() });
  }
  return { segments, applied };
}

/** The segment in force at `at` and every segment that follows it without a gap. */
function chainFrom(segments: Segment[], at: Date) {
  const index = segments.findIndex((segment) => segment.start <= at && at < segment.end);
  if (index < 0) return [];
  const chain = [segments[index]];
  for (const next of segments.slice(index + 1)) {
    if (next.start.getTime() !== chain.at(-1)!.end.getTime()) break;
    chain.push(next);
  }
  return chain;
}

export type Subscription = { plan: PaidPlan; billingPeriod: BillingPeriod; paidUntil: Date };

/** The paid plan in force now, or null when the workspace is on Gratis. */
export function currentSubscription(segments: Segment[], now = new Date()): Subscription | null {
  const chain = chainFrom(segments, now);
  if (!chain.length) return null;
  return { plan: chain[0].plan, billingPeriod: chain[0].billingPeriod, paidUntil: chain.at(-1)!.end };
}

/**
 * Price of moving the remaining paid time to a bigger plan: for each remaining segment, the difference between
 * the two plans' prices for that segment's billing period, pro-rated by the time left in it. Rounded up to Rp 100.
 * Null when there is no paid time to upgrade, the plan is not bigger, or less than a day remains.
 */
export function upgradeQuote(segments: Segment[], target: PaidPlan, now = new Date()) {
  const chain = chainFrom(segments, now);
  const paidUntil = chain.at(-1)?.end;
  if (!paidUntil || paidUntil.getTime() - now.getTime() < day || rank(target) <= rank(chain[0].plan)) return null;
  let amount = 0;
  for (const segment of chain) {
    if (rank(target) <= rank(segment.plan)) continue;
    const remaining = segment.end.getTime() - Math.max(segment.start.getTime(), now.getTime());
    amount += (orderAmount(target, segment.billingPeriod) - orderAmount(segment.plan, segment.billingPeriod)) * (remaining / segment.length);
  }
  return { amount: Math.max(1_000, Math.ceil(amount / 100) * 100), from: chain[0].plan, billingPeriod: chain[0].billingPeriod, paidUntil };
}
