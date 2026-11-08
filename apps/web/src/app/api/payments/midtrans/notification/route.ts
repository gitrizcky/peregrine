import { NextResponse } from "next/server";
import { handleMidtransNotification } from "@/lib/server/order-payments";

/**
 * Midtrans Payment Notification URL: https://kanbankita.my.id/api/payments/midtrans/notification
 * (Midtrans dashboard → Settings → Payment → Notification URL). Midtrans retries any non-2xx response, so only
 * a missing configuration is rejected; unknown orders (such as dashboard test pings) get 200.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const result = await handleMidtransNotification(body);
  if (result === "unavailable") return NextResponse.json({ error: "payments not configured" }, { status: 503 });
  return NextResponse.json({ status: result });
}
