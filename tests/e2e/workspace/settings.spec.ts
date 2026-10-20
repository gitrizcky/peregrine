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
