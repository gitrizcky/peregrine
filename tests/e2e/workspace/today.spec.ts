import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow } from "./helpers";

test.describe("today", () => {
  test("greets the viewer, lists overdue work, and opens a task", async ({ page }) => {
    await page.goto("/acme/my-issues");
    const link = page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Today", exact: true });
    await link.click();
    await expect(page.getByRole("heading", { level: 1, name: /^Good (morning|afternoon|evening), Maya$/ })).toBeVisible();
    await expect(link).toHaveAttribute("aria-current", "page");

    const needs = page.getByRole("region", { name: "Needs you" });
    const title = "Add retry queue for failed renewal webhooks";
    await expect(needs.getByRole("listitem").filter({ hasText: title })).toContainText(/\d+ days? overdue/);
    await needs.getByRole("button", { name: `Open ${title}` }).click();
    await expect(page.getByRole("dialog", { name: title })).toBeVisible();
  });

  test("fits phones and desktops without sideways scrolling", async ({ page }) => {
    for (const width of [320, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/acme/today");
      await expect(page.getByRole("heading", { name: "Needs you" })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  });
});

test("the view switch moves between a team's list, board and sprints", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/acme/my-issues");
  await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Board", exact: true }).click();
  const views = page.getByRole("navigation", { name: "Task layout" });
  await expect(views.getByRole("link", { name: "Board" })).toHaveAttribute("aria-current", "page");
  await views.getByRole("link", { name: "List" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Tasks/ })).toBeVisible();
  await expect(views.getByRole("link", { name: "List" })).toHaveAttribute("aria-current", "page");
});
