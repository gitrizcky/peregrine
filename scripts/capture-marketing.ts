// Screenshots of the app with a fictional team (scripts/marketing-demo.ts), for the marketing site (apps/web/public/screenshots).
// Start the throwaway database first (npm run e2e:db), then: npx tsx scripts/capture-marketing.ts
// It reseeds that database and runs its own dev server on :3300, so your dev database is never touched.
// Set CHROMIUM_PATH to use an installed Chromium when Playwright has no build for your system.
import { chromium, type Browser, type BrowserContextOptions } from "@playwright/test";
import { spawn } from "node:child_process";
import { join } from "node:path";
import globalSetup from "../tests/e2e/global-setup";
import { E2E_DATABASE_URL, MAYA } from "../tests/e2e/env";
import { seedMarketingDemo } from "./marketing-demo";

const port = 3300;
const base = `http://localhost:${port}`;
// Run from the repository root.
const out = join(process.cwd(), "apps/web/public/screenshots/");

const phone: BrowserContextOptions = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
// Twice the pixels, so they stay sharp on high-density screens. The windows are small because the site shows these at
// 550 to 800px wide: a bigger window would shrink the text until it looks blurry. Keep the 3:2 and 16:9 shapes.
const desktop: BrowserContextOptions = { viewport: { width: 1290, height: 860 }, deviceScaleFactor: 2 };
const wide: BrowserContextOptions = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 };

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
  });
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(MAYA.email);
  await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(/\/today$/);
  const team = await page.locator('a[href$="/board"]').first().getAttribute("href");
  return { context, page, team: team!.replace(/\/board$/, "") };
}

async function shot(page: Awaited<ReturnType<typeof session>>["page"], name: string, path: string, prepare?: () => Promise<void>) {
  await page.goto(base + path);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  // Hide the Next.js dev indicator.
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await prepare?.();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log("captured", name);
}

async function main() {
  await globalSetup();
  await seedMarketingDemo(E2E_DATABASE_URL);
  const server = spawn("npx", ["next", "dev", "-p", String(port)], {
    cwd: "apps/web",
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL, NEXT_DIST_DIR: ".next-e2e", NEXT_TELEMETRY_DISABLED: "1", RESEND_API_KEY: "", NEXT_PUBLIC_GA_MEASUREMENT_ID: "" },
    stdio: "inherit",
    // Its own process group, so stopping it also stops the server that npx starts.
    detached: true,
  });

  try {
    await waitForServer();
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      // Without this, headless Chromium on Linux snaps letters to whole pixels and the spaces between words collapse.
      args: ["--font-render-hinting=none"],
    });

    {
      const { context, page } = await session(browser, phone);
      await shot(page, "my-tasks-phone", "/acme/my-issues");
      await context.close();
    }

    {
      const { context, page, team } = await session(browser, desktop);
      await shot(page, "board-light", `${team}/board`);
      await shot(page, "board", `${team}/board`);
      await shot(page, "cycles", `${team}/cycles`, async () => { await page.getByRole("combobox", { name: "Selected sprint" }).selectOption({ label: "Sprint 8" }); });
      await shot(page, "task", `${team}/issues`, async () => {
        await page.getByText("Halaman checkout satu langkah").first().click();
        await page.getByRole("dialog").getByText("Activity").first().waitFor();
      });
      await context.close();
    }

    {
      const { context, page, team } = await session(browser, wide);
      await shot(page, "projects-light", `${team}/projects`);
      // These need more room to show what they are about.
      await page.setViewportSize({ width: 1440, height: 810 });
      await shot(page, "timeline-light", "/acme/timeline");
      const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
      await shot(page, "reports-light", `/acme/reports?from=${day(-54)}&to=${day(0)}`);
      await page.setViewportSize({ width: 1600, height: 900 });
      await shot(page, "workflow-light", `${team}/workflow`);
      await context.close();
    }

    await browser.close();
  } finally {
    process.kill(-server.pid!, "SIGTERM");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
