// Throwaway-DB capture of Kanban-centric screens (E2E demo data). Run from repo root: npx tsx motion-graphics/tools/capture-kanban.ts
import { chromium, type Page, type BrowserContextOptions } from "@playwright/test";
import { spawn } from "node:child_process";
import { join } from "node:path";
import globalSetup from "../../tests/e2e/global-setup";
import { E2E_DATABASE_URL, MAYA } from "../../tests/e2e/env";

const port = 3300;
const base = `http://localhost:${port}`;
const out = join(process.cwd(), "motion-graphics/assets/");
const desk: BrowserContextOptions = { viewport: { width: 1920, height: 1080 } };
const phone: BrowserContextOptions = { viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function waitForServer() {
  for (let i = 0; i < 360; i++) {
    try { if ((await fetch(`${base}/login`)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("server timeout");
}
async function session(browser: any, options: BrowserContextOptions, theme: string) {
  const context = await browser.newContext(options);
  await context.addInitScript((t: string) => {
    localStorage.setItem("kanbankita-analytics-consent", "denied");
    localStorage.setItem("peregrine-theme", t);
    localStorage.setItem("peregrine-tour-completed", "true");
  }, theme);
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(MAYA.email);
  await page.getByLabel("Password", { exact: true }).fill(MAYA.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(/\/team\/.+\/issues/);
  return { context, page };
}
async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  await page.waitForTimeout(500);
}
async function shot(page: Page, name: string, path?: string) {
  if (path) { await page.goto(base + path); await settle(page); }
  await page.screenshot({ path: join(out, name + ".png") });
  console.log("captured", name, page.url().replace(base, ""));
}
async function main() {
  await globalSetup();
  const server = spawn("npx", ["next", "dev", "-p", String(port)], {
    cwd: "apps/web",
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL, NEXT_DIST_DIR: ".next-e2e", NEXT_TELEMETRY_DISABLED: "1", RESEND_API_KEY: "", NEXT_PUBLIC_GA_MEASUREMENT_ID: "" },
    stdio: "ignore",
  });
  try {
    await waitForServer();
    const browser = await chromium.launch();
    for (const theme of ["light", "dark"]) {
      const { context, page } = await session(browser, desk, theme);
      const team = new URL(page.url()).pathname.replace(/\/issues$/, "");
      const ws = team.split("/team/")[0];
      await shot(page, `kanban-board-${theme}-1920x1080`, team + "/board");
      if (theme === "light") {
        // hover/drag in the throwaway DB: mid-drag frame
        const card = page.locator("[data-testid^='board-card'], article, [role='button']").filter({ hasText: "Support invite links" }).first();
        const box = await card.boundingBox();
        const cols = await page.locator("section[aria-labelledby]").all();
        console.log("card box", !!box, "cols", cols.length);
        if (box) {
          await page.mouse.move(box.x + 40, box.y + 20);
          await page.mouse.down();
          await page.mouse.move(box.x + 200, box.y + 40, { steps: 8 });
          await page.mouse.move(box.x + 420, box.y + 60, { steps: 12 });
          await page.waitForTimeout(300);
          await shot(page, "kanban-board-dragging-light-1920x1080");
          await page.mouse.up();
          await page.waitForTimeout(500);
          await shot(page, "kanban-board-after-move-light-1920x1080");
        }
        await shot(page, "issues-list-light-1920x1080", team + "/issues");
        await page.getByText("Support invite links").first().click();
        await page.waitForTimeout(800);
        await shot(page, "issue-detail-light-1920x1080");
        await shot(page, "cycles-sprint-light-1920x1080", team + "/cycles");
        await shot(page, "workflow-light-1920x1080", team + "/workflow");
        await shot(page, "reports-light-1920x1080", ws + "/reports");
        await shot(page, "timeline-light-1920x1080", ws + "/timeline");
        await shot(page, "projects-light-1920x1080", team + "/projects");
      }
      await context.close();
    }
    {
      const { context, page } = await session(browser, phone, "light");
      const team = new URL(page.url()).pathname.replace(/\/issues$/, "");
      await shot(page, "kanban-board-phone-1080x1920", team + "/board");
      await shot(page, "issues-list-phone-1080x1920", team + "/issues");
      await context.close();
    }
    await browser.close();
  } finally { server.kill("SIGTERM"); }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
