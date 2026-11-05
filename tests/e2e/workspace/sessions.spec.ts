import { expect, test, type Page } from "@playwright/test";
import { MAYA } from "../env";

async function login(page: Page) {
  await page.addInitScript(() => localStorage.setItem("kanbankita-analytics-consent", "denied"));
  await page.goto("/login");
  await page.getByLabel("Email").fill(MAYA.email);
  await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/team\/.+\/issues/);
}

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
    await expect(laptopPage.getByRole("heading", { level: 1, name: /Tasks/ })).toBeVisible();

    // Log out using the desktop layout so the sidebar control is visible.
    await phonePage.setViewportSize({ width: 1280, height: 900 });
    await phonePage.getByRole("button", { name: "Log out", exact: true }).click();
    await expect(phonePage).toHaveURL(/\/login$/);
    await phonePage.goto(workspaceUrl);
    await expect(phonePage).toHaveURL(/\/login$/);
    await laptopPage.reload();
    await expect(laptopPage).toHaveURL(workspaceUrl);
    await expect(laptopPage.getByRole("heading", { level: 1, name: /Tasks/ })).toBeVisible();
  } finally {
    await laptop.close();
    await phone.close();
  }
});
