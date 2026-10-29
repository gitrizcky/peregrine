import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL } from "../env";
import { expectNoHorizontalOverflow, openView, uniqueName } from "./helpers";

test("workspace roles, manual allocation, sprint capacity, and read-only developer access", async ({
  page,
  browser,
  baseURL,
}, info) => {
  test.setTimeout(120_000);
  const sql = postgres(E2E_DATABASE_URL, { max: 1 });
  const title = uniqueName("Capacity task");
  const sprint = uniqueName("Capacity sprint");
  try {
    await openView(page, "Settings");
    const members = page.locator("#members");
    await expect(members.getByLabel("Job role for Maya Chen")).toHaveValue("");
    await members
      .getByLabel("Job role for Maya Chen")
      .selectOption("Tech Lead");
    await expect(members.getByLabel("Job role for Maya Chen")).toHaveValue(
      "Tech Lead",
    );
    await members
      .getByLabel("Job role for Nolan Price")
      .selectOption("Developer");
    await expect(members.getByLabel("Job role for Nolan Price")).toHaveValue(
      "Developer",
    );

    await openView(page, "Tasks");
    await page
      .getByRole("button", { name: "Create task", exact: true })
      .click();
    const create = page.getByRole("dialog", {
      name: "Create task",
      exact: true,
    });
    await create.getByLabel("Title", { exact: true }).fill(title);
    await create.getByLabel("Story points", { exact: true }).fill("8");
    await create.getByLabel("Allocation for Maya Chen").fill("5");
    await expect(create.getByRole("status")).toContainText("3 Unallocated SP");
    await create.getByRole("button", { name: /^Create .* task$/ }).click();
    const details = page.getByRole("dialog", { name: title, exact: true });
    await expect(details).toBeVisible();
    await details
      .getByRole("button", { name: "Add assignee", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Nolan Price" }).click();
    await page.waitForLoadState("networkidle");
    await details.getByRole("button", { name: "Edit story points" }).click();
    const editor = page.getByRole("dialog", { name: /^Estimate ENG-/ });
    await expect(
      editor.getByLabel("Story points", { exact: true }),
    ).toHaveValue("8");
    await expect(editor.getByLabel("Allocation for Maya Chen")).toHaveValue(
      "5",
    );
    await editor.getByLabel("Allocation for Nolan Price").fill("3");
    await editor.getByRole("button", { name: "Save estimate" }).click();
    await expect(editor).toBeHidden();
    await expect(
      details.getByText("Nolan Price: 3 SP", { exact: true }),
    ).toBeVisible();
    await details.getByRole("button", { name: "Close task details" }).click();

    await openView(page, "Sprints");
    await page.getByRole("button", { name: "New sprint", exact: true }).click();
    const createSprint = page.getByRole("dialog", {
      name: "Create sprint",
      exact: true,
    });
    await createSprint.getByLabel("Name", { exact: true }).fill(sprint);
    await createSprint.getByRole("button", { name: "Save sprint" }).click();
    await expect(createSprint).toBeHidden();
    await expect(
      page.getByRole("combobox", { name: "Selected sprint", exact: true }),
    ).toContainText(sprint);
    // Add this task through the existing sprint task action.
    const outside = page.getByRole("button", { name: title, exact: true });
    await outside.click();
    const linkedDetails = page.getByRole("dialog", {
      name: title,
      exact: true,
    });
    await linkedDetails
      .locator("#detail-cycle")
      .selectOption({ label: sprint });
    await page.waitForLoadState("networkidle");
    await linkedDetails
      .getByRole("button", { name: "Close task details" })
      .click();
    const capacity = page.getByRole("region", {
      name: "Developer capacity",
      exact: true,
    });
    const maya = capacity.getByRole("region", {
      name: "Capacity for Maya Chen",
      exact: true,
    });
    const nolan = capacity.getByRole("region", {
      name: "Capacity for Nolan Price",
      exact: true,
    });
    await expect(maya).toContainText("Capacity not set");
    await expect(
      capacity.getByRole("region", { name: "Capacity for Sari Wibowo" }),
    ).toHaveCount(0);

    for (const [name, value] of [
      ["Maya Chen", "5"],
      ["Nolan Price", "2"],
    ]) {
      await capacity
        .getByRole("button", { name: `Edit capacity for ${name}` })
        .click();
      const dialog = page.getByRole("dialog", {
        name: `Capacity for ${name}`,
        exact: true,
      });
      await dialog.getByLabel("This sprint", { exact: true }).fill(value);
      await dialog
        .getByRole("button", { name: "Save this sprint", exact: true })
        .click();
      await expect(dialog.getByRole("status")).toContainText("Capacity saved.");
      if (name === "Maya Chen") {
        await dialog.getByLabel("Default for new sprints").fill("12");
        await dialog
          .getByRole("button", { name: "Save default for new sprints" })
          .click();
        await expect(dialog.getByRole("status")).toHaveCount(2);
      }
      await dialog.getByRole("button", { name: "Close", exact: true }).click();
    }
    await expect(maya).toContainText("At capacity");
    await expect(nolan).toContainText("Over capacity");
    await expect(nolan).toContainText("150%");
    await page.reload();
    await page
      .getByRole("combobox", { name: "Selected sprint", exact: true })
      .selectOption({ label: sprint });
    await expect(nolan).toContainText("150%");
    await page.screenshot({
      path: info.outputPath("capacity-desktop.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await expectNoHorizontalOverflow(page);
    await capacity.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: info.outputPath("capacity-phone.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 1280, height: 900 });

    // The regular seed intentionally gives colleagues no password. Enable this
    // disposable fixture account for API and browser authorization checks.
    await sql`update peregrine.users n set password_hash=m.password_hash from peregrine.users m where n.email='nolan@example.com' and m.email='maya@example.com'`;
    // A real API request cannot bypass the job-role restriction; old-client edits preserve estimates.
    const response = await page.request.post("/api/v1/auth/login", {
      data: { email: "nolan@example.com", password: "password123" },
    });
    expect(response.ok()).toBeTruthy();
    const session = await response.json();
    const [task] =
      await sql`select id from peregrine.issues where title=${title}`;
    const headers = { Authorization: `Bearer ${session.token}` };
    const denied = await page.request.patch(`/api/v1/tasks/${task.id}`, {
      headers,
      data: { storyPoints: 99 },
    });
    expect(denied.status()).toBe(403);
    const ordinary = await page.request.patch(`/api/v1/tasks/${task.id}`, {
      headers,
      data: { description: "Updated by an older client" },
    });
    expect(ordinary.ok()).toBeTruthy();
    expect(await ordinary.json()).toMatchObject({ storyPoints: 8 });

    const context = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
    });
    try {
      const developer = await context.newPage();
      await developer.goto("/login");
      await developer.getByLabel("Email").fill("nolan@example.com");
      await developer
        .getByLabel("Password", { exact: true })
        .fill("password123");
      await developer
        .getByRole("button", { name: "Log in", exact: true })
        .click();
      await expect(developer).toHaveURL(/\/team\/.+\/issues/);
      await developer.getByRole("button", { name: title, exact: true }).click();
      const readonly = developer.getByRole("dialog", {
        name: title,
        exact: true,
      });
      await expect(readonly.getByText("8 SP", { exact: true })).toBeVisible();
      await expect(
        readonly.getByRole("button", { name: "Edit story points" }),
      ).toHaveCount(0);
      await readonly
        .getByRole("button", { name: "Close task details" })
        .click();
      await openView(developer, "Sprints");
      await developer
        .getByRole("combobox", { name: "Selected sprint", exact: true })
        .selectOption({ label: sprint });
      await expect(
        developer.getByRole("button", { name: /^Edit capacity for/ }),
      ).toHaveCount(0);
    } finally {
      await context.close();
    }
  } finally {
    // Restore roles for other browser suites and retain immutable audit events.
    await sql`update peregrine.workspace_members m set job_role=null from peregrine.users u where u.id=m.user_id and u.email in ('maya@example.com','nolan@example.com')`;
    await sql`update peregrine.users set password_hash=null where email='nolan@example.com'`;
    await sql.end();
  }
});
