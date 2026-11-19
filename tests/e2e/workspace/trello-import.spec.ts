import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL } from "../env";
import type { Page } from "@playwright/test";
import { taskRow, uniqueName } from "./helpers";

/** Settings sits outside the sidebar's "Views" navigation, so open it from the workspace navigation directly. */
async function openImportSettings(page: Page) {
  await page.goto("/acme/my-issues");
  await page.getByRole("complementary", { name: "Workspace navigation" }).getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Settings/ })).toBeVisible();
  await page.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "Import", exact: true }).click();
}

/** A synthetic board export (never a real one), padded past 1 MB to exercise the Server Action body limit. */
function syntheticBoard(suffix: string) {
  const hex = (n: number) => (suffix.replace(/[^a-z0-9]/gi, "") + "0".repeat(24)).slice(0, 20) + String(n).padStart(4, "0");
  const boardId = hex(1), progress = hex(2), rfs = hex(3), parked = hex(4), member = hex(5), label = hex(6);
  const first = hex(10), second = hex(11), archived = hex(12);
  const base = { idBoard: boardId, idMembers: [], idLabels: [], start: null, due: null, dueComplete: false, closed: false, attachments: [] };
  return {
    ids: { first, second, archived, boardId },
    json: JSON.stringify({
      id: boardId, name: `Trello board ${suffix}`, url: `https://trello.com/b/${suffix}`,
      lists: [
        { id: progress, idBoard: boardId, name: "In Progress", closed: false, pos: 1 },
        { id: rfs, idBoard: boardId, name: "RFS", closed: false, pos: 2 },
        { id: parked, idBoard: boardId, name: "Parked", closed: false, pos: 3 },
      ],
      members: [{ id: member, fullName: "Maya Chen", username: "maya" }],
      labels: [{ id: label, idBoard: boardId, name: "", color: "green" }],
      cards: [
        { ...base, id: first, idList: progress, name: `Trello first ${suffix}`, desc: "## Rollout\n\n- **Bold** step\n- Second step", idMembers: [member], idLabels: [label], due: "2026-05-08T16:30:00.000Z", url: `https://trello.com/c/${suffix}-1`, attachments: [{ name: "Spec", url: "https://example.sharepoint.com/trello-spec", isUpload: false, isMalicious: false }, { name: "upload.pdf", url: "https://trello.com/1/cards/x/attachments/y/download/upload.pdf", isUpload: true, isMalicious: false }] },
        { ...base, id: second, idList: rfs, name: `Trello second ${suffix}` },
        { ...base, id: archived, idList: parked, name: `Trello archived ${suffix}`, closed: true },
      ],
      checklists: [{ id: hex(20), idBoard: boardId, idCard: first, name: "Release", pos: 1, checkItems: [{ id: hex(21), name: "Done item", state: "complete", pos: 1 }, { id: hex(22), name: "Open item", state: "incomplete", pos: 2 }] }],
      actions: [
        { id: hex(30), type: "createCard", date: "2026-04-21T07:05:28.000Z", data: { card: { id: first } } },
        { id: hex(31), type: "commentCard", date: "2026-04-22T01:00:00.000Z", idMemberCreator: member, memberCreator: { fullName: "Maya Chen", username: "maya" }, data: { text: "Original Trello comment", card: { id: first } } },
      ],
      prefs: { padding: "x".repeat(1_100_000) },
    }),
  };
}

