"use server";

import { redirect } from "next/navigation";
import { createOrder } from "@/lib/server/orders";
import { refreshOrderPayment, snapTokenForOrder } from "@/lib/server/order-payments";

export async function createOrderAction(formData: FormData) {
  const plan = String(formData.get("plan") ?? "");
  const period = String(formData.get("period") ?? "");
  if (formData.get("terms") !== "on") redirect(`/pesan?paket=${encodeURIComponent(plan)}&periode=${encodeURIComponent(period)}&error=terms`);
  const result = await createOrder({ workspaceId: formData.get("workspaceId"), plan, period });
  if ("error" in result) redirect(`/pesan?paket=${encodeURIComponent(plan)}&periode=${encodeURIComponent(period)}&error=${result.error}`);
  redirect(`/pesan/${result.orderId}`);
}

export async function snapTokenAction(orderId: string) {
  return snapTokenForOrder(orderId);
}

export async function refreshOrderPaymentAction(orderId: string) {
  await refreshOrderPayment(orderId);
}
