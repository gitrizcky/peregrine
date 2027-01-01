import { expect, test, type Page } from "@playwright/test";
import { MAYA } from "../env";

async function login(page: Page) {
  await page.addInitScript(() => localStorage.setItem("kanbankita-analytics-consent", "denied"));
  await page.goto("/login");
  await page.getByLabel("Email").fill(MAYA.email);
  await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/today$/);
}

test("signing in opens Today and keeps a saved dark theme", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem("kanbankita-theme", "dark"));
    await login(page);
    await expect(page.getByRole("heading", { level: 1, name: /^Good / })).toBeVisible();
    await expect(page.getByRole("button", { name: "Switch to light theme" })).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/dark/);
  } finally {
    await context.close();
  }
});

test("phone login and logout preserve the laptop session", async ({ browser, baseURL }) => {
  const laptop = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const phone = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const laptopPage = await laptop.newPage();
    const phonePage = await phone.newPage();
    await login(laptopPage);
    const workspaceUrl = laptopPage.url();
    await login(phonePage);
    await laptopPage.reload();
    await expect(laptopPage).toHaveURL(workspaceUrl);
    await expect(laptopPage.getByRole("heading", { level: 1, name: /^Good / })).toBeVisible();

    // Log out using the desktop layout so the sidebar control is visible.
    await phonePage.setViewportSize({ width: 1280, height: 900 });
    await phonePage.getByRole("button", { name: "Log out", exact: true }).click();
    await expect(phonePage).toHaveURL(/\/login$/);
    await phonePage.goto(workspaceUrl);
    await expect(phonePage).toHaveURL(/\/login$/);
    await laptopPage.reload();
    await expect(laptopPage).toHaveURL(workspaceUrl);
    await expect(laptopPage.getByRole("heading", { level: 1, name: /^Good / })).toBeVisible();
  } finally {
    await laptop.close();
    await phone.close();
  }
});
