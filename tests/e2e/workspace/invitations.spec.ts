import { createHash, randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL, MAYA } from "../env";
import { emailHash, encryptEmail } from "../../../packages/database/src/email-crypto";
import { markTourCompleted } from "../verification-fixtures";
import { openView } from "./helpers";

async function invitation(email: string, expired = false, sent = true) {
  const sql = postgres(E2E_DATABASE_URL, { max: 1 });
  const token = randomBytes(32).toString("base64url");
  try {
    const [team] = await sql`select t.id, u.id as actor from peregrine.teams t
      join peregrine.workspaces w on w.id = t.workspace_id
      join peregrine.users u on u.email_hash = ${emailHash(MAYA.email)}
      where w.slug = 'acme' and t.name = 'Engineering' limit 1`;
    await sql`insert into peregrine.team_invitations (team_id, invited_by, email, email_hash, name, token_hash, expires_at, sent_at)
      values (${team.id}, ${team.actor}, ${encryptEmail(email)}, ${emailHash(email)}, 'Invited Guest',
      ${createHash("sha256").update(token).digest("base64url")},
      ${new Date(Date.now() + (expired ? -1000 : 86400000))}, ${sent ? new Date() : null})`;
    return `/invite?token=${token}`;
  } finally { await sql.end(); }
}

test("new invitees create a password and join; the link cannot be reused", async ({ browser, baseURL }) => {
  const email = `invite-${randomBytes(6).toString("hex")}@example.com`;
  const path = await invitation(email);
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  // These invitation tests use fresh accounts; analytics consent must not cover sidebar logout.
  await context.addInitScript(() => localStorage.setItem("kanbankita-analytics-consent", "denied"));
  try {
    const page = await context.newPage();
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Join Engineering" })).toBeVisible();
    await page.getByLabel("Password", { exact: true }).fill("guest-password-123");
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page).toHaveURL(/\/acme\/team\/.+\/issues/);
    // The new member would otherwise see the first-login product tour over the settings page below.
    await markTourCompleted(email);
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Invitation unavailable" })).toBeVisible();
    // Members cannot invite others or grant administrator access.
    await page.goto("/acme/settings");
    const form = page.getByRole("form", { name: "Invite to Engineering" });
    await form.getByLabel("Invitee name").fill("Unauthorized Guest");
    await form.getByLabel("Invitee email").fill("unauthorized@example.com");
    await form.getByRole("button", { name: "Invite", exact: true }).click();
    await expect(page.locator("p[role=alert]")).toContainText("Only team or workspace administrators");
    await page.getByRole("button", { name: "Log out", exact: true }).click();
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill("guest-password-123");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(/\/acme\/team\/.+\/issues/);
  } finally { await context.close(); }
});

test("existing accounts require their current password and keep it after accepting", async ({ browser, baseURL }) => {
  const path = await invitation(MAYA.email);
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  // These invitation tests use fresh accounts; analytics consent must not cover sidebar logout.
  await context.addInitScript(() => localStorage.setItem("kanbankita-analytics-consent", "denied"));
  try {
    const page = await context.newPage();
    await page.goto(path);
    await page.getByLabel("Password", { exact: true }).fill("different-password");
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("existing password");
    await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(page).toHaveURL(/\/acme\/team\/.+\/issues/);
    await page.getByRole("button", { name: "Log out", exact: true }).click();
    await page.getByLabel("Email", { exact: true }).fill(MAYA.email);
    await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(/\/acme\/team\/.+\/issues/);
  } finally { await context.close(); }
});

test("accounts created by the old invite flow can set a password without losing their role", async ({ browser, baseURL }) => {
  const email = `legacy-${randomBytes(6).toString("hex")}@example.com`;
  const path = await invitation(email);
  const sql = postgres(E2E_DATABASE_URL, { max: 1 });
  try {
    const [user] = await sql`insert into peregrine.users (email, email_hash, name) values (${encryptEmail(email)}, ${emailHash(email)}, 'Legacy Guest') returning id`;
    const [invite] = await sql`select i.team_id, t.workspace_id from peregrine.team_invitations i
      join peregrine.teams t on t.id = i.team_id where i.email_hash = ${emailHash(email)}`;
    await sql`insert into peregrine.workspace_members (workspace_id, user_id, role) values (${invite.workspace_id}, ${user.id}, 'Admin')`;
    await sql`insert into peregrine.team_members (team_id, user_id, role) values (${invite.team_id}, ${user.id}, 'Admin')`;
    const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  // These invitation tests use fresh accounts; analytics consent must not cover sidebar logout.
  await context.addInitScript(() => localStorage.setItem("kanbankita-analytics-consent", "denied"));
    try {
      const page = await context.newPage();
      await page.goto(path);
      await page.getByLabel("Password", { exact: true }).fill("legacy-password-123");
      await page.getByRole("button", { name: "Accept invitation" }).click();
      await expect(page).toHaveURL(/\/acme\/team\/.+\/issues/);
      const [saved] = await sql`select role from peregrine.team_members where team_id = ${invite.team_id} and user_id = ${user.id}`;
      expect(saved.role).toBe("Admin");
    } finally { await context.close(); }
  } finally { await sql.end(); }
});

test("expired and unsent invitations cannot be accepted", async ({ page }) => {
  for (const path of [await invitation("expired@example.com", true), await invitation("unsent@example.com", false, false), "/invite?token=invalid"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Invitation unavailable" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Accept invitation" })).toHaveCount(0);
  }
});

test("email configuration failures are visible and retain the invitation form", async ({ page }) => {
  await openView(page, "Settings");
  const form = page.getByRole("form", { name: "Invite to Engineering" });
  await form.getByLabel("Invitee name").fill("Email Guest");
  await form.getByLabel("Invitee email").fill("email-guest@example.com");
  await form.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.locator("p[role=alert]")).toContainText("Email invitations are not configured");
  await expect(form.getByLabel("Invitee email")).toHaveValue("email-guest@example.com");
});
