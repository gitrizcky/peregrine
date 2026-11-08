"use server";

import { redirect } from "next/navigation";
import { createOrder } from "@/lib/server/orders";
import { changePaymentMethod, refreshOrderPayment, snapTokenForOrder } from "@/lib/server/order-payments";

export async function createOrderAction(formData: FormData) {
  const plan = String(formData.get("plan") ?? "");
  const period = String(formData.get("period") ?? "");
  const workspaceId = String(formData.get("workspaceId") ?? "");
  const back = (error: string) => `/pesan?${new URLSearchParams({ paket: plan, periode: period, workspace: workspaceId, error })}`;
  if (formData.get("terms") !== "on") redirect(back("terms"));
  const result = await createOrder({ workspaceId, plan, period });
  if ("error" in result) redirect(back(result.error));
  redirect(`/pesan/${result.orderId}`);
}

export async function snapTokenAction(orderId: string) {
  return snapTokenForOrder(orderId);
}

export async function refreshOrderPaymentAction(orderId: string) {
  await refreshOrderPayment(orderId);
}

export async function changePaymentMethodAction(orderId: string) {
  return changePaymentMethod(orderId);
}
