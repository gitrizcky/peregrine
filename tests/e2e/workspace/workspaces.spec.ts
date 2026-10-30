import { expect, test } from "@playwright/test";
import { uniqueName } from "./helpers";

test.describe("workspaces", () => {
  test("creates a second workspace and switches between workspaces from the sidebar", async ({ page }) => {
    await page.goto("/acme");
    await expect(page).toHaveURL(/\/acme\/team\/.+\/issues/);

    const sidebar = page.getByRole("complementary", { name: "Workspace navigation" });
    await sidebar.getByRole("button", { name: /Switch workspace/ }).click();
    await page.getByRole("menuitem", { name: "Create workspace" }).click();
    await expect(page.getByRole("heading", { name: "Create a workspace" })).toBeVisible();

    const name = uniqueName("Side project");
    await page.getByLabel("Workspace name").fill(name);
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page).toHaveURL(/\/side-project-.+\/team\/.+\/issues/);
    await expect(sidebar.getByRole("button", { name: `Switch workspace, current: ${name}` })).toBeVisible();

    await sidebar.getByRole("button", { name: /Switch workspace/ }).click();
    await page.getByRole("menuitem", { name: /Acme/ }).click();
    await expect(page).toHaveURL(/\/acme\/team\/.+\/issues/);
  });
});
