import { createVoucherAction, setVoucherActiveAction } from "@/actions/founder-actions";
import { cell, day, FounderShell, headCell } from "@/components/founder/shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Panel, PanelHeader } from "@/components/ui/page";
import { billingPeriods, paidPlans, rupiah } from "@/lib/billing/plans";
import { discountLabel, minimumCharge } from "@/lib/billing/vouchers";
import { founderVouchers } from "@/lib/server/founder";
import { requireFounder } from "@/lib/server/founder-access";

const periodLabels = { bulanan: "Monthly", tahunan: "Annual" } as const;
const label = "mb-1 block text-sm font-medium";
const check = "flex items-center gap-2 text-sm";

export default async function Page({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  await requireFounder();
  const { notice } = await searchParams;
  const list = await founderVouchers();
  const now = new Date();
  const state = (voucher: (typeof list)[number]["voucher"], used: number) =>
    !voucher.active ? "Stopped" : voucher.expiresAt && voucher.expiresAt <= now ? "Ended" : voucher.maxUses !== null && used >= voucher.maxUses ? "Used up" : voucher.startsAt && voucher.startsAt > now ? "Not started" : "Active";

  return <FounderShell current="/founder/vouchers" notice={notice}>
    <h1 className="text-2xl font-semibold tracking-tight">Vouchers</h1>
    <Panel aria-labelledby="new-voucher">
      <PanelHeader id="new-voucher" title="New voucher" description={`Works once per billing account, not for upgrades. Buyers always pay at least ${rupiah(minimumCharge)}.`} />
      <form action={createVoucherAction} className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
        <div><label htmlFor="code" className={label}>Code</label><Input id="code" name="code" required minLength={3} maxLength={32} pattern="[A-Za-z0-9\-]+" title="Letters, digits and dashes" placeholder="LAUNCH20" autoComplete="off" className="uppercase placeholder:normal-case" /></div>
        <div><label htmlFor="type" className={label}>Discount type</label><NativeSelect id="type" name="type"><option value="percent">Percent (1–99)</option><option value="amount">Rupiah</option></NativeSelect></div>
        <div><label htmlFor="value" className={label}>Discount</label><Input id="value" name="value" type="number" inputMode="numeric" min={1} step={1} required placeholder="20" /></div>
        <div><label htmlFor="maxUses" className={label}>Total uses (optional)</label><Input id="maxUses" name="maxUses" type="number" inputMode="numeric" min={1} step={1} placeholder="No limit" /></div>
        <div><label htmlFor="lastDay" className={label}>Last day (optional)</label><Input id="lastDay" name="lastDay" type="date" /></div>
        <div className="sm:col-span-1 lg:col-span-3"><label htmlFor="note" className={label}>Private note (optional)</label><Input id="note" name="note" maxLength={200} placeholder="What this voucher is for" /></div>
        <fieldset className="sm:col-span-2"><legend className={label}>Plans (none ticked = all)</legend><div className="flex flex-wrap gap-4">{paidPlans.map((plan) => <label key={plan.id} className={check}><input type="checkbox" name="plans" value={plan.id} className="size-4 accent-primary" /> {plan.name}</label>)}</div></fieldset>
        <fieldset className="sm:col-span-2"><legend className={label}>Billing (none ticked = both)</legend><div className="flex flex-wrap gap-4">{(Object.keys(billingPeriods) as (keyof typeof billingPeriods)[]).map((period) => <label key={period} className={check}><input type="checkbox" name="billingPeriods" value={period} className="size-4 accent-primary" /> {periodLabels[period]}</label>)}</div></fieldset>
        <div className="sm:col-span-2 lg:col-span-4"><Button type="submit">Create voucher</Button></div>
      </form>
    </Panel>

    <Panel className="overflow-x-auto">
      {list.length === 0 ? <p className="px-4 py-10 text-center text-sm text-muted-foreground">No vouchers yet.</p> : <table className="w-full min-w-[860px] text-sm">
        <caption className="sr-only">Vouchers</caption>
        <thead className="text-left text-xs text-muted-foreground"><tr className="border-b border-border">
          <th scope="col" className={headCell}>Code</th><th scope="col" className={headCell}>Discount</th><th scope="col" className={headCell}>Valid for</th><th scope="col" className={headCell}>Used</th><th scope="col" className={`${headCell} text-right`}>Revenue</th><th scope="col" className={headCell}>Status</th><th scope="col" className={headCell}>Change</th>
        </tr></thead>
        <tbody>{list.map(({ voucher, used, waiting, discount, revenue }) => {
          const status = state(voucher, used);
          return <tr key={voucher.id} className="border-b border-border last:border-0">
            <td className={cell}><span className="font-mono text-xs">{voucher.code}</span>{voucher.note && <span className="block max-w-56 text-muted-foreground">{voucher.note}</span>}</td>
            <td className={cell}>{discountLabel(voucher)}</td>
            <td className={cell}>{voucher.plans?.map((id) => paidPlans.find((plan) => plan.id === id)?.name ?? id).join(", ") ?? "All plans"}<span className="block text-muted-foreground">{voucher.billingPeriods?.map((id) => periodLabels[id as keyof typeof periodLabels] ?? id).join(", ") ?? "Monthly and annual"}</span></td>
            <td className={`${cell} tabular-nums`}>{used}{voucher.maxUses !== null && ` of ${voucher.maxUses}`}{waiting > 0 && <span className="block text-muted-foreground">{waiting} awaiting payment</span>}</td>
            <td className={`${cell} text-right tabular-nums whitespace-nowrap`}>{rupiah(revenue)}<span className="block text-muted-foreground">{rupiah(discount)} given</span></td>
            <td className={cell}><Badge variant={status === "Active" ? "default" : "secondary"}>{status}</Badge>{voucher.expiresAt && <span className="mt-1 block text-muted-foreground">Until {day(voucher.expiresAt)}</span>}</td>
            <td className={cell}><form action={setVoucherActiveAction}><input type="hidden" name="id" value={voucher.id} /><input type="hidden" name="active" value={String(!voucher.active)} />
              <Button size="sm" variant="outline" type="submit" aria-label={`${voucher.active ? "Stop" : "Resume"} ${voucher.code}`}>{voucher.active ? "Stop" : "Resume"}</Button></form></td>
          </tr>;
        })}</tbody>
      </table>}
    </Panel>
  </FounderShell>;
}
