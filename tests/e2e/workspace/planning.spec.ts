import { expect, test } from "@playwright/test";
import { createTask, expectNoHorizontalOverflow, openView, taskRow, uniqueName } from "./helpers";

test.describe("projects", () => {
  test("create and edit a project", async ({ page }) => {
    await openView(page, "Projects");
    const name = uniqueName("Launch site");
    await page.getByRole("button", { name: "New project" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Create project" });
    await dialog.getByLabel("Name").fill(name);
    await dialog.getByLabel("Description").fill("Public marketing site refresh");
    await dialog.getByLabel("Status").selectOption("In Progress");
    await dialog.getByRole("button", { name: "Save project" }).click();
    await expect(dialog).toBeHidden();

    const card = page.getByRole("region", { name });
    await expect(card).toContainText("In Progress");
    await expect(card.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");

    const renamed = `${name} v2`;
    await card.getByRole("button", { name: `Edit ${name}` }).click();
    const edit = page.getByRole("dialog", { name: "Edit project" });
    await expect(edit.getByLabel("Name")).toHaveValue(name);
    await edit.getByLabel("Name").fill(renamed);
    await edit.getByRole("button", { name: "Save project" }).click();
    await expect(page.getByRole("heading", { name: renamed })).toBeVisible();
  });

  for (const height of [568, 375]) {
    test(`project dialogs stay reachable at 375x${height}`, async ({ page }) => {
      await openView(page, "Projects");
      await page.setViewportSize({ width: 375, height });
      for (const mode of ["Create", "Edit"]) {
        if (mode === "Create") {
          await page.getByRole("button", { name: "New project" }).first().click();
        } else {
          await page.getByRole("button", { name: "Edit Mobile onboarding" }).click();
        }
        const dialog = page.getByRole("dialog", { name: `${mode} project` });
        const bounds = (await dialog.boundingBox())!;
        expect(bounds.y).toBeGreaterThanOrEqual(0);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
        await dialog.getByLabel("Name", { exact: true }).fill("Short screen check");
        const save = dialog.getByRole("button", { name: "Save project" });
        await save.scrollIntoViewIfNeeded();
        await expect(save).toBeInViewport();
        const close = dialog.getByRole("button", { name: "Close", exact: true });
        await close.scrollIntoViewIfNeeded();
        await expect(close).toBeInViewport();
        await close.click();
        await expect(dialog).toBeHidden();
      }
    });
  }

  test("project cards show lead, target, linked tasks, and progress", async ({ page }) => {
    await openView(page, "Projects");
    const card = page.getByRole("region", { name: "Mobile onboarding" });
    await expect(card).toContainText("Sari Wibowo");
    await expect(card).toContainText("Nov 14");
    await expect(card).toContainText("1/3 done");
    await expect(card.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "33");
  });
});

test.describe("cycles", () => {
  test("task details link and unlink cycles with persisted membership", async ({ page }) => {
    await openView(page, "Cycles");
    const names = [uniqueName("Detail cycle"), uniqueName("Second cycle")];
    for (const name of names) {
      await page.getByRole("button", { name: "New cycle" }).first().click();
      const dialog = page.getByRole("dialog", { name: "Create cycle" });
      await dialog.getByLabel("Name").fill(name);
      await dialog.getByRole("button", { name: "Save cycle" }).click();
      await expect(dialog).toBeHidden();
      await page.waitForLoadState("networkidle");
    }
    await openView(page, "Tasks");
    const title = uniqueName("Cycle linkage");
    await createTask(page, title);
    await taskRow(page, title).click();
    const details = page.getByRole("dialog", { name: title });
    await expect(details.getByText("No cycle", { exact: true })).toBeVisible();
    for (const name of names) {
      await details.getByRole("combobox", { name: "Cycle", exact: true }).selectOption({ label: name });
      await expect(details.getByRole("button", { name: `Remove from ${name}`, exact: true })).toBeVisible();
    }
    await page.waitForLoadState("networkidle");
    await page.reload();
    await taskRow(page, title).click();
    for (const name of names) {
      await expect(details.getByRole("button", { name: `Remove from ${name}`, exact: true })).toBeVisible();
    }
    await page.setViewportSize({ width: 375, height: 812 });
    await expectNoHorizontalOverflow(page);
    await details.getByRole("button", { name: `Remove from ${names[0]}`, exact: true }).click();
    await expect(details.getByRole("button", { name: `Remove from ${names[0]}`, exact: true })).toHaveCount(0);
    await expect(details.getByRole("button", { name: `Remove from ${names[1]}`, exact: true })).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.reload();
    await taskRow(page, title).click();
    await expect(details.getByRole("button", { name: `Remove from ${names[0]}`, exact: true })).toHaveCount(0);
    await expect(details.getByRole("button", { name: `Remove from ${names[1]}`, exact: true })).toBeVisible();
    await details.getByRole("button", { name: "Close task details" }).click();
    await page.setViewportSize({ width: 1280, height: 800 });
    await openView(page, "Cycles");
    const selected = page.getByRole("combobox", { name: "Selected cycle" });
    await selected.selectOption({ label: names[1] });
    await expect(page.getByRole("region", { name: "In Cycle", exact: true }).getByRole("button", { name: title, exact: true })).toBeVisible();
    await selected.selectOption({ label: names[0] });
    await expect(page.getByRole("region", { name: "Outside Cycle", exact: true }).getByRole("button", { name: title, exact: true })).toBeVisible();
  });

  test("summary shows dates and counts, and tasks move in and out of a cycle", async ({ page }) => {
    await openView(page, "Cycles");
    const name = uniqueName("Cycle QA");
    await page.getByRole("button", { name: "New cycle" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Create cycle" });
    await dialog.getByLabel("Name").fill(name);
    await dialog.getByRole("button", { name: "Save cycle" }).click();
    await expect(dialog).toBeHidden();

    // A newly created cycle is selected automatically and stays selected once it is saved.
    await expect(page.getByRole("combobox", { name: "Selected cycle" })).toHaveValue(/.+/);
    await expect(page.getByRole("combobox", { name: "Selected cycle" }).locator("option:checked")).toHaveText(name);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("combobox", { name: "Selected cycle" }).locator("option:checked")).toHaveText(name);
    const inCycle = page.getByRole("region", { name: "In Cycle" });
    const outside = page.getByRole("region", { name: "Outside Cycle" });
    await expect(inCycle).toContainText("No tasks in this cycle");

    await outside.getByRole("button", { name: "Add ENG-36 to cycle" }).click();
    await expect(inCycle.getByRole("button", { name: "Tidy empty states across settings" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Selected cycle" })).toContainText("1 in cycle");

    await inCycle.getByRole("button", { name: "Remove ENG-36 from cycle" }).click();
    await expect(outside.getByRole("button", { name: "Tidy empty states across settings" })).toBeVisible();
  });
});
