import Link from "next/link";
import { resolveDuplicatePaymentAction } from "@/actions/founder-actions";
import { cell, day, dayTime, FounderShell, headCell } from "@/components/founder/shell";
import { Button } from "@/components/ui/button";
import { Panel, PanelHeader } from "@/components/ui/page";
import { aiAsisten, aiAsistenGoal } from "@/lib/billing/ai-asisten";
import { rupiah } from "@/lib/billing/plans";
import { aiAsistenDemand } from "@/lib/server/feature-interest";
import { founderOverview } from "@/lib/server/founder";
import { requireFounder } from "@/lib/server/founder-access";

const actionLabels = {
  "order-paid": "Marked order paid", "order-refunded": "Marked order refunded", "voucher-created": "Created voucher",
  "voucher-stopped": "Stopped voucher", "voucher-resumed": "Resumed voucher", "duplicate-resolved": "Handled duplicate payment",
} as const;

function Figure({ label, value, note }: { label: string; value: string | number; note: React.ReactNode }) {
  return <Panel className="p-4 sm:p-5">
    <h2 className="text-sm text-muted-foreground">{label}</h2>
    <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
    <p className="mt-1 text-sm text-muted-foreground">{note}</p>
  </Panel>;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireFounder();
  const { notice } = await searchParams;
  const [{ money, people, workspaces, duplicates, actions, activePlans, plans, endingSoon, payments }, demand] = await Promise.all([founderOverview(), aiAsistenDemand()]);

  return <FounderShell current="/founder" notice={notice}>
    <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
    {payments !== "production" && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
      {payments === "sandbox"
        ? "Midtrans is in SANDBOX mode: test cards get real paid plans. Set the production keys and MIDTRANS_IS_PRODUCTION=true in Render."
        : "Midtrans is not configured, so buyers can only pay by manual transfer."}
    </p>}

    {duplicates.length > 0 && <Panel aria-labelledby="duplicates" className="border-destructive/40">
      <PanelHeader id="duplicates" title={`Duplicate payments to refund (${duplicates.length})`} description="These buyers paid twice. Refund the transaction in Midtrans; it leaves this list by itself. For a virtual account, send the money back, then mark it handled." />
      <ul>{duplicates.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 text-sm last:border-0 sm:px-5">
        <span className="min-w-0 flex-1">
          <Link className="font-mono text-xs underline underline-offset-2" href={`/founder/orders?q=${item.orderNumber}`}>{item.orderNumber}</Link> · {rupiah(item.amount)} · {dayTime(item.createdAt)}
          <span className="block break-all text-muted-foreground">Refund Midtrans order ID <span className="font-mono text-xs text-foreground">{item.gatewayOrderId}</span></span>
        </span>
        <form action={resolveDuplicatePaymentAction}><input type="hidden" name="id" value={item.id} /><Button size="sm" variant="outline" type="submit">Mark handled</Button></form>
      </li>)}</ul>
    </Panel>}

    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Figure label="Revenue this month" value={rupiah(money.thisMonth)} note={<>Last month {rupiah(money.lastMonth)}{money.refundedThisMonth > 0 && <>, refunded this month {rupiah(money.refundedThisMonth)}</>}</>} />
      <Figure label="Active paid plans" value={activePlans} note={plans.filter((plan) => plan.accounts).map((plan) => `${plan.name}: ${plan.accounts}`).join(", ") || "None yet"} />
      <Figure label="New signups this month" value={people.thisMonth} note={`Last month ${people.lastMonth}. Total ${people.total}, ${people.unverified} unverified`} />
      <Figure label="Orders awaiting payment" value={money.awaiting} note={<Link className="underline underline-offset-2" href="/founder/orders?status=pending">View orders</Link>} />
    </div>
    <p className="text-sm text-muted-foreground">Revenue counts what buyers paid, before Midtrans fees and without refunded orders. Months follow Jakarta time. Total workspaces: {workspaces}.</p>

    <Panel className="overflow-x-auto" aria-labelledby="ending">
      <PanelHeader id="ending" title="Plans ending within 14 days" description="Plans do not renew by themselves and the app sends no reminders, so contact these owners." />
      {endingSoon.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground sm:px-5">No plans end in the next 14 days.</p> : <table className="w-full min-w-[520px] text-sm">
        <thead className="text-left text-xs text-muted-foreground"><tr className="border-b border-border"><th scope="col" className={headCell}>Owner</th><th scope="col" className={headCell}>Plan</th><th scope="col" className={headCell}>Ends</th></tr></thead>
        <tbody>{endingSoon.map((item) => <tr key={item.accountId} className="border-b border-border last:border-0">
          <td className={cell}>{item.ownerName}<a className="block text-muted-foreground underline underline-offset-2" href={`mailto:${item.ownerEmail}`}>{item.ownerEmail}</a></td>
          <td className={cell}>{item.planName}</td><td className={cell}>{day(item.paidUntil)}</td>
        </tr>)}</tbody>
      </table>}
    </Panel>

    <Panel className="overflow-x-auto" aria-labelledby="ai-asisten">
      <PanelHeader id="ai-asisten" title={`AI Asisten: ${demand.teams} of ${aiAsistenGoal.teams} teams interested`} description={`People who clicked “Notify me” at ${rupiah(aiAsisten.monthly)} per month, without your own account. Build it only if ${aiAsistenGoal.teams} teams ask and 2 tell you they would pay. Decide on ${aiAsistenGoal.decideOn}.`} />
      {demand.people.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground sm:px-5">No requests yet.</p> : <table className="w-full min-w-[520px] text-sm">
        <thead className="text-left text-xs text-muted-foreground"><tr className="border-b border-border"><th scope="col" className={headCell}>Person</th><th scope="col" className={headCell}>Workspace</th><th scope="col" className={headCell}>Asked</th></tr></thead>
        <tbody>{demand.people.map((item) => <tr key={item.id} className="border-b border-border last:border-0">
          <td className={cell}>{item.name}<a className="block text-muted-foreground underline underline-offset-2" href={`mailto:${item.email}`}>{item.email}</a></td>
          <td className={cell}>{item.workspace}</td><td className={cell}>{day(item.createdAt)}</td>
        </tr>)}</tbody>
      </table>}
    </Panel>

    <Panel aria-labelledby="activity">
      <PanelHeader id="activity" title="Recent changes made here" description="Every manual change to orders and vouchers on this dashboard." />
      {actions.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground sm:px-5">No changes yet.</p> : <ul>{actions.map((item) => <li key={item.id} className="border-b border-border px-4 py-3 text-sm last:border-0 sm:px-5">
        {actionLabels[item.action]} <span className="font-mono text-xs">{item.target}</span>{item.detail && <>: {item.detail}</>}
        <span className="block text-muted-foreground">{item.actor ?? "Deleted account"}, {dayTime(item.createdAt)}</span>
      </li>)}</ul>}
    </Panel>
  </FounderShell>;
}
