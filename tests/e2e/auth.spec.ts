import { expect, test, type Page } from "@playwright/test";

const ROTATE_MS = 6000;

/** Installs a controllable clock and leaves the tour on Tasks, playing, with a full interval ahead. */
async function openTour(page: Page, path = "/login") {
  await page.clock.install({ time: new Date("2026-01-05T09:00:00Z") });
  await page.goto(path);
  if (path === "/") await page.locator(".homepage-tour").scrollIntoViewIfNeeded();
  await page.clock.pauseAt(new Date("2026-01-05T10:00:00Z"));

  const play = page.getByRole("button", { name: "Play feature tour" });
  // Retry until hydration has attached the click handlers.
  await expect(async () => {
    await page.getByRole("tab", { name: "Tasks" }).click();
    await expect(play).toBeVisible({ timeout: 500 });
  }).toPass();
  await play.click();
  await page.mouse.move(2, 2);
  await page.getByRole("button", { name: "Pause feature tour" }).blur();
  await expect(page.getByRole("button", { name: "Pause feature tour" })).toBeVisible();
  await expect(page.locator(".auth-showcase")).toHaveAttribute("data-tour-running", "true");
}

function tab(page: Page, name: string) {
  return page.getByRole("tab", { name });
}

test.describe("feature tour", () => {
  test("homepage preview fills the screenshot area, plays once, and fits phones", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await openTour(page, "/");
    const tour = page.locator(".homepage-tour");
    const canvas = tour.locator(".tour-canvas");
    const desktop = (await canvas.boundingBox())!;
    expect(desktop.width).toBeGreaterThan(900);
    expect(desktop.height).toBeGreaterThan(500);
    for (const name of ["Board", "Projects", "Sprints"]) {
      await page.clock.runFor(ROTATE_MS + 100);
      await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
    }
    await page.clock.runFor(ROTATE_MS * 3);
    await expect(tour.getByRole("button", { name: "Replay feature tour" })).toBeVisible();
    await expect(tab(page, "Sprints")).toHaveAttribute("aria-selected", "true");
    await page.setViewportSize({ width: 375, height: 812 });
    await tour.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await canvas.boundingBox())!.width).toBeLessThan(375);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(tour.getByRole("button", { name: "Replay feature tour" })).toBeDisabled();
    expect(await tour.locator(".tour-scene").evaluate(node => [...node.querySelectorAll("*")].filter(el => getComputedStyle(el).animationName !== "none").length)).toBe(0);
  });

  test("plays each feature once, stops on Sprints, and replays only when requested", async ({ page }) => {
    await openTour(page);
    await expect(tab(page, "Tasks")).toHaveAttribute("aria-selected", "true");

    await page.clock.runFor(ROTATE_MS - 100);
    await expect(tab(page, "Tasks")).toHaveAttribute("aria-selected", "true");

    for (const name of ["Board", "Projects", "Sprints"]) {
      await page.clock.runFor(name === "Board" ? 200 : ROTATE_MS);
      await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("tabpanel", { name })).toBeVisible();
    }

    await page.clock.runFor(ROTATE_MS);
    const replay = page.getByRole("button", { name: "Replay feature tour" });
    await expect(replay).toBeVisible();
    await expect(page.locator(".auth-showcase")).toHaveAttribute("data-tour-running", "false");
    await page.clock.runFor(ROTATE_MS * 5);
    await expect(tab(page, "Sprints")).toHaveAttribute("aria-selected", "true");

    await replay.click();
    await page.mouse.move(2, 2);
    await page.getByRole("button", { name: "Pause feature tour" }).blur();
    await expect(tab(page, "Tasks")).toHaveAttribute("aria-selected", "true");
    await page.clock.runFor(ROTATE_MS + 100);
    await expect(tab(page, "Board")).toHaveAttribute("aria-selected", "true");
  });

  test("manual selection pauses playback until Play is selected", async ({ page }) => {
    await openTour(page);

    for (const name of ["Board", "Projects", "Sprints", "Tasks"]) {
      await tab(page, name).click();
      await expect(tab(page, name)).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("tabpanel", { name })).toBeVisible();
    }

    await tab(page, "Projects").click();
    await expect(page.getByRole("button", { name: "Play feature tour" })).toBeVisible();
    await page.clock.runFor(ROTATE_MS * 2);
    await expect(tab(page, "Projects")).toHaveAttribute("aria-selected", "true");

    await page.getByRole("button", { name: "Play feature tour" }).click();
    await page.mouse.move(2, 2);
    await page.clock.runFor(ROTATE_MS + 100);
    await expect(tab(page, "Sprints")).toHaveAttribute("aria-selected", "true");

    await page.getByRole("button", { name: "Pause feature tour" }).click();
    await page.clock.runFor(ROTATE_MS * 2);
    await expect(tab(page, "Sprints")).toHaveAttribute("aria-selected", "true");
  });

  test("hovering the showcase pauses playback", async ({ page }) => {
    await openTour(page);
    await page.mouse.move(2, 2);
    await page.locator(".tour-frame").hover();
    await expect(page.locator(".tour-rise").first()).toHaveCSS("animation-play-state", "paused");

    await page.clock.runFor(ROTATE_MS * 2);
    await expect(tab(page, "Tasks")).toHaveAttribute("aria-selected", "true");

    await page.mouse.move(2, 2);
    await page.clock.runFor(ROTATE_MS + 100);
    await expect(tab(page, "Board")).toHaveAttribute("aria-selected", "true");
  });

  test("playback stays paused while the tab is hidden", async ({ page }) => {
    await openTour(page);
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(page.locator(".auth-showcase")).toHaveAttribute("data-tour-running", "false");
    await page.clock.runFor(ROTATE_MS * 2);
    await expect(tab(page, "Tasks")).toHaveAttribute("aria-selected", "true");

    await page.evaluate(() => {
      Reflect.deleteProperty(document, "visibilityState");
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(page.locator(".auth-showcase")).toHaveAttribute("data-tour-running", "true");
    await page.clock.runFor(ROTATE_MS + 100);
    await expect(tab(page, "Board")).toHaveAttribute("aria-selected", "true");
  });

  test("offscreen previews pause and resume when scrolled into view", async ({ page }) => {
    await openTour(page);
    await page.setViewportSize({ width: 375, height: 500 });
    await expect(page.locator(".auth-showcase")).toHaveAttribute("data-tour-running", "false");
    await page.clock.runFor(ROTATE_MS * 2);
    await expect(tab(page, "Tasks")).toHaveAttribute("aria-selected", "true");

    await page.locator(".tour-frame").scrollIntoViewIfNeeded();
    await expect(page.locator(".auth-showcase")).toHaveAttribute("data-tour-running", "true");
    await page.clock.runFor(ROTATE_MS + 100);
    await expect(tab(page, "Board")).toHaveAttribute("aria-selected", "true");
  });

  test("keyboard focus in the page pauses playback", async ({ page }) => {
    await openTour(page);
    await page.mouse.move(2, 2);
    await page.getByLabel("Email").focus();

    await page.clock.runFor(ROTATE_MS * 2);
    await expect(tab(page, "Tasks")).toHaveAttribute("aria-selected", "true");

    await page.getByLabel("Email").blur();
    await page.clock.runFor(ROTATE_MS + 100);
    await expect(tab(page, "Board")).toHaveAttribute("aria-selected", "true");
  });

  test("arrow keys move between selectors", async ({ page }) => {
    await openTour(page);
    await tab(page, "Tasks").focus();

    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "Board")).toBeFocused();
    await expect(tab(page, "Board")).toHaveAttribute("aria-selected", "true");

    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(tab(page, "Sprints")).toBeFocused();
    await expect(page.getByRole("button", { name: "Play feature tour" })).toBeVisible();
  });

  test("reduced motion shows static scenes without autoplay", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.install({ time: new Date("2026-01-05T09:00:00Z") });
    await page.goto("/login");
    await page.clock.pauseAt(new Date("2026-01-05T10:00:00Z"));

    await expect(page.getByRole("button", { name: "Play feature tour" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Play feature tour" })).toBeDisabled();
    await page.clock.runFor(ROTATE_MS * 3);
    await expect(tab(page, "Tasks")).toHaveAttribute("aria-selected", "true");

    const animatedElements = await page
      .locator(".tour-frame")
      .evaluate((frame) => [...frame.querySelectorAll("*")].filter((el) => getComputedStyle(el).animationName !== "none").length);
    expect(animatedElements).toBe(0);

    await tab(page, "Board").click();
    await expect(tab(page, "Board")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".tour-exit")).toHaveCount(0);
  });

  test("tour transitions never move the form", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openTour(page);
    const form = page.locator("form");
    const before = await form.boundingBox();

    for (let step = 0; step < 4; step += 1) {
      await page.clock.runFor(ROTATE_MS);
      expect(await form.boundingBox()).toEqual(before);
    }
  });

  test("changing motion preferences during a transition removes the outgoing scene", async ({ page }) => {
    await openTour(page);
    await tab(page, "Board").click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.runFor(350);
    await expect(page.locator(".tour-exit")).toHaveCount(0);
    await expect(page.locator(".tour-card-move")).toHaveCSS("animation-name", "none");
  });
});

