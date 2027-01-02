import { expect, test, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { E2E_DATABASE_URL, MAYA } from "./env";
import { emailHash } from "../../packages/database/src/email-crypto";
import { pendingRegistration } from "./verification-fixtures";

const ROTATE_MS = 6000;

/** Installs a controllable clock and leaves the tour on Tasks, playing, with a full interval ahead. */
async function openTour(page: Page) {
  await page.clock.install({ time: new Date("2026-01-05T09:00:00Z") });
  await page.goto("/login");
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
    const form = page.locator("form", { has: page.getByLabel("Email") });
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
  test("account pages follow the saved workspace theme and public pages stay light", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    await page.evaluate(() => localStorage.setItem("kanbankita-theme", "dark"));
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.goto("/");
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    expect(await page.evaluate(() => localStorage.getItem("kanbankita-theme"))).toBe("dark");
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
    // Use-case template picker: Engineering & Product is preselected and the others are one choice away.
    const template = page.getByLabel("What will you use KanbanKita for?");
    await expect(template.locator("option")).toHaveCount(16);
    await expect(template).toHaveValue("software");
    await template.selectOption("content");
    await expect(page.getByText("Open → Concept → In Development → In Review → Published → Cancelled")).toBeVisible();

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
      for (const path of ["/login", "/register", "/verify-email"]) {
        await page.goto(path);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      }
    });
  }

  test("form comes before the showcase below 1024px", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto("/login");
    const form = await page.locator("form", { has: page.getByLabel("Email") }).boundingBox();
    const tour = await page.getByRole("tablist", { name: "Product features" }).boundingBox();
    expect(form!.y).toBeLessThan(tour!.y);
  });
});

test.describe("registration email verification", () => {
  test("validates email on the server and blocks unconfigured registration without creating an account", async ({ page }) => {
    const email = `unconfigured-${randomBytes(8).toString("hex")}@example.com`;
    await page.goto("/register");
    await page.getByLabel("Display name").fill("Verification Guest");
    await page.getByLabel("Email", { exact: true }).fill("invalid-email");
    await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
    await page.locator("form", { has: page.getByLabel("Email") }).evaluate((form: HTMLFormElement) => { form.noValidate = true; });
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await expect(page).toHaveURL(/\/register\?error=invalid$/);
    await page.getByLabel("Display name").fill("Verification Guest");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await expect(page.locator("#auth-error")).toContainText("Email verification is not configured");
    const sql = postgres(E2E_DATABASE_URL, { max: 1 });
    try { expect(await sql`select id from peregrine.users where email_hash=${emailHash(email)}`).toHaveLength(0); }
    finally { await sql.end(); }
  });

  test("requires confirmation before login and does not sign in from the link", async ({ page, context }) => {
    const user = await pendingRegistration();
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL(/\/verify-email$/);
    expect((await context.cookies()).some(cookie => cookie.name === "peregrine_session")).toBe(false);
    await page.goto(user.path);
    await expect(page.getByRole("button", { name: "Verify email", exact: true })).toBeVisible();
    await page.reload();
    const sql = postgres(E2E_DATABASE_URL, { max: 1 });
    try {
      const [before] = await sql`select email_verified_at from peregrine.users where id=${user.id}`;
      expect(before.email_verified_at).toBeNull();
      await page.getByRole("button", { name: "Verify email", exact: true }).click();
      await expect(page).toHaveURL(/\/login\?verified=1$/);
      await expect(page.getByRole("status").filter({ hasText: "Your email is verified" })).toBeVisible();
      expect((await context.cookies()).some(cookie => cookie.name === "peregrine_session")).toBe(false);
      await page.goto(user.path);
      await expect(page.getByRole("heading", { name: "Verification link unavailable" })).toBeVisible();
      await page.getByRole("link", { name: "Back to login" }).click();
      await expect(page).toHaveURL(/\/login$/);
      await page.getByLabel("Email", { exact: true }).fill(user.email);
      await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(page).toHaveURL(/\/acme\/today$/);
    } finally { await sql.end(); }
  });

  test("invalid, expired, and unsent links show recovery without a confirmation button", async ({ page }) => {
    for (const path of ["/verify-email?token=invalid", (await pendingRegistration("expired")).path, (await pendingRegistration("unsent")).path]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Verification link unavailable" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Verify email", exact: true })).toHaveCount(0);
      await expect(page.getByRole("form", { name: "Resend verification email" })).toBeVisible();
    }
  });

  test("resend requires credentials and reports email configuration failures without consuming the old link", async ({ page }) => {
    const wrong = await pendingRegistration();
    await page.goto("/verify-email");
    const form = page.getByRole("form", { name: "Resend verification email" });
    await form.getByLabel("Email", { exact: true }).fill(wrong.email);
    await form.getByLabel("Password", { exact: true }).fill("wrong-password");
    await form.getByRole("button", { name: "Resend verification email", exact: true }).click();
    await expect(form.getByRole("alert")).toContainText("don't match an account");
    const user = await pendingRegistration();
    await form.getByLabel("Email", { exact: true }).fill(user.email);
    await form.getByLabel("Password", { exact: true }).fill(MAYA.password);
    await form.getByRole("button", { name: "Resend verification email", exact: true }).click();
    await expect(form.getByRole("alert")).toContainText("Email verification is not configured");
    await form.getByLabel("Email", { exact: true }).fill(user.email);
    await form.getByLabel("Password", { exact: true }).fill(MAYA.password);
    await form.getByRole("button", { name: "Resend verification email", exact: true }).click();
    await expect(form.getByRole("alert")).toContainText("Wait one minute");
    await page.goto(user.path);
    await expect(page.getByRole("button", { name: "Verify email", exact: true })).toBeVisible();
  });
});
