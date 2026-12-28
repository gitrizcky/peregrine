import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL, MAYA } from "../env";
import { emailHash } from "../../../packages/database/src/email-crypto";

test("an admin on a paid plan upgrades from settings and pays only the difference", async ({ page }) => {
  const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
  const slug = `billing-${Date.now().toString(36)}`;
  try {
    // A workspace of its own, on Tim since 20 days ago, so other checkout tests keep seeing new orders.
    const [{ id: userId }] = await sql`select id from peregrine.users where email_hash = ${emailHash(MAYA.email)}`;
    const [{ id: accountId }] = await sql`insert into peregrine.billing_accounts (owner_id) values (${userId}) returning id`;
    const [{ id: workspaceId }] = await sql`insert into peregrine.workspaces (name, slug, created_by, billing_account_id) values ('Billing Co', ${slug}, ${userId}, ${accountId}) returning id`;
    await sql`insert into peregrine.workspace_members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'Admin')`;
    await sql`insert into peregrine.orders (order_number, billing_account_id, workspace_id, user_id, plan, billing_period, member_limit, amount, status, expires_at, paid_at)
      values (${`KK-20260101-${slug.slice(-6).toUpperCase().padEnd(6, "X")}`}, ${accountId}, ${workspaceId}, ${userId}, 'tim', 'bulanan', 15, 299000, 'paid', now(), now() - interval '20 days')`;

    await page.goto(`/${slug}/settings#billing`);
    const billing = page.getByRole("region", { name: "Plan & billing" });
    await expect(billing).toContainText("Tim");
    await expect(billing).toContainText(/paid until/);
    await expect(billing).toContainText("1 / 15");
    await expect(billing.getByRole("table")).toContainText("Paid");

    await billing.getByRole("link", { name: /Upgrade to Tumbuh/ }).click();
    await expect(page).toHaveURL(new RegExp(`/pesan\\?paket=tumbuh&periode=bulanan&workspace=${workspaceId}$`));
    const summary = page.getByRole("complementary", { name: "Ringkasan pesanan" });
    await expect(summary).toContainText("Upgrade dari Tim");
    await expect(page.getByText(/dalam akun billing ini \(Billing Co\)/)).toBeVisible();
    // About 10 of ~30 days left: (549.000 − 299.000) × 10/30 ≈ Rp 83.400, far below a full month.
    const amount = Number((await summary.locator("dd.mk-total").textContent())!.replace(/\D/g, ""));
    expect(amount).toBeGreaterThan(60_000);
    expect(amount).toBeLessThan(110_000);
    await expect(page.getByRole("list", { name: "Periode" })).toHaveCount(0);
    await expect(page.getByLabel("Punya kode voucher?")).toHaveCount(0);

    await page.getByRole("checkbox", { name: /Saya menyetujui/ }).check();
    await page.getByRole("button", { name: /^Upgrade · Rp/ }).click();
    await expect(page).toHaveURL(/\/pesan\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("complementary", { name: "Ringkasan pesanan" })).toContainText("Upgrade (selisih sisa periode)");

    await page.goto(`/${slug}/settings#billing`);
    await expect(page.getByRole("region", { name: "Plan & billing" })).toContainText("is awaiting payment");
  } finally {
    await sql`delete from peregrine.workspace_members where workspace_id in (select id from peregrine.workspaces where slug = ${slug})`;
    await sql`delete from peregrine.workspaces where slug = ${slug}`;
    await sql.end();
  }
});