test.describe("auth form", () => {
  test("the dark auth design preserves the saved light workspace theme", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("peregrine-theme", "light"));
    await page.goto("/login");
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await expect(page.locator("main")).toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem("peregrine-theme"))).toBe("light");
  });

  test("login has labeled fields, password visibility, and register navigation", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

    const password = page.getByLabel("Password", { exact: true });
    await expect(page.getByLabel("Email")).toHaveAttribute("type", "email");
    await expect(password).toHaveAttribute("type", "password");

    const toggle = page.getByRole("button", { name: "Show password" });
    await toggle.click();
    await expect(password).toHaveAttribute("type", "text");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await toggle.click();
    await expect(password).toHaveAttribute("type", "password");

    await page.getByRole("link", { name: "Create an account" }).click();
    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await expect(page.getByLabel("Display name")).toBeVisible();

    await page.getByRole("link", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("shows accessible error messages", async ({ page }) => {
    await page.goto("/login?error=invalid");
    await expect(page.locator("#auth-error[role=alert]")).toContainText("don't match an account");
    await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");

    await page.goto("/register?error=invalid");
    await expect(page.locator("#auth-error[role=alert]")).toContainText("at least 8 characters");

    await page.goto("/register?error=exists");
    await expect(page.locator("#auth-error[role=alert]")).toContainText("already exists");

    await page.goto("/login?error=exists");
    await expect(page.locator("#auth-error[role=alert]")).toHaveCount(0);
  });

  test("shows pending feedback and blocks repeat submission", async ({ page }) => {
    await page.goto("/login");
    await page.route("**/login", async (route) => {
      if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });

    await page.getByLabel("Email").fill("nobody@example.com");
    await page.getByLabel("Password", { exact: true }).fill("wrong-password");
    await page.getByRole("button", { name: "Log in" }).click();

    const pending = page.getByRole("button", { name: "Logging in…" });
    await expect(pending).toBeDisabled();
    await expect(page.locator("#auth-error[role=alert]")).toContainText("don't match an account");
  });
});

test.describe("responsive layout", () => {
  for (const width of [1440, 1024, 768, 375, 320]) {
    test(`no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["/login", "/register"]) {
        await page.goto(path);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      }
    });
  }

  test("form comes before the showcase below 1024px", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto("/login");
    const form = await page.locator("form").boundingBox();
    const tour = await page.getByRole("tablist", { name: "Product features" }).boundingBox();
    expect(form!.y).toBeLessThan(tour!.y);
  });
});
