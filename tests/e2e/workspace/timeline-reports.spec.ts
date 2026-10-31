import { test, expect } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL } from "../env";
import { createTask, openView, taskRow, uniqueName } from "./helpers";
test("timeline schedules a task, keeps invalid input, and supports agenda navigation", async ({
  page,
}) => {
  await openView(page, "Tasks");
  const title = uniqueName("Timeline task");
  await createTask(page, title);
  await taskRow(page, title).click();
  const dialog = page.getByRole("dialog", { name: title });
  await dialog.getByLabel("Planned start", { exact: true }).fill("2026-11-05");
  await dialog.getByLabel("Task due date", { exact: true }).fill("2026-11-01");
  await dialog.getByRole("button", { name: "Save dates" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Start date");
  await expect(dialog.getByLabel("Planned start", { exact: true })).toHaveValue(
    "2026-11-05",
  );
  await dialog.getByLabel("Task due date", { exact: true }).fill("2026-11-10");
  // Wait for the save itself: waitForLoadState("networkidle") returns at once on an
  // already-idle page, so under load the timeline could load before the dates commit.
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === "POST" && response.ok()),
    dialog.getByRole("button", { name: "Save dates" }).click(),
  ]);
  await expect(dialog.getByRole("button", { name: "Save dates" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Close task details" }).click();
  await page.goto("/acme/timeline?date=2026-11-01");
  await expect(
    page.getByRole("heading", { name: "Timeline", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: new RegExp(title) }).first(),
  ).toBeVisible();
  await page.getByRole("link", { name: "Show agenda" }).click();
  await expect(page).toHaveURL(/view=agenda/);
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await expect(page.getByRole("dialog", { name: title })).toBeVisible();
});
test("reports expose shared filters, metrics, accessible burnup, and paginated drilldowns", async ({
  page,
}) => {
  await page.goto("/acme/reports?from=2026-10-01&to=2026-11-30");
  await expect(
    page.getByRole("heading", { name: "Reports", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Current delivery health" }),
  ).toBeVisible();
  await page.getByRole("link", { name: /^Open tasks/ }).click();
  await expect(
    page.getByRole("heading", { name: /contributing tasks/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Sprints", exact: true }).last().click();
  await expect(page.getByText(/Sprint figures are non-additive/)).toBeVisible();
  await expect(page.getByRole("img", { name: /Sprint burnup/ })).toBeVisible();
  await page.getByRole("link", { name: "Flow", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Flow time", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Median lead time/ }),
  ).toBeVisible();
});
for (const width of [1440, 768, 375, 320])
  test(`planning pages fit ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const view of ["timeline", "reports"]) {
      await page.goto(`/acme/${view}?date=2026-11-01`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBe(0);
    }
  });
test("unknown workspace and foreign filters do not expose planning data", async ({
  page,
}) => {
  await page.goto("/acme/reports?team=00000000-0000-0000-0000-000000000000");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
});

test('administrators can change the shared reporting timezone and invalid values stay editable', async ({page}) => {
  await page.goto('/acme/settings');
  const timezone=page.getByLabel('Reporting timezone',{exact:true});
  const feedback = page.locator('form').filter({ has: timezone }).getByRole('status');
  await expect(timezone).toBeEnabled();
  await timezone.fill('Not/A_Timezone');
  await page.getByRole('button',{name:'Save timezone'}).click();
  await expect(feedback).toContainText(/time zone|timezone/i);
  await expect(timezone).toHaveValue('Not/A_Timezone');
  await timezone.fill('America/New_York');
  await page.getByRole('button',{name:'Save timezone'}).click();
  await expect(feedback).toContainText('Reporting timezone saved');
  await page.goto('/acme/reports');
  await expect(page.getByText(/America\/New_York · Calendar days/)).toBeVisible();
  await page.goto('/acme/settings');
  await page.getByLabel('Reporting timezone',{exact:true}).fill('Asia/Jakarta');
  await page.getByRole('button',{name:'Save timezone'}).click();
  await expect(feedback).toContainText('Reporting timezone saved');
});


test('deleted sprints remain available for historical reports', async ({ page }) => {
  const db=postgres(E2E_DATABASE_URL,{max:1});
  let id='';
  try {
    const [team]=await db`select t.id from peregrine.teams t join peregrine.workspaces w on w.id=t.workspace_id where w.slug='acme' limit 1`;
    const [cycle]=await db`insert into peregrine.cycles(team_id,name,starts_at,ends_at) values (${team.id},'Deleted history cycle','2026-10-01','2026-10-31') returning id`;
    id=cycle.id;
    await db`delete from peregrine.cycles where id=${id}`;
  } finally { await db.end(); }
  await page.goto(`/acme/reports?tab=cycles&from=2026-10-01&to=2026-10-31&cycle=${id}`);
  await expect(page.getByRole('heading',{name:'Deleted history cycle (deleted)',exact:true})).toBeVisible();
  await expect(page.getByText('Unknown',{exact:true}).first()).toBeVisible();
});

test('undated projects appear in Unscheduled and gain a timeline bar after editing dates', async ({page}) => {
  await openView(page,'Projects');
  const name=uniqueName('Unscheduled project');
  await page.getByRole('button',{name:'New project'}).first().click();
  const create=page.getByRole('dialog',{name:'Create project'});
  await create.getByLabel('Name',{exact:true}).fill(name);
  await create.getByLabel('Target date',{exact:true}).fill('');
  await create.getByRole('button',{name:'Save project'}).click();
  await expect(create).toBeHidden();
  await page.goto('/acme/timeline?date=2026-11-01');
  await page.getByText(/^Unscheduled \(/).click();
  await page.getByRole('button',{name:new RegExp(name)}).click();
  const edit=page.getByRole('dialog',{name});
  await edit.getByLabel('Planned start',{exact:true}).fill('2026-11-02');
  await edit.getByLabel('End date',{exact:true}).fill('2026-11-12');
  await edit.getByRole('button',{name:'Save dates'}).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole('button',{name:`${name}: 2026-11-02 to 2026-11-12`,exact:true})).toBeVisible();
});
