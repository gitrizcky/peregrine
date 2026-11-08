import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL } from "../env";

// Talks to the real Midtrans sandbox; runs only with E2E_MIDTRANS_SERVER_KEY and E2E_MIDTRANS_CLIENT_KEY set.
const serverKey = process.env.E2E_MIDTRANS_SERVER_KEY;
const clientKey = process.env.E2E_MIDTRANS_CLIENT_KEY;
test.skip(!serverKey || !clientKey, "Midtrans sandbox keys not provided");

const api = "https://api.sandbox.midtrans.com";
const auth = () => ({ Accept: "application/json", "Content-Type": "application/json", Authorization: "Basic " + Buffer.from(`${serverKey}:`).toString("base64") });
const charge = async (body: object) => (await fetch(`${api}/v2/charge`, { method: "POST", headers: auth(), body: JSON.stringify(body) })).json();
const status = async (orderId: string) => (await fetch(`${api}/v2/${orderId}/status`, { headers: auth() })).json();

test("a buyer switches away from an issued BCA virtual account, and a paid attempt is never expired", async ({ page }) => {
  test.setTimeout(120_000);
  const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    await page.goto("/pesan?paket=skala&periode=bulanan");
    await page.getByRole("checkbox", { name: /Saya menyetujui/ }).check();
    await page.getByRole("button", { name: /^(Buat pesanan|Perpanjang) · / }).click();
    await expect(page).toHaveURL(/\/pesan\/[0-9a-f-]{36}$/);
    const orderId = page.url().split("/").at(-1)!;
    const gatewayId = async () => (await sql`select gateway_order_id from peregrine.orders where id = ${orderId}`)[0].gateway_order_id as string | null;

    // Opening the popup creates attempt 1; choosing BCA VA there is the same as this Core API charge.
    await page.getByRole("button", { name: /Bayar sekarang/ }).click();
    await expect(page.locator("iframe#snap-midtrans")).toBeVisible({ timeout: 30_000 });
    const first = await gatewayId();
    expect(first).toMatch(/-1$/);
    const va = await charge({ payment_type: "bank_transfer", bank_transfer: { bank: "bca" }, transaction_details: { order_id: first, gross_amount: 849_000 } });
    expect(va.transaction_status).toBe("pending");

    await page.reload();
    page.on("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Ganti metode pembayaran" }).click();
    await expect(page.locator("iframe#snap-midtrans")).toBeVisible({ timeout: 30_000 });
    await expect.poll(gatewayId).toMatch(/-2$/);
    expect((await status(first!)).transaction_status).toBe("expire");

    // Attempt 2 gets paid by card before the buyer asks to switch again: the order becomes paid, nothing is expired.
    const second = await gatewayId();
    const card = await (await fetch(`${api}/v2/token?${new URLSearchParams({ client_key: clientKey!, card_number: "4811111111111114", card_exp_month: "12", card_exp_year: String(new Date().getFullYear() + 2), card_cvv: "123" })}`)).json();
    const paid = await charge({ payment_type: "credit_card", credit_card: { token_id: card.token_id, authentication: false }, transaction_details: { order_id: second, gross_amount: 849_000 } });
    expect(paid.transaction_status).toBe("capture");
    await page.reload();
    await page.getByRole("button", { name: "Ganti metode pembayaran" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Lunas" })).toBeVisible({ timeout: 30_000 });
    expect((await status(second!)).transaction_status).toBe("capture");

    // A notification whose signature does not match our key (Midtrans signs with the account's current key) is
    // still accepted: the status is re-read from Midtrans, so Midtrans stops retrying and nothing is trusted blindly.
    const notified = await page.request.post("/api/payments/midtrans/notification", {
      data: { order_id: second, status_code: "200", gross_amount: "849000.00", transaction_status: "capture", fraud_status: "accept", signature_key: "0".repeat(128) },
    });
    expect(notified.status()).toBe(200);
    expect(await notified.json()).toEqual({ status: "ok" });
  } finally {
    await sql.end();
  }
});
