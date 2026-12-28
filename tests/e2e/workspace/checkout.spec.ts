import { expect, test } from "@playwright/test";
import { MAYA } from "../env";

test.describe("checkout", () => {
  test("an admin orders a paid plan from the pricing page and sees payment steps on the site", async ({ page }) => {
    test.skip(Boolean(process.env.E2E_MIDTRANS_SERVER_KEY), "covers manual payment; midtrans-sandbox.spec.ts covers Snap");
    await page.goto("/harga");
    await page.getByRole("article", { name: "50+" }).getByRole("link", { name: "Pesan paket" }).click();
    await expect(page).toHaveURL(/\/pesan\?paket=50-plus$/);

    await page.getByRole("list", { name: "Periode" }).getByRole("link", { name: /Tahunan/ }).click();
    const summary = page.getByRole("complementary", { name: "Ringkasan pesanan" });
    await expect(summary).toContainText("Rp 14.990.000");

    // Acme is seeded on 50+, so ordering it again is a renewal at full price.
    const create = page.getByRole("button", { name: "Perpanjang · Rp 14.990.000" });
    await page.getByRole("checkbox", { name: /Saya menyetujui/ }).check();
    await create.click();

    await expect(page).toHaveURL(/\/pesan\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1, name: "Selesaikan pembayaran" })).toBeVisible();
    const order = page.getByRole("complementary", { name: "Ringkasan pesanan" });
    await expect(order).toContainText(/KK-\d{8}-[A-Z0-9]{6}/);
    await expect(order).toContainText("Menunggu pembayaran");
    await expect(order).toContainText("Rp 14.990.000");
    await expect(page.getByRole("link", { name: "Konfirmasi via WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/6281311040040\?text=/);
    const back = page.getByRole("link", { name: /Kembali ke workspace/ });
    await expect(back).toHaveAttribute("href", /^\/[a-z0-9-]+\/team\/[0-9a-f-]+\/issues$/);

    // Submitting the same order again reuses the pending one instead of piling up duplicates.
    const first = page.url();
    await page.goto("/pesan?paket=50-plus&periode=tahunan");
    await page.getByRole("checkbox", { name: /Saya menyetujui/ }).check();
    await page.getByRole("button", { name: /^(Buat pesanan|Perpanjang) · / }).click();
    await expect(page).toHaveURL(first);
  });

  test("a voucher lowers the price from checkout through to the order", async ({ page }) => {
    await page.goto("/pesan?paket=50-plus&periode=tahunan");
    const summary = page.getByRole("complementary", { name: "Ringkasan pesanan" });
    const code = page.getByLabel("Punya kode voucher?");
    await code.fill("skala50");
    await page.getByRole("button", { name: "Pakai" }).click();
    await expect(page.getByText("Voucher ini tidak berlaku untuk paket atau periode yang dipilih.")).toBeVisible();
    await expect(summary).toContainText("Rp 14.990.000");

    await code.fill("hemat20");
    await page.getByRole("button", { name: "Pakai" }).click();
    await expect(page.getByText("Anda hemat Rp 2.998.000")).toBeVisible();
    await expect(summary).toContainText("Rp 11.992.000");
    // Changing the period keeps the voucher.
    await page.getByRole("list", { name: "Periode" }).getByRole("link", { name: /Bulanan/ }).click();
    await expect(summary).toContainText("Rp 1.199.200");

    await page.getByRole("checkbox", { name: /Saya menyetujui/ }).check();
    await page.getByRole("button", { name: "Perpanjang · Rp 1.199.200" }).click();
    await expect(page).toHaveURL(/\/pesan\/[0-9a-f-]{36}$/);
    await expect(summary).toContainText("Voucher HEMAT20");
    await expect(summary).toContainText("Rp 1.199.200");
    await expect(page.getByText(/Bayar Rp 1\.199\.200 sebelum/)).toBeVisible();
  });

  test("signed-out buyers sign in and return to checkout; signed-out visitors cannot open the order", async ({ page, browser, baseURL }) => {
    await page.goto("/pesan?paket=tim");
    await page.getByRole("checkbox", { name: /Saya menyetujui/ }).check();
    await page.getByRole("button", { name: /^(Buat pesanan|Perpanjang) · / }).click();
    await expect(page).toHaveURL(/\/pesan\/[0-9a-f-]{36}$/);
    const orderUrl = page.url();

    const guest = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
    const visitor = await guest.newPage();
    await visitor.goto("/pesan?paket=tim");
    await expect(visitor.getByRole("complementary", { name: "Ringkasan pesanan" })).toContainText("Rp 299.000");
    await visitor.getByRole("link", { name: "Masuk untuk memesan" }).click();
    await expect(visitor).toHaveURL(/\/login\?next=%2Fpesan%3Fpaket%3Dtim%26periode%3Dbulanan$/);
    await visitor.getByLabel("Email").fill(MAYA.email);
    await visitor.getByLabel("Password", { exact: true }).fill(MAYA.password);
    await visitor.getByRole("button", { name: "Log in" }).click();
    await expect(visitor).toHaveURL(/\/pesan\?paket=tim&periode=bulanan$/);
    await guest.close();

    // A login link cannot redirect off-site.
    const other = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
    const stranger = await other.newPage();
    await stranger.goto("/login?next=https://evil.example/");
    await expect(stranger.locator('input[name="next"]')).toHaveCount(0);
    await stranger.goto(orderUrl);
    await expect(stranger).toHaveURL(/\/login\?next=%2Fpesan%2F/);
    await other.close();
  });
});

test("the Midtrans notification endpoint refuses requests when payments are not configured", async ({ request }) => {
  test.skip(Boolean(process.env.E2E_MIDTRANS_SERVER_KEY), "payments are configured in sandbox runs");
  const response = await request.post("/api/payments/midtrans/notification", { data: { order_id: "KK-20261108-ABCDEF-1", status_code: "200", gross_amount: "299000.00", signature_key: "forged", transaction_status: "settlement" } });
  expect(response.status()).toBe(503);
});

test("the marketing header shows the signed-in person and a link to their workspace", async ({ page, browser, baseURL }) => {
  await page.goto("/harga");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: /Buka workspace/ })).toHaveAttribute("href", /^\/[a-z0-9-]+\/team\/[0-9a-f-]+\/issues$/);
  await expect(header).toContainText("Maya");
  await expect(header.getByRole("link", { name: "Masuk" })).toHaveCount(0);

  const guest = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const visitor = await guest.newPage();
  await visitor.goto("/harga");
  await expect(visitor.getByRole("banner").getByRole("link", { name: "Masuk" })).toBeVisible();
  await expect((await visitor.request.get("/api/session")).json()).resolves.toEqual({ name: null });
  await guest.close();
});
