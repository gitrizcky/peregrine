import { expect, test } from "@playwright/test";
import { LONG_TITLE } from "../env";
import { createTask, expectNoHorizontalOverflow, openView, rowFor, taskRow, uniqueName } from "./helpers";

test.describe("task lists", () => {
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

  test("long titles truncate inside the row without widening the page", async ({ page }) => {
    await openView(page, "Tasks");
    const row = taskRow(page, LONG_TITLE);
    await expect(row).toBeVisible();
    const truncated = await row.evaluate((node) => node.scrollWidth > node.clientWidth);
    expect(truncated).toBe(true);
    await expectNoHorizontalOverflow(page);
  });

  test("My Tasks lists only the signed-in user's tasks", async ({ page }) => {
    await openView(page, "My Tasks");
    await expect(taskRow(page, "Add retry queue for failed renewal webhooks")).toBeVisible();
    await expect(taskRow(page, "Support invite links from the iOS share sheet")).toBeHidden();
  });
});