test("Trello import maps lists, validates, imports once, and persists rich text and checklist state", async ({ page }) => {
  const suffix = uniqueName("trello").replace(/\s/g, "-").toLowerCase();
  const { json, ids } = syntheticBoard(suffix);
  expect(Buffer.byteLength(json)).toBeGreaterThan(1_000_000);
  await openImportSettings(page);
  const panel = page.getByRole("region", { name: "Trello import" });
  await panel.getByLabel("Trello JSON file").setInputFiles({ name: "synthetic-trello.json", mimeType: "application/json", buffer: Buffer.from(json) });
  await expect(panel.getByText(/2 cards to import, 1 archived card\(s\) excluded/)).toBeVisible();
  const validate = panel.getByRole("button", { name: "Validate Trello preview", exact: true });
  // "RFS" has no obvious category, so it is never guessed: validation stays blocked until it is mapped.
  await expect(panel.getByText("Map every list before validating: RFS.")).toBeVisible();
  await expect(validate).toBeDisabled();
  const rfs = panel.getByRole("combobox", { name: /^Map list RFS/ });
  await rfs.selectOption({ label: "In Review" });
  await expect(panel.getByRole("combobox", { name: /^Map list In Progress/ })).toHaveValue(/[0-9a-f-]{36}/);
  await expect(panel.getByRole("combobox", { name: "Map member Maya Chen" })).not.toHaveValue("");
  await validate.click();
  await expect(panel.getByRole("status")).toContainText("Ready: 2 new tasks; 0 duplicates skipped; 1 archived cards excluded; 2 checklist items; 1 comments; 1 document links; 1 attachment references");
  const importButton = panel.getByRole("button", { name: "Import 2 Trello cards", exact: true });
  await expect(importButton).toBeEnabled();
  // Any mapping change invalidates the validated preview.
  await rfs.selectOption({ label: "Done" });
  await expect(panel.getByRole("button", { name: /^Import \d+ Trello cards$/ })).toBeDisabled();
  await expect(panel.getByText("Options changed since validation. Validate again to import.")).toBeVisible();
  await rfs.selectOption({ label: "In Review" });
  await validate.click();
  await expect(importButton).toBeEnabled();
  await importButton.click();
  await expect(panel.getByRole("status")).toContainText("Trello import complete: 2 tasks imported, 0 duplicates skipped");
  await validate.click();
  await expect(panel.getByRole("status")).toContainText("Ready: 0 new tasks; 2 duplicates skipped");

  const sql = postgres(E2E_DATABASE_URL, { max: 1 });
  let teamId = "";
  try {
    const rows = await sql`select i.*, t.external_id, t.board_id, s.name as status_name, p.name as project_name from peregrine.trello_import_tasks t join peregrine.issues i on i.id = t.issue_id join peregrine.statuses s on s.id = i.status_id join peregrine.projects p on p.id = i.project_id where t.board_id = ${ids.boardId}`;
    expect(rows).toHaveLength(2);
    const first = rows.find(row => row.external_id === ids.first)!;
    teamId = first.team_id;
    expect(first.status_name).toBe("In Progress");
    expect(rows.find(row => row.external_id === ids.second)!.status_name).toBe("In Review");
    expect(first.project_name).toBe(`Trello board ${suffix}`);
    expect(new Date(first.created_at).toISOString()).toBe("2026-04-21T07:05:28.000Z");
    expect(new Date(first.due_date).toISOString().slice(0, 10)).toBe("2026-05-08");
    expect(first.priority).toBe("No Priority");
    expect(first.assignee_ids).toHaveLength(1);
    expect(first.description).toContain("<h2>Rollout</h2><ul><li><p><strong>Bold</strong> step</p></li>");
    const notices = await sql`select * from peregrine.notification_outbox where issue_id = ${first.id}`;
    expect(notices).toHaveLength(0);
    const docs = await sql`select * from peregrine.attachments where issue_id = ${first.id}`;
    expect(docs.map(doc => doc.url)).toEqual(["https://example.sharepoint.com/trello-spec"]);
  } finally { await sql.end(); }

  await page.goto(`/acme/team/${teamId}/issues`);
  await taskRow(page, `Trello first ${suffix}`).click();
  const detail = page.getByRole("dialog", { name: `Trello first ${suffix}` });
  const editor = detail.getByLabel("Task description", { exact: true });
  await expect(editor.getByRole("heading", { name: "Rollout" })).toBeVisible();
  await expect(editor.locator("strong", { hasText: "Bold" })).toBeVisible();
  await expect(editor).toContainText(`Imported from Trello card ${ids.first}`);
  await expect(detail.getByRole("checkbox", { name: "Release: Done item", exact: true })).toBeChecked();
  await expect(detail.getByRole("checkbox", { name: "Release: Open item", exact: true })).not.toBeChecked();
  await expect(detail.getByText("original author: Maya Chen (@maya)", { exact: false })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.reload();
  await taskRow(page, `Trello first ${suffix}`).click();
  await expect(editor.getByRole("heading", { name: "Rollout" })).toBeVisible();
  await expect(detail.getByRole("checkbox", { name: "Release: Done item", exact: true })).toBeChecked();
});

test("Trello import rejects malformed exports before upload", async ({ page }) => {
  await openImportSettings(page);
  const panel = page.getByRole("region", { name: "Trello import" });
  await panel.getByLabel("Trello JSON file").setInputFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from("{\"cards\":") });
  await expect(panel.getByRole("alert")).toContainText("not valid JSON");
  await expect(panel.getByRole("button", { name: "Validate Trello preview" })).toHaveCount(0);
});
