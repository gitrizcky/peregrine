import { createHash, randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL, MAYA } from "../env";

// playwright.config.ts lists Maya in FOUNDER_EMAILS.
test.describe.configure({ mode: "serial" });
const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
test.afterAll(() => sql.end());

async function sessionFor(name: string, hoursAgo: number) {
  const token = randomBytes(32).toString("base64url");
  await sql`insert into peregrine.sessions (user_id, token_hash, expires_at, created_at)
    select id, ${createHash("sha256").update(token).digest("base64url")}, now() + interval '1 day', now() - ${hoursAgo} * interval '1 hour' from peregrine.users where name = ${name}`;
  return { cookies: [{ name: "peregrine_session", value: token, domain: "localhost", path: "/", expires: -1, httpOnly: true, secure: false, sameSite: "Lax" as const }], origins: [] };
}

test("only the founder can open the dashboard", async ({ browser, baseURL }) => {
  const visitor = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const member = await browser.newContext({ baseURL, storageState: await sessionFor("Nolan Price", 0) });
  for (const path of ["/founder", "/founder/orders", "/founder/vouchers", "/founder/verify"]) {
    const signedOut = await visitor.request.get(path, { maxRedirects: 0 });
    expect(signedOut.status()).toBe(307);
    expect(signedOut.headers().location).toMatch(/\/login$/);
    const denied = await member.request.get(path, { maxRedirects: 0 });
    expect(denied.status()).toBe(404);
    expect(await denied.text()).not.toMatch(/Revenue|founder dashboard|KanbanKita founder/i);
  }
  await visitor.close();
  await member.close();
});

test("an old login must be renewed and returns to the dashboard", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, storageState: await sessionFor("Maya Chen", 13) });
  const page = await context.newPage();
  await page.goto("/founder/orders");
  await expect(page).toHaveURL(/\/founder\/verify$/);
  await page.getByRole("button", { name: "Log in again" }).click();
  await page.getByLabel("Email").fill(MAYA.email);
  await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/founder$/);
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
  await context.close();
});

test("the founder records a transfer and a refund, and manages vouchers", async ({ page }) => {
  await sql`insert into peregrine.orders (order_number, billing_account_id, workspace_id, user_id, plan, billing_period, member_limit, amount, expires_at)
    select 'KK-20261228-FOUNDR', billing_account_id, id, created_by, 'tim', 'bulanan', 15, 299000, now() + interval '2 days' from peregrine.workspaces where slug = 'acme'`;
  await page.goto("/founder/orders");
  await page.getByLabel("Search").fill("foundr");
  await page.getByRole("button", { name: "Search" }).click();
  const row = page.getByRole("row", { name: /KK-20261228-FOUNDR/ });
  await expect(page.getByRole("row")).toHaveCount(2);
  await expect(row).toContainText("maya@example.com");
  await row.getByText("Mark paid…").click();
  await row.getByLabel("Reference").fill("BCA 0012");
  await row.getByRole("button", { name: "Mark paid" }).click();
  await expect(page.getByRole("status")).toContainText("Order marked paid");
  await expect(row).toContainText("Ref BCA 0012");
  await row.getByText("Mark refunded…").click();
  await row.getByLabel("Reference").fill("BCA 0013");
  await row.getByRole("button", { name: "Mark refunded" }).click();
  await expect(page.getByRole("status")).toContainText("Order marked refunded");
  await expect(row).toContainText("Refunded");

  await page.getByRole("link", { name: "Vouchers" }).click();
  await page.getByLabel("Code").fill("founder15");
  await page.getByLabel("Discount", { exact: true }).fill("15");
  await page.getByRole("button", { name: "Create voucher" }).click();
  await expect(page.getByRole("status")).toContainText("Voucher created");
  await page.getByRole("button", { name: "Stop FOUNDER15" }).click();
  await expect(page.getByRole("row", { name: /FOUNDER15/ })).toContainText("Stopped");

  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByRole("region", { name: "Recent changes made here" })).toContainText("Marked order refunded KK-20261228-FOUNDR: BCA 0013");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
