import { expect, test } from "@playwright/test";
import { E2E_BROKEN_URL } from "../env";
import { VIEWS, expectNoHorizontalOverflow, openView, uniqueName } from "./helpers";

test.describe("states and responsiveness", () => {
  test("a brand-new workspace shows contextual empty states", async ({ browser }) => {
    // A separate account so the shared demo session is untouched.
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    const email = `${uniqueName("empty").replace(/\s+/g, "-")}@example.com`;
    await page.goto("/register");
    await page.getByLabel("Display name").fill("Empty Tester");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill("password123");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Tasks/ })).toBeVisible();

    await expect(page.getByText("No tasks yet")).toBeVisible();
    await page.getByRole("button", { name: "New task" }).last().click();
    await expect(page.getByRole("dialog", { name: "Create task" })).toBeVisible();
    await page.keyboard.press("Escape");

    await page.getByRole("navigation", { name: "Views" }).getByRole("link", { name: "Projects", exact: true }).click();
    await expect(page.getByText("No projects yet")).toBeVisible();
    await page.getByRole("button", { name: "New project" }).last().click();
    await expect(page.getByRole("dialog", { name: "Create project" })).toBeVisible();
    await context.close();
  });

  test("workspace shows skeletons until client data is ready", async ({ page }) => {
    await page.route(/\/_next\/static\/chunks\/.*\.js$/, (route) => route.abort());
    await page.goto("/acme/my-issues");
    await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
    await expect(page.getByText("Nothing assigned to you")).toHaveCount(0);
  });

  test("an unreachable database shows the workspace error state with recovery actions", async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    await context.addCookies([{ name: "peregrine_session", value: "any-session", url: E2E_BROKEN_URL }]);
    const page = await context.newPage();
    await page.goto(`${E2E_BROKEN_URL}/acme/my-issues`);

    const alert = page.getByRole("alert").filter({ hasText: "We couldn’t load this workspace" });
    await expect(alert).toBeVisible();
    await expect(alert.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(alert.getByRole("link", { name: "Back to log in" })).toHaveAttribute("href", "/login");
    await context.close();
  });

  test("reduced motion disables page and overlay animation", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openView(page, "Tasks");
    await openView(page, "Board");
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);

    await page.getByRole("button", { name: "Create task" }).click();
    const duration = await page.getByRole("dialog").evaluate((node) => getComputedStyle(node).animationDuration);
    expect(parseFloat(duration)).toBeLessThan(0.01);
  });

  for (const width of [1024, 768, 320]) {
    test(`every view fits ${width}px without page overflow`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/acme/my-issues");
      const teamLink = await page.locator('a[href*="/team/"][href$="/issues"]').first().getAttribute("href");
      const team = teamLink!.replace(/\/issues$/, "");
      const paths = ["/acme/my-issues", `${team}/issues`, `${team}/board`, `${team}/cycles`, `${team}/projects`, "/acme/settings"];

      for (const path of paths) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expectNoHorizontalOverflow(page);
      }
      expect(paths).toHaveLength(VIEWS.length);
    });
  }

  test("task details become a full-screen dialog with a persistent close control on phones", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/acme/my-issues");
    await page.getByRole("button", { name: "Add retry queue for failed renewal webhooks" }).click();
    const details = page.getByRole("dialog", { name: "Add retry queue for failed renewal webhooks" });
    const box = (await details.boundingBox())!;
    expect(box.width).toBe(375);
    expect(box.height).toBe(812);

    await details.getByRole("heading", { name: "Attachments" }).scrollIntoViewIfNeeded();
    await expect(details.getByRole("button", { name: "Close task details" })).toBeInViewport();
    await details.getByRole("button", { name: "Close task details" }).click();
    await expect(details).toBeHidden();
  });
});
