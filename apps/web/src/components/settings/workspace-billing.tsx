import Link from "next/link";
import { CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/page";
import { paidPlans, plans, rupiah, type BillingPeriod, type PaidPlan } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";

type BillingOrder = {
  id: string; orderNumber: string; planName: string; kind: "period" | "upgrade"; billingPeriod: string; amount: number;
  status: "pending" | "paid" | "cancelled" | "expired"; createdAt: Date;
};
export type WorkspaceBillingProps = {
  workspaceId: string; admin: boolean; members: number;
  current: { plan: PaidPlan; billingPeriod: BillingPeriod; paidUntil: Date } | null;
  orders: BillingOrder[];
};

const statusLabels = { pending: "Awaiting payment", paid: "Paid", cancelled: "Cancelled", expired: "Expired" } as const;
const date = (value: Date) => value.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
const checkout = (workspaceId: string, plan: string, period?: string) => `/pesan?${new URLSearchParams({ paket: plan, ...(period && { periode: period }), workspace: workspaceId })}`;

/** Plan & billing section of workspace settings. Rendered on the server; buttons open the public checkout for this workspace. */
export function WorkspaceBilling({ workspaceId, admin, members, current, orders }: WorkspaceBillingProps) {
  const limit = current?.plan.upTo ?? plans[0].upTo;
  const over = members > limit;
  // The smallest plan that fits the team and is bigger than today's plan.
  const next = paidPlans.find((plan) => plan.upTo >= members && plan.upTo > limit);
  const pending = orders.find((order) => order.status === "pending");

  return (
    <div className="space-y-4">
      <Panel className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Current plan</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">{current ? current.plan.name : "Gratis"}</p>
            <p className="text-sm text-muted-foreground">
              {current
                ? `${current.billingPeriod === "tahunan" ? "Annual" : "Monthly"} · paid until ${date(current.paidUntil)}`
                : "Free for up to 8 members"}
            </p>
          </div>
          <div className="min-w-40 text-right">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Members</p>
            <p className={cn("mt-1 text-2xl font-semibold tabular-nums", over && "text-destructive")}>{members} / {limit}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className={cn("h-full rounded-full bg-primary", over && "bg-destructive")} style={{ width: `${Math.min(100, (members / limit) * 100)}%` }} />
            </div>
          </div>
        </div>

        {over && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          This workspace has more members than the {current ? current.plan.name : "Gratis"} plan allows. Upgrade to keep inviting people.
        </p>}

        {admin ? (
          <div className="flex flex-wrap gap-2">
            {next && <Button asChild>
              <Link href={checkout(workspaceId, next.id, current?.billingPeriod)}>
                <CreditCard className="size-4" /> {current ? `Upgrade to ${next.name}` : `Choose ${next.name}`} · up to {next.upTo} members
              </Link>
            </Button>}
            {current && <Button asChild variant="outline">
              <Link href={checkout(workspaceId, current.plan.id, current.billingPeriod)}>Renew {current.plan.name}</Link>
            </Button>}
            <Button asChild variant="ghost">
              <Link href={checkout(workspaceId, next?.id ?? current?.plan.id ?? paidPlans[0].id, current?.billingPeriod)}>Compare all plans</Link>
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Only workspace admins can change the plan.</p>
        )}
        {admin && current && <p className="text-xs text-muted-foreground">
          Upgrades start right away and keep the same end date; you only pay the price difference for the time left. Renewals start when the current period ends.
        </p>}
        {pending && admin && <p className="text-sm">
          Order <Link className="font-mono underline underline-offset-2" href={`/pesan/${pending.id}`}>{pending.orderNumber}</Link> is awaiting payment ({rupiah(pending.amount)}).
        </p>}
      </Panel>

      {admin && orders.length > 0 && (
        <Panel className="overflow-x-auto p-0">
          <table className="w-full min-w-[560px] text-sm">
            <caption className="px-4 pt-4 pb-2 text-left font-medium sm:px-5">Orders</caption>
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th scope="col" className="px-4 py-2 font-medium sm:px-5">Order</th>
                <th scope="col" className="px-2 py-2 font-medium">Plan</th>
                <th scope="col" className="px-2 py-2 font-medium">Date</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Amount</th>
                <th scope="col" className="px-4 py-2 font-medium sm:px-5">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2 sm:px-5"><Link className="font-mono text-xs underline underline-offset-2" href={`/pesan/${order.id}`}>{order.orderNumber}</Link></td>
                  <td className="px-2 py-2">{order.kind === "upgrade" ? `Upgrade to ${order.planName}` : `${order.planName}, ${order.billingPeriod === "tahunan" ? "annual" : "monthly"}`}</td>
                  <td className="px-2 py-2 text-muted-foreground">{date(order.createdAt)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{rupiah(order.amount)}</td>
                  <td className="px-4 py-2 sm:px-5">{statusLabels[order.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}
