import { expect, test as setup } from "@playwright/test";
import { MAYA, MAYA_STORAGE_STATE } from "./env";

// Doubles as the manual-login smoke test and supplies a session for workspace tests.
setup("manual login opens the persisted task workspace", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("kanbankita-analytics-consent", "denied"));
  await page.goto("/login");
  await page.getByLabel("Email").fill(MAYA.email);
  await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
  await page.getByRole("button", { name: "Log in" }).click();

  await expect(page).toHaveURL(/\/team\/.+\/issues/);
  await expect(page.getByRole("heading", { level: 1, name: /Tasks/ })).toBeVisible();
  await expect(page.getByText("Build command palette navigation model").first()).toBeVisible();

  await page.context().storageState({ path: MAYA_STORAGE_STATE });
});
