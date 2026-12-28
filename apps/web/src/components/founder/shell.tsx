import Link from "next/link";
import { logoutAction } from "@/actions/auth-actions";
import { Button } from "@/components/ui/button";
import type { FounderNotice } from "@/lib/server/founder";
import { cn } from "@/lib/utils";

const tabs = [["Overview", "/founder"], ["Orders", "/founder/orders"], ["Vouchers", "/founder/vouchers"]] as const;

const notices: Record<FounderNotice, { text: string; error?: true }> = {
  "order-paid": { text: "Order marked paid. The plan is active." },
  "order-refunded": { text: "Order marked refunded. The plan it bought has ended." },
  "voucher-created": { text: "Voucher created. It works at checkout now." },
  "voucher-stopped": { text: "Voucher stopped. Orders already created with it keep their price." },
  "voucher-resumed": { text: "Voucher is active again." },
  "duplicate-resolved": { text: "Duplicate payment marked as handled." },
  changed: { text: "Nothing was changed: this item was already updated. Check its current status.", error: true },
  "already-paid": { text: "The buyer already paid this order through Midtrans, so it is now marked paid. If a transfer arrived too, refund it.", error: true },
  "payment-open": { text: "Not marked paid: the buyer has an open Midtrans payment that could not be closed. Try again in a few minutes.", error: true },
  "invalid-note": { text: "Add a reference, such as the bank transfer number.", error: true },
  "invalid-voucher": { text: "Voucher not created. Check the code (3–32 letters, digits or dashes), the discount (1–99% or a Rupiah amount) and the last day.", error: true },
  "voucher-exists": { text: "Voucher not created: that code already exists.", error: true },
};

export function FounderShell({ current, notice, children }: { current: (typeof tabs)[number][1]; notice?: string | string[]; children: React.ReactNode }) {
  const message = typeof notice === "string" && Object.hasOwn(notices, notice) ? notices[notice as FounderNotice] : null;
  return <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
    <header className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-border pb-4">
      <p className="text-lg font-semibold tracking-tight">KanbanKita founder</p>
      <nav aria-label="Founder" className="order-last flex w-full gap-1 sm:order-none sm:w-auto sm:flex-1">
        {tabs.map(([label, href]) => <Link key={href} href={href} aria-current={href === current ? "page" : undefined}
          className={cn("rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground", href === current && "bg-muted text-foreground")}>{label}</Link>)}
      </nav>
      <form action={logoutAction}><Button variant="outline" size="sm" type="submit">Log out</Button></form>
    </header>
    {message && <p role={message.error ? "alert" : "status"} className={cn("mb-6 rounded-lg border px-4 py-3 text-sm", message.error ? "border-destructive/30 bg-destructive/10 text-destructive" : "border-border bg-accent text-accent-foreground")}>{message.text}</p>}
    <main className="space-y-6">{children}</main>
  </div>;
}

export const day = (value: Date) => value.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
export const dayTime = (value: Date) => value.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }) + " WIB";
export const cell = "px-4 py-3 align-top";
export const headCell = "px-4 py-2 font-medium";
