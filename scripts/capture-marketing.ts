// Screenshots of the app with the E2E demo data, for the marketing site (apps/web/public/screenshots).
// Start the throwaway database first (npm run e2e:db), then: npx tsx scripts/capture-marketing.ts
// It reseeds that database and runs its own dev server on :3300, so your dev database is never touched.
import { chromium, type Browser, type BrowserContextOptions } from "@playwright/test";
import { spawn } from "node:child_process";
import { join } from "node:path";
import globalSetup from "../tests/e2e/global-setup";
import { E2E_DATABASE_URL, MAYA } from "../tests/e2e/env";

const port = 3300;
const base = `http://localhost:${port}`;
// Run from the repository root.
const out = join(process.cwd(), "apps/web/public/screenshots/");

const phone: BrowserContextOptions = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const desktop: BrowserContextOptions = { viewport: { width: 1440, height: 960 } };

async function waitForServer() {
  for (let attempt = 0; attempt < 240; attempt += 1) {
    try {
      if ((await fetch(`${base}/login`)).ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Dev server did not start on ${base}.`);
}

async function session(browser: Browser, options: BrowserContextOptions) {
  const context = await browser.newContext(options);
  await context.addInitScript(() => {
    localStorage.setItem("kanbankita-analytics-consent", "denied");
    // The marketing site is light, so the screenshots use the app's light theme.
    localStorage.setItem("peregrine-theme", "light");
  });
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(MAYA.email);
  await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(/\/team\/.+\/issues/);
  return { context, page };
}

async function shot(page: Awaited<ReturnType<typeof session>>["page"], name: string, path: string) {
  await page.goto(base + path);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  // Hide the Next.js dev indicator.
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log("captured", name);
}

async function main() {
  await globalSetup();
  const server = spawn("npx", ["next", "dev", "-p", String(port)], {
    cwd: "apps/web",
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL, NEXT_DIST_DIR: ".next-e2e", NEXT_TELEMETRY_DISABLED: "1", RESEND_API_KEY: "", NEXT_PUBLIC_GA_MEASUREMENT_ID: "" },
    stdio: "inherit",
  });

  try {
    await waitForServer();
    const browser = await chromium.launch();

    {
      const { context, page } = await session(browser, phone);
      await shot(page, "my-tasks-phone", "/acme/my-issues");
      await context.close();
    }

    {
      const { context, page } = await session(browser, desktop);
      await shot(page, "board-light", new URL(page.url()).pathname.replace(/\/issues$/, "/board"));
      await context.close();
    }

    await browser.close();
  } finally {
    server.kill("SIGTERM");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
