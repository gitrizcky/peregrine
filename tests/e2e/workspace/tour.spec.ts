import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL, MAYA } from "../env";
import { emailHash } from "../../../packages/database/src/email-crypto";
import { uniqueName } from "./helpers";

// The tour flag is per user, and every other workspace spec shares Maya's session; always restore it.
async function setTourCompleted(completed: boolean) {
  const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    await sql`update peregrine.users set tour_completed_at = ${completed ? new Date() : null} where email_hash = ${emailHash(MAYA.email)}`;
    const [row] = await sql`select tour_completed_at from peregrine.users where email_hash = ${emailHash(MAYA.email)}`;
    return row.tour_completed_at as Date | null;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

test.describe("product tour", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(async () => {
    await setTourCompleted(false);
  });
  test.afterAll(async () => {
    await setTourCompleted(true);
  });

  test("guides through the sidebar, creates the first task, and never returns", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/acme/my-issues");
    const tour = page.getByRole("dialog", { name: /^Product tour/ });

    await expect(tour).toContainText("Welcome to KanbanKita");
    await tour.getByRole("button", { name: "Start tour" }).click();
    for (const label of ["My Tasks", "Tasks", "Board", "Sprints", "Projects", "Timeline", "Reports", "Settings"]) {
      await expect(tour).toContainText(label);
      await tour.getByRole("button", { name: "Next" }).click();
    }
    // Epics appear only for classified workspaces, so don't assert on them here.
    await expect(tour).toContainText("Create your first task");
    await tour.getByRole("button", { name: "Open it" }).click();

    await expect(tour).toContainText("Give it a title");
    const title = uniqueName("Tour task");
    await page.getByRole("dialog", { name: "Create task" }).getByLabel("Title").fill(title);
    await expect(tour).toContainText("Create it");
    await page.getByRole("dialog", { name: "Create task" }).getByRole("button", { name: /^Create .*task$/ }).click();

    await expect(tour).toContainText("You're all set");
    await tour.getByRole("button", { name: "Finish" }).click();
    await expect(tour).toBeHidden();
    await expect.poll(() => setTourCompleted(true).then((value) => value !== null)).toBe(true);

    await page.reload();
    await page.waitForTimeout(1200);
    await expect(page.getByRole("dialog", { name: /^Product tour/ })).toHaveCount(0);
  });

  test("skip ends the tour and records it", async ({ page }) => {
    await page.goto("/acme/my-issues");
    const tour = page.getByRole("dialog", { name: /^Product tour/ });
    await tour.getByRole("button", { name: "Skip" }).click();
    await expect(tour).toBeHidden();
    await page.reload();
    await page.waitForTimeout(1200);
    await expect(page.getByRole("dialog", { name: /^Product tour/ })).toHaveCount(0);
  });

  test("works on a phone-sized screen via the navigation drawer", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/acme/my-issues");
    const tour = page.getByRole("dialog", { name: /^Product tour/ });
    await tour.getByRole("button", { name: "Start tour" }).click();
    await expect(tour).toContainText("My Tasks");
    await expect(page.getByRole("dialog", { name: "Workspace navigation" })).toBeVisible();
    await tour.getByRole("button", { name: "Skip" }).click();
    await expect(tour).toBeHidden();
  });
});
