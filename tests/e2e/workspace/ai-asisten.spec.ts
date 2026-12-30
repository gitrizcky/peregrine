import { createHash, randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL } from "../env";

test.describe.configure({ mode: "serial" });
const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
test.afterAll(() => sql.end());

async function askFor(page: Page) {
  await page.getByRole("button", { name: "AI Asisten, coming soon" }).click();
  const dialog = page.getByRole("dialog", { name: "AI Asisten: turn notes into tasks" });
  await expect(dialog).toContainText("Planned price: Rp 49.000 per workspace per month");
  await dialog.getByRole("button", { name: "Notify me" }).click();
  await expect(dialog.getByRole("status")).toContainText("You’re on the list");
}

test("the founder's own request is saved but does not count as demand", async ({ page }) => {
  await page.goto("/acme/my-issues");
  await askFor(page);
  await page.reload();
  await page.getByRole("button", { name: "AI Asisten, coming soon" }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("You’re on the list");
  await expect(page.getByRole("button", { name: "Notify me" })).toHaveCount(0);
  await page.goto("/founder");
  await expect(page.getByRole("region", { name: /AI Asisten/ })).toContainText("0 of 5 teams interested");
});

test("a member asks from a phone and the founder sees who asked", async ({ browser, baseURL, page }) => {
  const token = randomBytes(32).toString("base64url");
  await sql`insert into peregrine.sessions (user_id, token_hash, expires_at)
    select id, ${createHash("sha256").update(token).digest("base64url")}, now() + interval '1 day' from peregrine.users where name = 'Nolan Price'`;
  // A finished tour, so its card does not cover the navigation.
  await sql`update peregrine.users set tour_completed_at = now() where name = 'Nolan Price'`;
  const context = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 }, storageState: { cookies: [{ name: "peregrine_session", value: token, domain: "localhost", path: "/", expires: -1, httpOnly: true, secure: false, sameSite: "Lax" }], origins: [] } });
  const phone = await context.newPage();
  await phone.goto("/acme/my-issues");
  await phone.getByRole("button", { name: "Open navigation" }).click();
  await askFor(phone);
  await context.close();

  await page.goto("/founder");
  const demand = page.getByRole("region", { name: /AI Asisten/ });
  await expect(demand).toContainText("1 of 5 teams interested");
  await expect(demand.getByRole("row", { name: /Nolan Price/ })).toContainText("nolan@example.com");
  expect((await sql`select count(*)::int as n from peregrine.feature_interests`)[0].n).toBe(2);
});
