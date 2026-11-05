import { test, expect, type Page } from "@playwright/test";
import {
  openView,
  uniqueName,
  expectNoHorizontalOverflow,
  taskRow,
} from "./helpers";
async function newSchedule(page: Page) {
  await openView(page, "Projects");
  const name = uniqueName("Schedule");
  await page.getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Create project" });
  await dialog.getByLabel("Name", { exact: true }).fill(name);
  await dialog.getByLabel("Planned start", { exact: true }).fill("2027-01-04");
  await dialog.getByLabel("Target date", { exact: true }).fill("2027-12-31");
  await dialog.getByRole("button", { name: "Create and draft WBS" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(
    page.getByLabel("Project schedule", { exact: true }),
  ).toBeVisible();
  return name;
}
async function cell(page: Page, label: string, value: string) {
  const input = page.getByLabel(label, { exact: true });
  await input.fill(value);
  await input.press("Enter");
}
async function apply(page: Page) {
  await page
    .getByRole("button", { name: "Apply schedule", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Apply schedule to project?",
  });
  await dialog
    .getByRole("button", { name: "Apply changes", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status")).toContainText("All changes applied");
}
test("private draft recovery, invalid edit rollback, Apply and existing task consistency", async ({
  page,
}) => {
  const name = await newSchedule(page);
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await cell(page, "Task name 1", "Design schedule work");
  await cell(page, "Duration 1", "3");
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await cell(page, "Task name 2", "Implementation schedule work");
  await cell(page, "Duration 2", "2");
  await cell(page, "Predecessors 2", "1FS+1d");
  await cell(page, "Predecessors 1", "2FS");
  await expect(
    page.getByRole("alert").filter({ hasText: "Dependency cycle" }),
  ).toContainText("cycle");
  await expect(page.getByLabel("Predecessors 1", { exact: true })).toHaveValue(
    "",
  );
  await expect(page.getByRole("status")).toContainText("Private draft saved");
  page.on("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(page.getByLabel("Task name 1", { exact: true })).toHaveValue(
    "Design schedule work",
  );
  await expect(page.getByLabel("Predecessors 2", { exact: true })).toHaveValue(
    "1FS+1d",
  );
  await apply(page);
  await page.reload();
  await expect(page.getByLabel("Task name 2", { exact: true })).toHaveValue(
    "Implementation schedule work",
  );
  await openView(page, "Tasks");
  await expect(taskRow(page, "Design schedule work")).toBeVisible();
  await taskRow(page, "Design schedule work").click();
  const detail = page.getByRole("dialog", { name: "Design schedule work" });
  await expect(detail.getByLabel("Planned start", { exact: true })).toHaveValue(
    "2027-01-04",
  );
  await expect(detail.getByLabel("Task due date")).toHaveValue("2027-01-06");
  await detail.getByRole("button", { name: "Close task details" }).click();
  await openView(page, "Projects");
  await page
    .getByRole("region", { name })
    .getByRole("link", { name: "Schedule", exact: true })
    .click();
  await expect(
    page.getByRole("img", { name: "Project Gantt chart with calendar dates" }),
  ).toBeVisible();
});
test("nested WBS, stable row references, collapse, undo, milestones, keyboard and mobile layout", async ({
  page,
}) => {
  await newSchedule(page);
  page.on("dialog", (dialog) => dialog.accept());
  for (const name of ["Phase", "Design", "Build", "Release"]) {
    await page.getByRole("button", { name: "Add task", exact: true }).click();
    await cell(
      page,
      `Task name ${["Phase", "Design", "Build", "Release"].indexOf(name) + 1}`,
      name,
    );
  }
  await page
    .getByRole("button", { name: "Indent task 2", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Indent task 3", exact: true })
    .click();
  await cell(page, "Predecessors 3", "2FS");
  await cell(page, "Duration 4", "0");
  await cell(page, "Predecessors 4", "3FS");
  await page.getByRole("button", { name: "Collapse Phase" }).click();
  await expect(page.getByLabel("Task name 2", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Predecessors 4", { exact: true })).toHaveValue(
    "3FS",
  );
  await page.getByRole("button", { name: "Expand Phase" }).click();
  await page
    .getByRole("button", { name: "Remove task 3", exact: true })
    .click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByLabel("Predecessors 4", { exact: true })).toHaveValue(
    "3FS",
  );
  const title = page.getByLabel("Task name 2", { exact: true });
  await title.fill("Cancel this change");
  await title.press("Escape");
  await expect(title).toHaveValue("Design");
  await title.focus();
  await title.press("Tab");
  await expect(
    page.getByLabel("Scheduling mode 2", { exact: true }),
  ).toBeFocused();
  await page.setViewportSize({ width: 375, height: 812 });
  await expectNoHorizontalOverflow(page);
  await page
    .getByRole("button", { name: "Apply schedule", exact: true })
    .scrollIntoViewIfNeeded();
  await apply(page);
});
test("manual conflicts require acknowledgment and preserve fixed dates", async ({
  page,
}) => {
  await newSchedule(page);
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await cell(page, "Duration 1", "5");
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await page
    .getByLabel("Scheduling mode 2", { exact: true })
    .selectOption("manual");
  await cell(page, "Predecessors 2", "1FS");
  await expect(page.getByText(/CPM unavailable/)).toBeVisible();
  await page
    .getByRole("button", { name: "Apply schedule", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Apply schedule to project?",
  });
  await expect(
    dialog.getByRole("button", { name: "Apply changes", exact: true }),
  ).toBeDisabled();
  await dialog.getByRole("checkbox").check();
  await dialog
    .getByRole("button", { name: "Apply changes", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("Start 2", { exact: true })).toHaveValue(
    "2027-01-04T08:00",
  );
});
test("versioned template import previews and applies 200 tasks, and exports the schedule", async ({
  page,
}) => {
  test.setTimeout(60000);
  await newSchedule(page);
  const uuid = (n: number) =>
    `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const plan = {
    version: 1,
    projectId: uuid(999),
    start: "2027-01-04",
    calendar: { holidays: ["2027-01-06"] },
    tasks: Array.from({ length: 200 }, (_, i) => ({
      id: uuid(i + 1),
      name: `Imported schedule ${i + 1}`,
      order: i,
      parentId: null,
      mode: "auto",
      duration: 1,
      manualStart: null,
      manualFinish: null,
      isNew: false,
      predecessors: i ? [{ taskId: uuid(i), type: "FS", lag: 0 }] : [],
    })),
  };
  await page.getByLabel("Import schedule JSON").setInputFiles({
    name: "schedule.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(plan)),
  });
  const dialog = page.getByRole("dialog", { name: "Preview schedule import" });
  await expect(dialog).toContainText("200 tasks");
  await expect(page.getByLabel("Task name 1", { exact: true })).toHaveCount(0);
  await dialog
    .getByRole("button", { name: "Replace draft with preview" })
    .click();
  await expect(page.getByLabel("Task name 200", { exact: true })).toHaveValue(
    "Imported schedule 200",
  );
  await apply(page);
  await page.reload();
  await expect(
    page.getByLabel("Predecessors 200", { exact: true }),
  ).toHaveValue("199FS");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON", exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("kanbankita-schedule-v1.json");
});

test("timeline keeps fixed 30-day, 12-week, and 3-month windows for long projects", async ({
  page,
}) => {
  await newSchedule(page);
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await cell(page, "Duration 1", "200");
  const chart = page.getByRole("img", {
    name: "Project Gantt chart with calendar dates",
  });
  await expect(chart).toHaveAttribute("data-range-start", "2027-01-04");
  await expect(chart).toHaveAttribute("data-range-end", "2027-02-03");
  await expect(chart).toHaveAttribute("data-window-days", "30");
  await expect(chart.locator("[data-timeline-tick]")).toHaveCount(30);
  await expect(page.getByLabel("Visible timeline range")).toHaveText(
    "2027-01-04 – 2027-02-02",
  );
  const width = (await chart.boundingBox())!.width;
  await page.getByLabel("Timeline scale").selectOption("weeks");
  await expect(chart).toHaveAttribute("data-window-days", "84");
  await expect(chart).toHaveAttribute("data-range-end", "2027-03-29");
  await expect(chart.locator("[data-timeline-tick]")).toHaveCount(12);
  expect((await chart.boundingBox())!.width).toBeCloseTo(width, 0);
  await page.getByRole("button", { name: "Next timeline window" }).click();
  await expect(chart).toHaveAttribute("data-range-start", "2027-03-29");
  await page.getByRole("button", { name: "Previous timeline window" }).click();
  await expect(chart).toHaveAttribute("data-range-start", "2027-01-04");
  await page.getByLabel("Timeline scale").selectOption("months");
  await expect(chart).toHaveAttribute("data-range-start", "2027-01-01");
  await expect(chart).toHaveAttribute("data-range-end", "2027-04-01");
  await expect(chart.locator("[data-timeline-tick]")).toHaveCount(3);
  await page.getByRole("button", { name: "Previous timeline window" }).click();
  await expect(chart).toHaveAttribute("data-range-start", "2026-10-01");
  await page
    .getByRole("button", { name: "Reset timeline to project start" })
    .click();
  await expect(chart).toHaveAttribute("data-range-start", "2027-01-01");
  await page.setViewportSize({ width: 375, height: 812 });
  await expectNoHorizontalOverflow(page);
});

test("task grid and timeline scroll horizontally on their own, vertically together, under frozen headers", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await newSchedule(page);
  for (let i = 0; i < 20; i++)
    await page.getByRole("button", { name: "Add task", exact: true }).click();
  await expect(page.getByLabel("Task name 20", { exact: true })).toBeVisible();
  const grid = page.getByLabel("Task grid", { exact: true }),
    timeline = page.getByLabel("Timeline", { exact: true });
  const top = async (locator: typeof grid) => (await locator.boundingBox())!.y;
  await timeline.evaluate((node) => (node.scrollTop = 400));
  await expect.poll(() => grid.evaluate((node) => node.scrollTop)).toBe(400);
  expect(await top(grid.locator("thead"))).toBeCloseTo(await top(grid), 0);
  expect(await top(timeline.locator("svg").first())).toBeCloseTo(
    await top(timeline),
    0,
  );
  await grid.evaluate((node) => (node.scrollLeft = 300));
  await timeline.evaluate((node) => (node.scrollLeft = 200));
  expect(await grid.evaluate((node) => node.scrollLeft)).toBe(300);
  expect(await timeline.evaluate((node) => node.scrollLeft)).toBe(200);
  await grid.evaluate((node) => (node.scrollTop = 100));
  await expect.poll(() => timeline.evaluate((node) => node.scrollTop)).toBe(100);
});
