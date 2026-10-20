import { expect, test } from "@playwright/test";
import { openView } from "./helpers";

test("core workspace routes render", async ({ page }) => {
  await openView(page, "Board");
  await expect(page.getByRole("heading", { name: "In Progress", exact: true })).toBeVisible();

  await openView(page, "Projects");
  await expect(page.getByRole("heading", { name: "Command Center" })).toBeVisible();

  await page.keyboard.press(process.platform === "darwin" ? "Meta+K" : "Control+K");
  await expect(page.getByPlaceholder("Search tasks, projects, teams, or actions")).toBeVisible();
});
