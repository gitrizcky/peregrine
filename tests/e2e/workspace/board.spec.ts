import { expect, test } from "@playwright/test";
import { openView, uniqueName } from "./helpers";

test.describe("board", () => {
  test("columns show headings, counts, and a visible quick-add control", async ({ page }) => {
    await openView(page, "Board");
    for (const status of ["Backlog", "Ready", "In Progress", "In Review", "Done"]) {
      await expect(page.getByRole("heading", { name: status, exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: `Add task to ${status}` })).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: "Cancelled", exact: true })).toHaveCount(0);
  });

  test("quick add creates a card in that column", async ({ page }) => {
    await openView(page, "Board");
    const title = uniqueName("Quick card");
    await page.getByRole("button", { name: "Add task to Ready" }).click();
    const input = page.getByLabel("New task in Ready");
    await expect(input).toBeFocused();
    await input.fill(title);
    await input.press("Enter");

    await expect(page.getByRole("region", { name: "Ready" }).getByRole("button", { name: new RegExp(title) })).toBeVisible();
  });

  test("dragging a card moves it to another column", async ({ page }) => {
    await openView(page, "Board");
    const title = uniqueName("Drag me");
    await page.getByRole("button", { name: "Add task to Backlog" }).click();
    await page.getByLabel("New task in Backlog").fill(title);
    await page.getByLabel("New task in Backlog").press("Enter");

    const card = page.getByRole("region", { name: "Backlog" }).getByRole("button", { name: new RegExp(title) });
    await expect(card).toBeVisible();
    // The optimistic card is replaced once the server confirms it; drag the persisted one.
    await page.waitForLoadState("networkidle");
    await card.scrollIntoViewIfNeeded();
    const target = page.getByRole("region", { name: "Ready" });
    const from = (await card.boundingBox())!;
    const to = (await target.boundingBox())!;

    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2, { steps: 4 });
    await page.mouse.move(to.x + to.width / 2, to.y + 120, { steps: 12 });
    await expect(target).toHaveClass(/border-primary/);
    const overlay = page.getByTestId("dragged-task");
    await expect(overlay).toContainText(title);
    // Visibility alone does not detect clipping by a column's scroll container.
    expect(await overlay.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return document.elementsFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        .some((element) => element === node || node.contains(element));
    })).toBe(true);
    await page.mouse.up();
    await expect(overlay).toHaveCount(0);

    await expect(target.getByRole("button", { name: new RegExp(title) })).toBeVisible();
    await expect(page.getByRole("region", { name: "Backlog" }).getByRole("button", { name: new RegExp(title) })).toHaveCount(0);
  });

  test("the board scrolls horizontally inside its own area", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await openView(page, "Board");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const width = await page.getByRole("region", { name: "Backlog" }).evaluate((node) => node.getBoundingClientRect().width);
    expect(width).toBe(300);
  });
});
