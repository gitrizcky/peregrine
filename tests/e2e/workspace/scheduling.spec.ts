import { test, expect, type Page } from "@playwright/test";
import {
  openView,
  uniqueName,
  expectNoHorizontalOverflow,
  taskRow,
} from "./helpers";
// The drag-and-drop live region is also role="status"; target the schedule's save status.
const saveStatus = (page: Page) =>
  page.getByLabel("Project schedule", { exact: true }).locator("p[role=status]");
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
  await expect(saveStatus(page)).toContainText("All changes applied");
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
  await expect(saveStatus(page)).toContainText("Private draft saved");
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
  // Columns now read Name → Start → Finish → Days; auto dates are text, so Tab lands on Days.
  await expect(page.getByLabel("Duration 2", { exact: true })).toBeFocused();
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
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page.getByRole("menuitem", { name: "Schedule JSON" }).click();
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
    "04 Jan 2027 – 02 Feb 2027",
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
  expect(await top(grid.locator("[data-grid-header]"))).toBeCloseTo(
    await top(grid),
    0,
  );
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

async function importTasks(page: Page, count: number) {
  const uuid = (n: number) =>
    `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  await page.getByLabel("Import schedule JSON").setInputFiles({
    name: "schedule.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        projectId: uuid(999),
        start: "2027-01-04",
        calendar: { holidays: [] },
        tasks: Array.from({ length: count }, (_, i) => ({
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
      }),
    ),
  });
  await page
    .getByRole("dialog", { name: "Preview schedule import" })
    .getByRole("button", { name: "Replace draft with preview" })
    .click();
  await expect(
    page.getByLabel(`Task name ${count}`, { exact: true }),
  ).toBeAttached();
}

for (const zoom of ["1", "0.8"])
  test(`every grid row stays level with its Gantt row at zoom ${zoom}`, async ({
    page,
  }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width: 1440, height: 800 });
    await newSchedule(page);
    await importTasks(page, 200);
    await page.evaluate((z) => (document.documentElement.style.zoom = z), zoom);
    const timeline = page.getByLabel("Timeline", { exact: true });
    await timeline.evaluate((node) => (node.scrollTop = node.scrollHeight));
    const grid = page.getByLabel("Task grid", { exact: true });
    // Wait for the grid to follow the timeline's scroll before measuring.
    await expect
      .poll(async () =>
        (await grid.evaluate((n) => n.scrollTop)) -
        (await timeline.evaluate((n) => n.scrollTop)),
      )
      .toBe(0);
    await expect
      .poll(() => timeline.evaluate((n) => n.scrollTop))
      .toBeGreaterThan(1000);
    // Compare the centre of each grid row with the centre of the Gantt row of the same task.
    const offsets = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[role=row][data-task-id]")].map(
        (row) => {
          const bar = document.querySelector(
            `[data-gantt-row="${row.dataset.taskId}"] > rect`,
          )!;
          const a = row.getBoundingClientRect(),
            b = bar.getBoundingClientRect();
          return Math.abs(a.top + a.height / 2 - (b.top + b.height / 2));
        },
      ),
    );
    expect(offsets).toHaveLength(200);
    expect(Math.max(...offsets)).toBeLessThanOrEqual(1);
  });

test("drag and keyboard reorder rows across phases with Undo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await newSchedule(page);
  for (const [i, name] of ["Design", "Build", "Release", "SIT"].entries()) {
    await page.getByRole("button", { name: "Add task", exact: true }).click();
    await cell(page, `Task name ${i + 1}`, name);
  }
  await cell(page, "Predecessors 3", "2FS");
  // The 2FS link is drawn as a connector, and the Links toggle hides it.
  const connectors = page.locator("[data-links] > g");
  await expect(connectors).toHaveCount(1);
  await page.getByLabel("Links", { exact: true }).uncheck();
  await expect(connectors).toHaveCount(0);
  await page.getByLabel("Links", { exact: true }).check();
  await expect(connectors).toHaveCount(1);
  const names = () =>
    page
      .locator("[role=row][data-task-id] input[aria-label^='Task name']")
      .evaluateAll((inputs) => inputs.map((i) => (i as HTMLInputElement).value));
  const handle = page.getByRole("button", { name: "Reorder task 4" });
  const target = page.getByRole("row").filter({
    has: page.getByLabel("Task name 2", { exact: true }),
  });
  // Hovering waits for the layout (e.g. the sidebar's width transition) to settle.
  await handle.hover();
  const from = (await handle.boundingBox())!,
    to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y - 10, { steps: 4 });
  await page.mouse.move(from.x + from.width / 2, to.y + 6, { steps: 8 });
  // Let dnd-kit settle its collision target, as a person hovering before dropping would.
  await page.waitForTimeout(200);
  await page.mouse.up();
  await expect.poll(names).toEqual(["Design", "SIT", "Build", "Release"]);
  // The link moved with its tasks: Release still depends on Build, now row 3.
  await expect(page.getByLabel("Predecessors 4", { exact: true })).toHaveValue(
    "3FS",
  );
  await page.getByRole("button", { name: "Reorder task 1" }).focus();
  for (const key of ["Space", "ArrowDown", "Space"]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(150);
  }
  await expect.poll(names).toEqual(["SIT", "Design", "Build", "Release"]);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(names).toEqual(["Design", "SIT", "Build", "Release"]);
});

test("the grid divider resizes, remembers its width and resets", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await newSchedule(page);
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  const divider = page.getByRole("separator", { name: "Resize task grid" });
  const grid = page.getByLabel("Task grid", { exact: true });
  const before = (await grid.boundingBox())!.width;
  const box = (await divider.boundingBox())!;
  await page.mouse.move(box.x + 3, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x - 200, box.y + 40, { steps: 5 });
  await page.mouse.up();
  const after = (await grid.boundingBox())!.width;
  expect(after).toBeLessThan(before - 150);
  await page.reload();
  await expect
    .poll(async () => (await grid.boundingBox())?.width ?? 0)
    .toBeCloseTo(after, -1);
  await divider.focus();
  await page.keyboard.press("End");
  expect((await grid.boundingBox())!.width).toBeGreaterThan(before);
  await divider.dblclick();
  await expect
    .poll(async () => (await grid.boundingBox())?.width ?? 0)
    .toBeCloseTo(before, -1);
});

test("1-year scale shows twelve months and moves by a year", async ({
  page,
}) => {
  await newSchedule(page);
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  const chart = page.getByRole("img", {
    name: "Project Gantt chart with calendar dates",
  });
  await page.getByLabel("Timeline scale").selectOption("year");
  await expect(chart).toHaveAttribute("data-range-start", "2027-01-01");
  await expect(chart).toHaveAttribute("data-range-end", "2028-01-01");
  await expect(chart).toHaveAttribute("data-window-days", "365");
  await expect(chart.locator("[data-timeline-tick]")).toHaveCount(12);
  await page.getByRole("button", { name: "Next timeline window" }).click();
  await expect(chart).toHaveAttribute("data-range-start", "2028-01-01");
  // The task is now off-window: a chip on its row jumps back to it.
  await chart.getByRole("button", { name: /^Show New task/ }).click();
  await expect(chart).toHaveAttribute("data-range-start", "2027-01-01");
});

test("exports a 16:9 slide image at 3840x2160", async ({ page }) => {
  await newSchedule(page);
  for (let i = 0; i < 3; i++)
    await page.getByRole("button", { name: "Add task", exact: true }).click();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page.getByRole("menuitem", { name: /Image for slides/ }).click();
  const dialog = page.getByRole("dialog", {
    name: "Export schedule image for slides",
  });
  await expect(dialog).toContainText("3 visible rows → 1 slide");
  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download image" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/-schedule\.png$/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  const png = Buffer.concat(chunks);
  // IHDR width/height live at bytes 16–23 of every PNG.
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([3840, 2160]);
});

test("milestone shortcuts: Add milestone and the per-row toggle", async ({
  page,
}) => {
  await newSchedule(page);
  await page.getByRole("button", { name: "Add milestone", exact: true }).click();
  await expect(page.getByLabel("Task name 1", { exact: true })).toHaveValue(
    "New milestone",
  );
  await expect(page.getByLabel("Duration 1", { exact: true })).toHaveValue("0");
  const toggle1 = page.getByRole("button", { name: "Milestone task 1" });
  await expect(toggle1).toHaveAttribute("aria-pressed", "true");
  // Back to a 1-day task, then to a milestone again.
  await toggle1.click();
  await expect(page.getByLabel("Duration 1", { exact: true })).toHaveValue("1");
  await expect(toggle1).toHaveAttribute("aria-pressed", "false");
  // A manual task keeps its start; as a milestone its finish equals its start.
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await cell(page, "Duration 2", "3");
  await page
    .getByLabel("Scheduling mode 2", { exact: true })
    .selectOption("manual");
  await page.getByRole("button", { name: "Milestone task 2" }).click();
  await expect(page.getByLabel("Start 2", { exact: true })).toHaveValue(
    "2027-01-04T08:00",
  );
  await expect(page.getByLabel("Finish 2", { exact: true })).toHaveValue(
    "2027-01-04T08:00",
  );
  await expect(page.getByLabel("Duration 2", { exact: true })).toHaveValue("0");
});
