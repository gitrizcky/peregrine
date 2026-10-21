import { expect, test } from "@playwright/test";
import { VIEWS, openView } from "./helpers";

test.describe("workspace shell", () => {
  test("sidebar reaches every view with one page heading and an active link", async ({ page }) => {
    for (const view of VIEWS) {
      await openView(page, view);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(
        page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: view, exact: true }),
      ).toHaveAttribute("aria-current", "page");
    }
  });

  test("page content fades in on navigation but not on filter changes", async ({ page }) => {
    await page.addInitScript(() => {
      const original = Element.prototype.animate;
      (window as unknown as { __pageAnimations: number }).__pageAnimations = 0;
      Element.prototype.animate = function (...args) {
        (window as unknown as { __pageAnimations: number }).__pageAnimations += 1;
        return original.apply(this, args);
      };
    });
    await openView(page, "Tasks");
    const count = () => page.evaluate(() => (window as unknown as { __pageAnimations: number }).__pageAnimations);
    const before = await count();

    await page.getByLabel("Filter tasks").fill("invoice");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page).toHaveURL(/q=invoice/);
    expect(await count()).toBe(before);

    await openView(page, "Board");
    expect(await count()).toBe(before + 1);
  });

  test("theme choice persists and auth pages stay dark", async ({ page }) => {
    await openView(page, "Tasks");
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: /^Tasks/ })).toBeVisible();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await expect(page.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();

    // Portaled overlays inherit the document theme.
    await page.getByRole("button", { name: "Create task" }).click();
    const dialogBackground = await page.getByRole("dialog").evaluate((node) => getComputedStyle(node).backgroundColor);
    expect(dialogBackground).toBe("rgb(255, 255, 255)");
    await page.keyboard.press("Escape");

    await page.goto("/login");
    await expect(page.locator("main.auth-shell")).toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem("peregrine-theme"))).toBe("light");
  });

  test("command search finds and opens a task", async ({ page }) => {
    await openView(page, "My Tasks");
    const opener = page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Board", exact: true });
    await opener.focus();
    await page.keyboard.press("Control+K");
    const search = page.getByPlaceholder("Search tasks, projects, teams, or actions");
    await expect(search).toBeFocused();
    await search.fill("ENG-31");
    await page.getByRole("option", { name: /ENG-31/ }).click();

    const details = page.getByRole("dialog", { name: "Support invite links from the iOS share sheet" });
    await expect(details).toBeVisible();
    await expect.poll(() => details.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    await details.getByRole("button", { name: "Close task details" }).click();
    await expect(details).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("command search returns focus to where it was opened", async ({ page }) => {
    await openView(page, "Tasks");
    const link = page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Board", exact: true });
    await link.focus();
    await page.keyboard.press("Control+K");
    await expect(page.getByPlaceholder("Search tasks, projects, teams, or actions")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(link).toBeFocused();
  });

  test("create dialog traps focus and restores it to the trigger", async ({ page }) => {
    await openView(page, "Tasks");
    const trigger = page.getByRole("button", { name: "Create task" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Create task" });
    await expect(dialog.getByLabel("Title")).toBeFocused();

    for (let step = 0; step < 15; step += 1) {
      await page.keyboard.press("Tab");
      expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("the C shortcut opens task creation when not typing", async ({ page }) => {
    await openView(page, "Board");
    await page.locator("body").press("c");
    await expect(page.getByRole("dialog", { name: "Create task" })).toBeVisible();
  });

  test("keyboard focus is visible on navigation links", async ({ page }) => {
    await openView(page, "Tasks");
    const link = page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Board", exact: true });
    await link.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(link).toBeFocused();
    const ring = await link.evaluate((node) => getComputedStyle(node).boxShadow);
    expect(ring).not.toBe("none");
  });

  test("mobile navigation sheet opens, navigates, and closes", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/acme/my-issues");
    await page.getByRole("button", { name: "Open navigation" }).click();
    const sheet = page.getByRole("dialog", { name: "Workspace navigation" });
    await expect(sheet).toBeVisible();
    await sheet.getByRole("link", { name: "Board", exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: /^Board/ })).toBeVisible();
  });
});
