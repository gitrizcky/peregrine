import { expect, test } from "@playwright/test";

test("manual login opens the persisted task workspace", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("maya@example.com");
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "Log in" }).click();

  await expect(page).toHaveURL(/\/team\/.+\/issues/);
  await expect(page.getByText("Build command palette navigation model").first()).toBeVisible();
});

test("core workspace routes render", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("maya@example.com");
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "Log in" }).click();

  await page.getByRole("link", { name: "Board" }).click();
  await expect(page.getByRole("heading", { name: "In Progress" })).toBeVisible();

  await page.getByRole("link", { name: "Projects" }).click();
  await expect(page.getByRole("heading", { name: "Command Center" })).toBeVisible();

  await page.keyboard.press(process.platform === "darwin" ? "Meta+K" : "Control+K");
  await expect(page.getByPlaceholder("Search tasks, projects, teams, or actions")).toBeVisible();
});
