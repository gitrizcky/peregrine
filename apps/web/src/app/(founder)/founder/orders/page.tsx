import Link from "next/link";
import { markOrderPaidAction, markOrderRefundedAction } from "@/actions/founder-actions";
import { cell, dayTime, FounderShell, headCell } from "@/components/founder/shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Panel } from "@/components/ui/page";
import { rupiah } from "@/lib/billing/plans";
import { founderOrders, orderFilters, type OrderFilter } from "@/lib/server/founder";
import { requireFounder } from "@/lib/server/founder-access";

const labels: Record<OrderFilter, string> = { all: "All statuses", pending: "Awaiting payment", paid: "Paid", refunded: "Refunded", expired: "Expired", cancelled: "Cancelled" };

/** Opens in place and asks for a reference, so an order is never changed by a single stray click. */
function OrderChange({ order, action, title, explanation, placeholder, destructive }: {
  order: { id: string; orderNumber: string }; action: (formData: FormData) => Promise<void>; title: string; explanation: string; placeholder: string; destructive?: boolean;
}) {
  const field = `note-${order.id}`;
  return <details className="min-w-56">
    <summary className="cursor-pointer text-sm font-medium underline underline-offset-2">{title}…</summary>
    <form action={action} className="mt-2 max-w-xs space-y-2">
      <input type="hidden" name="id" value={order.id} /><input type="hidden" name="orderNumber" value={order.orderNumber} />
      <p className="text-sm text-muted-foreground">{explanation}</p>
      <label htmlFor={field} className="block text-sm font-medium">Reference</label>
      <Input id={field} name="note" required maxLength={200} placeholder={placeholder} autoComplete="off" />
      <Button size="sm" type="submit" variant={destructive ? "destructive" : "default"}>{title}</Button>
    </form>
  </details>;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireFounder();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  const filter = orderFilters.find((item) => item === params.status) ?? "all";
  const page = Math.min(1000, Math.max(1, Number.parseInt(String(params.page), 10) || 1));
  const { orders, more } = await founderOrders({ query, filter, page });
  const link = (target: number) => `/founder/orders?${new URLSearchParams({ ...(query && { q: query }), ...(filter !== "all" && { status: filter }), page: String(target) })}`;

  return <FounderShell current="/founder/orders" notice={params.notice}>
    <h1 className="text-2xl font-semibold tracking-tight">Orders</h1>
    <form action="/founder/orders" className="flex flex-wrap items-end gap-3">
      <div className="min-w-60 flex-1"><label htmlFor="q" className="mb-1 block text-sm font-medium">Search</label>
        <Input id="q" name="q" type="search" defaultValue={query} placeholder="Order number, workspace, buyer or full email" /></div>
      <div className="w-48"><label htmlFor="status" className="mb-1 block text-sm font-medium">Status</label>
        <NativeSelect id="status" name="status" defaultValue={filter}>{orderFilters.map((item) => <option key={item} value={item}>{labels[item]}</option>)}</NativeSelect></div>
      <Button type="submit">Search</Button>
    </form>

    <Panel className="overflow-x-auto">
      {orders.length === 0 ? <p className="px-4 py-10 text-center text-sm text-muted-foreground">No orders match. {(query || filter !== "all") && <Link className="underline underline-offset-2" href="/founder/orders">Show all orders</Link>}</p> : <table className="w-full min-w-[980px] text-sm">
        <caption className="sr-only">Orders</caption>
        <thead className="text-left text-xs text-muted-foreground"><tr className="border-b border-border">
          <th scope="col" className={headCell}>Order</th><th scope="col" className={headCell}>Buyer</th><th scope="col" className={headCell}>Plan</th><th scope="col" className={`${headCell} text-right`}>Amount</th><th scope="col" className={headCell}>Status</th><th scope="col" className={headCell}>Change</th>
        </tr></thead>
        <tbody>{orders.map((order) => <tr key={order.id} className="border-b border-border last:border-0">
          <td className={cell}><span className="font-mono text-xs whitespace-nowrap">{order.orderNumber}</span><span className="block text-muted-foreground">{dayTime(order.createdAt)}</span></td>
          <td className={cell}>{order.buyerName}<span className="block text-muted-foreground">{order.buyerEmail}</span><span className="block text-muted-foreground">{order.workspace ?? "Deleted workspace"}</span></td>
          <td className={cell}>{order.kind === "upgrade" ? `Upgrade to ${order.planName}` : order.planName}<span className="block text-muted-foreground">{order.billingPeriod === "tahunan" ? "Annual" : "Monthly"}</span></td>
          <td className={`${cell} text-right tabular-nums whitespace-nowrap`}>{rupiah(order.amount)}{order.discountAmount > 0 && <span className="block text-muted-foreground">{order.voucher} −{rupiah(order.discountAmount)}</span>}</td>
          <td className={cell}><Badge variant={order.status === "paid" ? "default" : order.status === "refunded" ? "destructive" : "secondary"}>{labels[order.status]}</Badge>
            {order.paidAt && <span className="mt-1 block text-muted-foreground">Paid {dayTime(order.paidAt)}, {order.provider === "midtrans" ? "Midtrans" : "manual"}</span>}
            {order.reference && <span className="block max-w-56 text-xs break-all text-muted-foreground">Ref {order.reference}</span>}
            {order.refundedAt && <span className="block text-muted-foreground">Refunded {dayTime(order.refundedAt)}</span>}</td>
          <td className={cell}>
            {order.canMarkPaid && <OrderChange order={order} action={markOrderPaidAction} title="Mark paid" placeholder="Bank transfer number"
              explanation={`Only after ${rupiah(order.amount)} has reached your bank account. This starts the plan and closes any open Midtrans payment.`} />}
            {order.canMarkRefunded && <OrderChange order={order} action={markOrderRefundedAction} title="Mark refunded" placeholder="Refund transfer number" destructive
              explanation="This does not send money. Use it after you returned a virtual account or bank transfer yourself. Refunds made in Midtrans update by themselves. The plan ends right away." />}
          </td>
        </tr>)}</tbody>
      </table>}
    </Panel>
    {(page > 1 || more) && <nav aria-label="Pages" className="flex items-center gap-3 text-sm">
      {page > 1 && <Button asChild size="sm" variant="outline"><Link href={link(page - 1)}>Newer</Link></Button>}
      <span className="text-muted-foreground">Page {page}</span>
      {more && <Button asChild size="sm" variant="outline"><Link href={link(page + 1)}>Older</Link></Button>}
    </nav>}
  </FounderShell>;
}
