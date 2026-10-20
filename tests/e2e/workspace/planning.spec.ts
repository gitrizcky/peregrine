import { expect, test } from "@playwright/test";
import { openView, uniqueName } from "./helpers";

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
