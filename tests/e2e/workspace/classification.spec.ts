import { test, expect } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL } from "../env";
import { emailHash } from "../../../packages/database/src/email-crypto";
const slug = `classification-${Date.now()}`;
const sql = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
let workspaceId: string;
let teamId: string;
test.beforeAll(async () => {
  if (!/test|e2e/.test(new URL(E2E_DATABASE_URL).pathname))
    throw new Error("Disposable test database required");
  const [user] =
    await sql`select id from peregrine.users where email_hash=${emailHash('maya@example.com')}`;
  const [workspace] =
    await sql`insert into peregrine.workspaces(name,slug,created_by) values('Classification browser test',${slug},${user.id}) returning id`;
  workspaceId = workspace.id;
  await sql`insert into peregrine.workspace_members(workspace_id,user_id,role,job_role) values(${workspaceId},${user.id},'Admin','Project Manager')`;
  const [team] =
    await sql`insert into peregrine.teams(workspace_id,name,identifier) values(${workspaceId},'Classification','CLS') returning id`;
  teamId = team.id;
  await sql`insert into peregrine.team_members(team_id,user_id,role) values(${teamId},${user.id},'Admin')`;
  for (const [position, type] of [
    "backlog",
    "started",
    "completed",
    "cancelled",
  ].entries())
    await sql`insert into peregrine.statuses(team_id,name,type,color,position) values(${teamId},${type},${type},'#888888',${position})`;
  await sql`insert into peregrine.cycles(team_id,name,starts_at,ends_at) values(${teamId},'Classification Sprint','2026-11-02','2026-11-13')`;
});
test.afterAll(async () => {
  if (workspaceId) {
    await sql.begin(async (tx) => {
      await tx`update peregrine.workspaces set classification_activated_at=null where id=${workspaceId}`;
      await tx`delete from peregrine.issues where team_id=${teamId}`;
      await tx`delete from peregrine.cycles where team_id=${teamId}`;
      await tx`delete from peregrine.statuses where team_id=${teamId}`;
      await tx`delete from peregrine.team_members where team_id=${teamId}`;
      await tx`delete from peregrine.teams where id=${teamId}`;
      await tx`delete from peregrine.workspace_members where workspace_id=${workspaceId}`;
      await tx`delete from peregrine.workspaces where id=${workspaceId}`;
    });
  }
  await sql.end();
});
test("activate classification, create Epic delivery hierarchy, inherit sprints and filter", async ({
  page,
}) => {
  await page.goto(`/${slug}/settings`);
  const settings = page.getByRole("region", { name: "Work classification" });
  await settings.getByRole("button", { name: "Preview migration" }).click();
  await expect(settings.getByText("0 items reviewed.")).toBeVisible();
  await settings.getByRole("checkbox").check();
  await settings
    .getByRole("button", { name: "Approve and activate classification" })
    .click();
  await expect(settings.getByText(/is active/)).toBeVisible();
  await page.getByRole("link", { name: "Epics", exact: true }).click();
  await page.getByRole("button", { name: "Create Epic", exact: true }).click();
  const create = page.getByRole("dialog");
  await create.getByLabel("Title", { exact: true }).fill("Customer onboarding");
  await create
    .getByRole("button", { name: "Create CLS task", exact: true })
    .click();
  const epic = page.getByRole("dialog", { name: "Customer onboarding" });
  await expect(epic).toBeVisible();
  await expect(
    epic.getByText("No active work", { exact: false }),
  ).toBeVisible();
  await epic.getByLabel("New sub-task title").fill("Activate account by email");
  await epic
    .locator('section[aria-labelledby="detail-subtasks"]')
    .getByRole("button", { name: "Add", exact: true })
    .click();
  const story = page.getByRole("dialog", { name: "Activate account by email" });
  await expect(story).toBeVisible();
  await expect(
    story.getByText("User Story", { exact: true }).first(),
  ).toBeVisible();
  await story
    .locator("#detail-cycle")
    .selectOption({ label: "Classification Sprint" });
  await expect(
    story.getByText("Classification Sprint", { exact: true }),
  ).toBeVisible();
  await story
    .getByLabel("New sub-task title")
    .fill("Implement token validation");
  await story
    .locator('section[aria-labelledby="detail-subtasks"]')
    .getByRole("button", { name: "Add", exact: true })
    .click();
  const subtask = page.getByRole("dialog", {
    name: "Implement token validation",
  });
  await expect(subtask).toBeVisible();
  await expect(
    subtask.getByRole("button", { name: "Remove from Classification Sprint" }),
  ).toBeDisabled();
  await subtask.getByRole("button", { name: "Close task details" }).click();
  await page.goto(`/${slug}/team/${teamId}/issues`);
  await expect(
    page.getByText("Activate account by email", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Filter work type").selectOption("subtask");
  await expect(page).toHaveURL(/workType=subtask/);
  await expect(
    page.getByText("Implement token validation", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Filter work type").selectOption("story");
  await page
    .getByRole("button", { name: "Activate account by email", exact: true })
    .click();
  const editor = story.getByRole("region", { name: "Work classification" });
  await editor.getByLabel("Work type", { exact: true }).selectOption("bug");
  await editor.getByRole("button", { name: "Preview change" }).click();
  await editor.getByRole("button", { name: "Confirm change" }).click();
  await expect(story.locator('[title="Bug"]')).toBeVisible();
  await expect(
    story.getByRole("button", { name: "Remove from Classification Sprint" }),
  ).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await editor.getByRole("button", { name: "Delete item" }).click();
  await expect(story).toBeHidden();
  await page.getByLabel("Filter work type").selectOption("task");
  await expect(
    page.getByRole("button", {
      name: "Implement token validation",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Implement token validation", exact: true })
    .click();
  await expect(subtask.locator('[title="Task"]')).toBeVisible();
  await expect(
    subtask.getByRole("button", { name: "Remove from Classification Sprint" }),
  ).toBeEnabled();
  await subtask.getByRole("button", { name: "Close task details" }).click();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByLabel("Filter work type")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
