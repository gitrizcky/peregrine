import { expect, test } from "@playwright/test";
import { openView, uniqueName } from "./helpers";

test.describe("settings", () => {
  test("section navigation jumps to labeled sections", async ({ page }) => {
    await openView(page, "Settings");
    const nav = page.getByRole("navigation", { name: "Settings sections" });
    for (const section of ["Workspace", "Members", "Teams"]) {
      await expect(nav.getByRole("link", { name: section })).toBeVisible();
    }

    await nav.getByRole("link", { name: "Teams" }).click();
    await expect(page).toHaveURL(/#teams$/);
    await expect(page.getByRole("heading", { level: 2, name: "Teams" })).toBeInViewport();
    await expect(nav.getByRole("link", { name: "Teams" })).toHaveAttribute("aria-current", "true");
  });

  test("team editor groups members, statuses, and labels, and adds a label", async ({ page }) => {
    await openView(page, "Settings");
    const team = page.getByRole("region", { name: "Engineering team" });
    for (const heading of ["Members", "Workflow statuses", "Labels"]) {
      await expect(team.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }

    const label = uniqueName("Docs");
    await team.getByLabel("New label name").fill(label);
    await team.getByRole("radiogroup", { name: "New label color" }).getByRole("radio", { name: "Purple" }).click();
    await team.getByRole("button", { name: "Add label" }).click();
    await expect(team.getByRole("textbox", { name: "Label name", exact: true }).last()).toHaveValue(label);
  });

  test("settings navigation is horizontal on small screens", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto("/acme/settings");
    const links = page.getByRole("navigation", { name: "Settings sections" }).getByRole("link");
    const first = (await links.nth(0).boundingBox())!;
    const second = (await links.nth(1).boundingBox())!;
    expect(Math.abs(first.y - second.y)).toBeLessThan(2);
    expect(second.x).toBeGreaterThan(first.x);
  });
});

test("workflow status order saves after mouse and keyboard reordering", async ({ page }) => {
  await openView(page, "Settings");
  const team = page.getByRole("region", { name: "Engineering team" });
  const names = team.getByRole("textbox", { name: "Status name", exact: true });
  const original = await names.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
  const source = team.getByRole("button", { name: `Reorder ${original[0]}`, exact: true });
  const target = team.getByRole("button", { name: `Reorder ${original[1]}`, exact: true });
  await source.scrollIntoViewIfNeeded();
  const a = (await source.boundingBox())!;
  const b = (await target.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(team.getByRole("status", { name: "Status order saving" })).toHaveText("Status order saved.");
  await expect(names.nth(0)).toHaveValue(original[1]);
  await page.reload();
  await expect(names.nth(0)).toHaveValue(original[1]);
  const handle = team.getByRole("button", { name: `Reorder ${original[0]}`, exact: true });
  await handle.scrollIntoViewIfNeeded();
  const destinationId = await team.getByRole("button", { name: `Reorder ${original[1]}`, exact: true }).locator("..").getAttribute("data-status-id");
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(handle).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowUp");
  await expect(team.getByRole("status").filter({ hasText: `was moved over droppable area ${destinationId}` })).toBeAttached();
  await page.keyboard.press("Space");
  await expect(team.getByRole("status", { name: "Status order saving" })).toHaveText("Status order saved.");
  await expect(names.nth(0)).toHaveValue(original[0]);
  await page.reload();
  await expect(names.nth(0)).toHaveValue(original[0]);
});
