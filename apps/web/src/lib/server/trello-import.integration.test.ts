import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const injected = vi.hoisted(() => ({ failRecalculation: false }));
vi.mock("./scheduling", async (original) => {
  const actual = await original<typeof import("./scheduling")>();
  return {
    ...actual,
    // Runs after every row of the batch is written, so a failure here proves the whole batch rolls back.
    recalculateProjects: async (...args: Parameters<typeof actual.recalculateProjects>) => {
      if (injected.failRecalculation) throw new Error("injected failure");
      return actual.recalculateProjects(...args);
    },
  };
});
import { closeDb, getDb } from "@peregrine/database";
import { billingAccounts, checklistItems, comments, cycles, issues, labels, projects, statuses, teamMembers, teams, trelloImportTasks, users, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { and, eq, inArray } from "drizzle-orm";
import { importTrello, TrelloImportError } from "./trello-import";
import { board, BOARD_ID, card, LIST_HOLD_A, LIST_HOLD_B, LIST_TODO, tid } from "../import/trello-fixture";

const url = process.env.ESTIMATION_TEST_DATABASE_URL;

async function fixture(options: { classification?: boolean } = {}) {
  const db = getDb();
  return db.transaction(async tx => {
    const make = (name: string) => tx.insert(users).values({ name, email: `trello-${crypto.randomUUID()}@test.invalid` }).returning().then(rows => rows[0]);
    const admin = await make("Trello admin"), member = await make("Maya Chen"), outsider = await make("Outsider");
    const [account] = await tx.insert(billingAccounts).values({ ownerId: admin.id }).returning();
    const [workspace] = await tx.insert(workspaces).values({ name: "Trello test", slug: `trello-${crypto.randomUUID()}`, createdBy: admin.id, billingAccountId: account.id, classificationActivatedAt: options.classification ? new Date() : null }).returning();
    await tx.insert(workspaceMembers).values([{ workspaceId: workspace.id, userId: admin.id, role: "Admin" }, { workspaceId: workspace.id, userId: member.id, role: "Member" }]);
    const makeTeam = async (identifier: string) => {
      const [team] = await tx.insert(teams).values({ workspaceId: workspace.id, name: `Team ${identifier}`, identifier }).returning();
      await tx.insert(teamMembers).values([{ teamId: team.id, userId: admin.id }, { teamId: team.id, userId: member.id }]);
      const workflow = await tx.insert(statuses).values((["backlog", "started", "completed", "cancelled"] as const).map((type, position) => ({ teamId: team.id, name: type === "started" ? "To Do" : type, type, color: "#888888", position }))).returning();
      return { team, workflow };
    };
    const one = await makeTeam("TRA"), two = await makeTeam("TRB");
    return { admin, member, outsider, workspace, one, two };
  });
}
type Fixture = Awaited<ReturnType<typeof fixture>>;
const created: Fixture[] = [];

function sample() {
  const first = tid(), second = tid(), archived = tid();
  const data = board({
    cards: [
      card(first, LIST_TODO, { name: "First card", desc: "## Goal\n\n- **Ship** it", idMembers: ["m00000000000000000000001"], idLabels: ["a00000000000000000000001", "a00000000000000000000002", "a00000000000000000000003"], start: "2026-05-01T01:00:00.000Z", due: "2026-05-08T16:30:00.000Z", attachments: [{ name: "Spec", url: "https://contoso.sharepoint.com/spec", isMalicious: false }, { name: "file.pdf", url: "https://trello.com/1/cards/x/attachments/y/download/file.pdf", isUpload: true, isMalicious: false }] }),
      card(second, LIST_HOLD_B, { name: "Second card" }),
      card(archived, LIST_HOLD_A, { name: "Archived card", closed: true }),
    ],
    checklists: [{ id: tid("k"), idCard: first, idBoard: BOARD_ID, name: "Release", pos: 1, checkItems: [{ id: tid("i"), name: "done", state: "complete", pos: 1 }, { id: tid("i"), name: "open", state: "incomplete", pos: 2 }] }],
    actions: [
      { id: tid("a"), type: "commentCard", date: "2026-05-02T03:00:00.000Z", idMemberCreator: "m00000000000000000000001", memberCreator: { fullName: "Maya Chen", username: "mayachen" }, data: { text: "Looks good", card: { id: first } } },
      { id: tid("a"), type: "createCard", date: "2026-04-21T07:05:28.000Z", data: { card: { id: first } } },
    ],
  });
  return { text: JSON.stringify(data), first, second, archived };
}
function request(f: Fixture, extra: Record<string, unknown> = {}, which: "one" | "two" = "one") {
  const { team, workflow } = f[which];
  return {
    teamId: team.id, project: { mode: "board" }, sprintId: "", timezone: "Asia/Jakarta", includeArchived: false, omitInvalidDates: false,
    listMap: { [LIST_TODO]: { statusId: workflow.find(s => s.name === "To Do")!.id }, [LIST_HOLD_B]: { name: "Paused", type: "backlog" } },
    memberMap: { m00000000000000000000001: f.member.id },
    ...extra,
  };
}
async function counts(teamId: string) {
  const db = getDb();
  const tasks = await db.select({ id: issues.id }).from(issues).where(eq(issues.teamId, teamId));
  const ids = tasks.map(t => t.id);
  return {
    tasks: tasks.length,
    statuses: (await db.select().from(statuses).where(eq(statuses.teamId, teamId))).length,
    labels: (await db.select().from(labels).where(eq(labels.teamId, teamId))).length,
    projects: (await db.select().from(projects).where(eq(projects.teamId, teamId))).length,
    mappings: (await db.select().from(trelloImportTasks).where(eq(trelloImportTasks.teamId, teamId))).length,
    comments: ids.length ? (await db.select().from(comments).where(inArray(comments.issueId, ids))).length : 0,
  };
}

describe.skipIf(!url)("PostgreSQL Trello import", () => {
  beforeAll(() => {
    if (!/test|e2e/.test(new URL(url!).pathname)) throw new Error("Trello import tests require a disposable test database.");
  });
  afterAll(async () => {
    const db = getDb();
    for (const f of created) {
      for (const { team } of [f.one, f.two]) {
        await db.transaction(async tx => {
          await tx.delete(issues).where(eq(issues.teamId, team.id));
          await tx.delete(teams).where(eq(teams.id, team.id));
        }).catch(() => {});
      }
    }
    await closeDb();
  });
  const setup = async (options?: { classification?: boolean }) => { const f = await fixture(options); created.push(f); return f; };

  it("validates without writing, then imports everything in one batch", async () => {
    const f = await setup();
    const { text, first } = sample();
    const before = await counts(f.one.team.id);
    const preview = await importTrello(f.admin.id, text, request(f), true);
    expect(preview).toMatchObject({ imported: 2, skipped: 0, excluded: 1, comments: 1, checklists: 2, documents: 1, attachments: 1, project: { name: "Synthetic board", create: true }, statusesToCreate: ["Paused"], labelsToCreate: ["Trello green", "Urgent"] });
    expect(await counts(f.one.team.id)).toEqual(before);

    const result = await importTrello(f.admin.id, text, request(f), false);
    expect(result.imported).toBe(2);
    const after = await counts(f.one.team.id);
    expect(after).toMatchObject({ tasks: 2, statuses: before.statuses + 1, labels: 2, projects: 1, mappings: 2, comments: 1 });
    const db = getDb();
    const [mapping] = await db.select().from(trelloImportTasks).where(and(eq(trelloImportTasks.teamId, f.one.team.id), eq(trelloImportTasks.externalId, first)));
    expect(mapping.boardId).toBe(BOARD_ID);
    const [task] = await db.select().from(issues).where(eq(issues.id, mapping.issueId!));
    expect(task).toMatchObject({ priority: "No Priority", parentId: null, plannedStart: "2026-05-01", dueDate: "2026-05-08", workType: null });
    expect(task.createdAt.toISOString()).toBe("2026-04-21T07:05:28.000Z");
    expect(task.assigneeIds).toEqual([f.member.id]);
    expect(task.labelIds).toHaveLength(2);
    expect(task.description).toContain("<h2>Goal</h2><ul><li><p><strong>Ship</strong> it</p></li></ul><hr />");
    expect(task.description).toContain(`Imported from Trello card ${first}`);
    expect(task.description).toContain("file.pdf</a>");
    const items = await db.select().from(checklistItems).where(eq(checklistItems.issueId, task.id));
    expect(items.sort((a, b) => a.position - b.position).map(i => [i.text, i.checked])).toEqual([["Release: done", true], ["Release: open", false]]);
    const [comment] = await db.select().from(comments).where(eq(comments.issueId, task.id));
    expect(comment.userId).toBe(f.admin.id);
    expect(comment.body).toContain("original author: Maya Chen (@mayachen)");
    expect(comment.createdAt.toISOString()).toBe("2026-05-02T03:00:00.000Z");
  });

  it("allows only administrators", async () => {
    const f = await setup();
    await expect(importTrello(f.member.id, sample().text, request(f), true)).rejects.toThrow(/Only administrators/);
    await expect(importTrello(f.outsider.id, sample().text, request(f), false)).rejects.toBeInstanceOf(TrelloImportError);
  });

  it("rejects references to another team or non-members", async () => {
    const f = await setup();
    const { text } = sample();
    const otherStatus = f.two.workflow[0].id;
    await expect(importTrello(f.admin.id, text, request(f, { listMap: { [LIST_TODO]: { statusId: otherStatus }, [LIST_HOLD_B]: { statusId: otherStatus } } }), true)).rejects.toThrow(/does not belong to this team/);
    await expect(importTrello(f.admin.id, text, request(f, { memberMap: { m00000000000000000000001: f.outsider.id } }), true)).rejects.toThrow(/members of the destination team/);
    const [project] = await getDb().insert(projects).values({ teamId: f.two.team.id, name: "Elsewhere", leadId: f.admin.id }).returning();
    await expect(importTrello(f.admin.id, text, request(f, { project: { mode: "existing", projectId: project.id } }), true)).rejects.toThrow(/project does not belong/);
    const [sprint] = await getDb().insert(cycles).values({ teamId: f.two.team.id, name: "S", startsAt: "2026-01-01", endsAt: "2026-01-14" }).returning();
    await expect(importTrello(f.admin.id, text, request(f, { sprintId: sprint.id }), true)).rejects.toThrow(/sprint does not belong/);
    await expect(importTrello(f.admin.id, text, request(f, { listMap: { [LIST_TODO]: { statusId: f.one.workflow[0].id } } }), true)).rejects.toThrow(/Choose a status for the Trello list “On Hold”/);
    await expect(importTrello(f.admin.id, text, request(f, { listMap: { [LIST_TODO]: { statusId: f.one.workflow[0].id }, [LIST_HOLD_B]: { name: "to do", type: "started" } } }), true)).rejects.toThrow(/already exists/);
    expect((await counts(f.one.team.id)).tasks).toBe(0);
  });

  it("requires choosing among ambiguous board-name projects", async () => {
    const f = await setup();
    await getDb().insert(projects).values([{ teamId: f.one.team.id, name: "Synthetic board", leadId: f.admin.id }, { teamId: f.one.team.id, name: "synthetic BOARD", leadId: f.admin.id }]);
    await expect(importTrello(f.admin.id, sample().text, request(f), true)).rejects.toThrow(/Several projects/);
  });

  it("uses normal task classification when it is active", async () => {
    const f = await setup({ classification: true });
    await importTrello(f.admin.id, sample().text, request(f), false);
    const tasks = await getDb().select().from(issues).where(eq(issues.teamId, f.one.team.id));
    expect(tasks.map(t => [t.workType, t.parentId])).toEqual([["task", null], ["task", null]]);
  });

  it("rolls back the complete batch when the import fails", async () => {
    const f = await setup();
    const before = await counts(f.one.team.id);
    injected.failRecalculation = true;
    try {
      await expect(importTrello(f.admin.id, sample().text, request(f), false)).rejects.toThrow("injected failure");
    } finally { injected.failRecalculation = false; }
    expect(await counts(f.one.team.id)).toEqual(before);
  });

  it("skips concurrent retries and deleted tasks, and imports the same board into another team", async () => {
    const f = await setup();
    const { text, first } = sample();
    const results = await Promise.all([importTrello(f.admin.id, text, request(f), false), importTrello(f.admin.id, text, request(f), false)]);
    expect(results.map(r => r.imported).sort()).toEqual([0, 2]);
    expect((await counts(f.one.team.id)).tasks).toBe(2);
    const db = getDb();
    const [mapping] = await db.select().from(trelloImportTasks).where(and(eq(trelloImportTasks.teamId, f.one.team.id), eq(trelloImportTasks.externalId, first)));
    await db.delete(issues).where(eq(issues.id, mapping.issueId!));
    const [tombstone] = await db.select().from(trelloImportTasks).where(eq(trelloImportTasks.id, mapping.id));
    expect(tombstone.issueId).toBeNull();
    const retry = await importTrello(f.admin.id, text, request(f), true);
    expect(retry).toMatchObject({ imported: 0, skipped: 2 });
    expect(retry.duplicates).toContain(first);
    const other = await importTrello(f.admin.id, text, request(f, {}, "two"), false);
    expect(other.imported).toBe(2);
  });

  it("imports archived cards only when asked, with explicit list mapping", async () => {
    const f = await setup();
    const { text, archived } = sample();
    await expect(importTrello(f.admin.id, text, request(f, { includeArchived: true }), true)).rejects.toThrow(/Choose a status for the Trello list “On Hold”/);
    const withArchived = request(f, { includeArchived: true });
    (withArchived.listMap as Record<string, unknown>)[LIST_HOLD_A] = { statusId: f.one.workflow[3].id };
    expect((await importTrello(f.admin.id, text, withArchived, false)).imported).toBe(3);
    const [mapping] = await getDb().select().from(trelloImportTasks).where(eq(trelloImportTasks.externalId, archived));
    const [task] = await getDb().select().from(issues).where(eq(issues.id, mapping.issueId!));
    expect(task.description).toContain("Archived in Trello");
  });

  it("rejects descriptions over the limit after adding import details, without truncating", async () => {
    const f = await setup();
    const data = board({ cards: [card(tid(), LIST_TODO, { desc: "y".repeat(49_950) })] });
    await expect(importTrello(f.admin.id, JSON.stringify(data), request(f), true)).rejects.toThrow(/limit is 50,000/);
  });
});
