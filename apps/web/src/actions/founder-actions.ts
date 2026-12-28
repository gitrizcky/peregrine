"use server";

import { redirect } from "next/navigation";
import { clearSession } from "@/lib/server/auth";
import { createVoucher, markOrderPaid, markOrderRefunded, resolveDuplicatePayment, setVoucherActive } from "@/lib/server/founder";
import { founderAccess, requireFounder } from "@/lib/server/founder-access";

const text = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();
const toOrder = (formData: FormData, notice: string): never => redirect(`/founder/orders?${new URLSearchParams({ q: text(formData, "orderNumber"), notice })}`);

export async function markOrderPaidAction(formData: FormData) {
  const founder = await requireFounder();
  const note = text(formData, "note").slice(0, 200);
  toOrder(formData, note ? await markOrderPaid(founder.id, text(formData, "id"), note) : "invalid-note");
}

export async function markOrderRefundedAction(formData: FormData) {
  const founder = await requireFounder();
  const note = text(formData, "note").slice(0, 200);
  toOrder(formData, note ? await markOrderRefunded(founder.id, text(formData, "id"), note) : "invalid-note");
}

export async function resolveDuplicatePaymentAction(formData: FormData) {
  const founder = await requireFounder();
  redirect(`/founder?notice=${await resolveDuplicatePayment(founder.id, text(formData, "id"))}`);
}

export async function createVoucherAction(formData: FormData) {
  const founder = await requireFounder();
  const notice = await createVoucher(founder.id, {
    code: text(formData, "code"), type: text(formData, "type"), value: text(formData, "value"), maxUses: text(formData, "maxUses"), lastDay: text(formData, "lastDay"),
    plans: formData.getAll("plans"), billingPeriods: formData.getAll("billingPeriods"), note: text(formData, "note"),
  });
  redirect(`/founder/vouchers?notice=${notice}`);
}

export async function setVoucherActiveAction(formData: FormData) {
  const founder = await requireFounder();
  redirect(`/founder/vouchers?notice=${await setVoucherActive(founder.id, text(formData, "id"), text(formData, "active") === "true")}`);
}

/** Ends this browser's old session so the founder signs in again and returns to the dashboard. */
export async function signInAgainAction() {
  const { state } = await founderAccess();
  if (state === "stale") await clearSession();
  redirect(state === "stale" ? "/login?next=%2Ffounder" : "/founder");
}
