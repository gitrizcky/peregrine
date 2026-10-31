import { expect, test } from "@playwright/test";
import { LONG_TITLE } from "../env";
import { createTask, expectNoHorizontalOverflow, openView, rowFor, taskRow, uniqueName } from "./helpers";

test.describe("task lists", () => {
  test("task labels can be added and removed on desktop and phone and survive reload", async ({ page }) => {
    await openView(page, "Tasks");
    const title = uniqueName("Editable labels");
    await createTask(page, title);
    await taskRow(page, title).click();
    const details = page.getByRole("dialog", { name: title });
    const properties = details.getByRole("region", { name: "Properties" });
    await expect(properties.getByText("No labels", { exact: true })).toBeVisible();
    await details.getByRole("button", { name: "Edit labels" }).click();
    for (const name of ["Bug", "Platform"]) {
      const item = page.getByRole("menuitemcheckbox", { name, exact: true });
      await item.click();
      await expect(item).toBeChecked();
    }
    await page.keyboard.press("Escape");
    await page.waitForLoadState("networkidle");
    await page.reload();
    await taskRow(page, title).click();
    await expect(properties.getByText("Bug", { exact: true })).toBeVisible();
    await expect(properties.getByText("Platform", { exact: true })).toBeVisible();

    await page.setViewportSize({ width: 375, height: 812 });
    await details.getByRole("button", { name: "Edit labels" }).click();
    const removedBug = page.waitForResponse(response => response.request().method() === "POST" && response.url() === page.url());
    await page.getByRole("menuitemcheckbox", { name: "Bug", exact: true }).click();
    await removedBug;
    await page.keyboard.press("Escape");
    await expectNoHorizontalOverflow(page);
    await page.waitForLoadState("networkidle");
    await page.reload();
    await taskRow(page, title).click();
    await expect(properties.getByText("Bug", { exact: true })).toHaveCount(0);
    await expect(properties.getByText("Platform", { exact: true })).toBeVisible();
    await details.getByRole("button", { name: "Edit labels" }).click();
    const removedPlatform = page.waitForResponse(response => response.request().method() === "POST" && response.url() === page.url());
    await page.getByRole("menuitemcheckbox", { name: "Platform", exact: true }).click();
    await removedPlatform;
    await page.keyboard.press("Escape");
    await expect(properties.getByText("No labels", { exact: true })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.reload();
    await taskRow(page, title).click();
    await expect(properties.getByText("No labels", { exact: true })).toBeVisible();
  });

  test("creating a task adds it to the list and the heading count", async ({ page }) => {
    await openView(page, "Tasks");
    const heading = page.getByRole("heading", { level: 1 });
    const countBefore = Number(await heading.locator("span").nth(1).innerText());
    const title = uniqueName("Write release notes");

    await createTask(page, title, { priority: "High" });

    await expect(taskRow(page, title)).toBeVisible();
    await expect(heading.locator("span").nth(1)).toHaveText(String(countBefore + 1));
  });

  test("search filters through the URL and the chip clears it", async ({ page }) => {
    await openView(page, "Tasks");
    await page.getByLabel("Filter tasks").fill("invoice");
    await page.getByRole("button", { name: "Search", exact: true }).click();

    await expect(page).toHaveURL(/q=invoice/);
    await expect(taskRow(page, "Map legacy invoice states to the new provider")).toBeVisible();
    await expect(taskRow(page, "Tidy empty states across settings")).toBeHidden();

    await page.getByRole("button", { name: "Remove filter “invoice”" }).click();
    await expect(page).not.toHaveURL(/q=/);
    await expect(taskRow(page, "Tidy empty states across settings")).toBeVisible();
  });

  test("status filters show an active count and an empty state with a reset", async ({ page }) => {
    await openView(page, "Tasks");
    await page.getByRole("button", { name: "Filters" }).click();
    await page.getByRole("menuitemcheckbox", { name: "Cancelled" }).click();
    await page.keyboard.press("Escape");

    await expect(page.getByRole("button", { name: /Filters\s*1/ })).toBeVisible();
    await expect(page.getByText("No tasks match these filters")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page.getByText("No tasks match these filters")).toBeHidden();
  });

  test("selection is separate from opening, and bulk actions apply to the selection", async ({ page }) => {
    await openView(page, "Tasks");
    const first = uniqueName("Bulk first");
    const second = uniqueName("Bulk second");
    await createTask(page, first);
    await createTask(page, second);

    await rowFor(page, first).getByRole("checkbox").check();
    await expect(page.getByRole("dialog")).toBeHidden();

    const toolbar = page.getByRole("toolbar", { name: "Bulk actions" });
    await expect(toolbar).toContainText("1 selected");
    await rowFor(page, second).getByRole("checkbox").check();
    await expect(toolbar).toContainText("2 selected");

    await toolbar.getByRole("button", { name: "Status" }).click();
    await page.getByRole("menuitem", { name: "In Review" }).click();
    await expect(toolbar).toBeHidden();

    const inReview = page.getByRole("region", { name: "In Review" });
    await expect(inReview.getByRole("button", { name: first, exact: true })).toBeVisible();
    await expect(inReview.getByRole("button", { name: second, exact: true })).toBeVisible();
  });

  test("the row action menu changes status without opening details", async ({ page }) => {
    await openView(page, "Tasks");
    const title = uniqueName("Menu move");
    await createTask(page, title);
    const row = rowFor(page, title);

    await row.getByRole("button", { name: /^Actions for/ }).click();
    await page.getByRole("menuitem", { name: "Ready" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByRole("region", { name: "Ready" }).getByRole("button", { name: title, exact: true })).toBeVisible();
  });

  test("task details edit properties, comments, checklist, and sub-tasks", async ({ page }) => {
    await openView(page, "Tasks");
    const title = uniqueName("Detail editing");
    await createTask(page, title);
    await taskRow(page, title).click();

    const details = page.getByRole("dialog", { name: title });
    await expect(details).toBeVisible();
    await details.getByRole("combobox", { name: "Priority" }).selectOption("Urgent");
    await expect(details.getByRole("combobox", { name: "Priority" })).toHaveValue("Urgent");

    await details.getByLabel("Comment", { exact: true }).fill("Looks good to ship");
    await details.getByRole("button", { name: "Comment", exact: true }).click();
    await expect(details.getByRole("complementary", { name: "Activity" })).toContainText("Looks good to ship");

    await details.getByLabel("New checklist item").fill("Update screenshots");
    await details.getByLabel("New checklist item").press("Enter");
    await details.getByRole("checkbox", { name: "Update screenshots" }).click();
    await expect(details.getByRole("checkbox", { name: "Update screenshots" })).toHaveAttribute("aria-checked", "true");
    await expect(details.getByRole("heading", { name: /Checklist/ })).toContainText("1/1");

    const subtask = uniqueName("Sub step");
    await details.getByLabel("New sub-task title").fill(subtask);
    await details.getByRole("button", { name: "Add", exact: true }).first().click();

    // A new sub-task opens in place (existing behavior); its breadcrumb leads back to the parent.
    const subtaskDetails = page.getByRole("dialog", { name: subtask });
    await subtaskDetails.getByRole("button", { name: new RegExp(`Sub-task of .*${title}`) }).click();
    await expect(details.getByRole("region", { name: /Sub-tasks/ }).getByRole("button", { name: subtask })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(details).toBeHidden();
    await expect(taskRow(page, title)).toBeFocused();
  });

  test("the description box resizes by dragging or keyboard and remembers its height", async ({ page }) => {
    await openView(page, "Tasks");
    const title = uniqueName("Resizable description");
    await createTask(page, title);
    await taskRow(page, title).click();

    const details = page.getByRole("dialog", { name: title });
    const editor = details.getByLabel("Task description", { exact: true });
    const handle = details.getByRole("separator", { name: "Resize description" });
    const box = editor.locator("xpath=../..");
    const before = (await box.boundingBox())!.height;

    const grip = (await handle.boundingBox())!;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 + 150, { steps: 5 });
    await page.mouse.up();
    const dragged = (await box.boundingBox())!.height;
    expect(dragged).toBeGreaterThan(before + 120);

    await handle.focus();
    await page.keyboard.press("ArrowUp");
    await expect.poll(async () => (await box.boundingBox())!.height).toBeLessThan(dragged - 20);
    const chosen = (await box.boundingBox())!.height;

    // The chosen height carries over to other tasks; double-clicking fits the content again.
    await page.keyboard.press("Escape");
    await expect(details).toBeHidden();
    await taskRow(page, title).click();
    await expect.poll(async () => Math.round((await box.boundingBox())!.height)).toBe(Math.round(chosen));
    await handle.dblclick();
    await expect.poll(async () => (await box.boundingBox())!.height).toBeLessThan(chosen);
  });

  test("long titles truncate inside the row without widening the page", async ({ page }) => {
    await openView(page, "Tasks");
    const row = taskRow(page, LONG_TITLE);
    await expect(row).toBeVisible();
    const truncated = await row.evaluate((node) => node.scrollWidth > node.clientWidth);
    expect(truncated).toBe(true);
    await expectNoHorizontalOverflow(page);
  });

  test("No date metadata meets text contrast in the light theme", async ({ page }) => {
    await openView(page, "Tasks");
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    const label = page.getByText("No date", { exact: true }).first();
    await expect(label).toBeVisible();
    const ratio = await label.evaluate((node) => {
      const rgb = (value: string) => value.match(/[\d.]+/g)!.map(Number);
      const luminance = (channels: number[]) => channels.slice(0, 3).map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
      const style = getComputedStyle(node);
      let parent: Element | null = node;
      let background = [255, 255, 255];
      while (parent) {
        const color = rgb(getComputedStyle(parent).backgroundColor);
        if (color.length === 3 || color[3] === 1) { background = color; break; }
        parent = parent.parentElement;
      }
      const opacity = Number(style.opacity);
      const foreground = rgb(style.color).map((channel, index) => channel * opacity + background[index] * (1 - opacity));
      const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      return (values[0] + 0.05) / (values[1] + 0.05);
    });
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  test("My Tasks lists only the signed-in user's tasks", async ({ page }) => {
    await openView(page, "My Tasks");
    await expect(taskRow(page, "Add retry queue for failed renewal webhooks")).toBeVisible();
    await expect(taskRow(page, "Support invite links from the iOS share sheet")).toBeHidden();
  });
});
