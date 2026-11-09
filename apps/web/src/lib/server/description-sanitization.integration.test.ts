import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { closeDb, getDb } from "@peregrine/database";
import { issues, statuses, teamMembers, teams, users, workspaceMembers, workspaces, billingAccounts } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { importClickUp, ImportError } from "./clickup-import";
import { createTaskTx, updateTaskTx, type Transaction } from "./tasks";

const url = process.env.ESTIMATION_TEST_DATABASE_URL;
const rollback = new Error("rollback fixture");

async function fixture(tx: Transaction) {
  const [admin] = await tx
    .insert(users)
    .values({ name: "Description admin", email: `description-${crypto.randomUUID()}@test.invalid` })
    .returning();
  const [workspace] = await tx
    .insert(workspaces)
    .values({ name: "Description test", slug: `description-${crypto.randomUUID()}`, createdBy: admin.id, billingAccountId: (await tx.insert(billingAccounts).values({ ownerId: admin.id }).returning())[0].id })
    .returning();
  await tx.insert(workspaceMembers).values({ workspaceId: workspace.id, userId: admin.id, role: "Admin" });
  const [team] = await tx.insert(teams).values({ workspaceId: workspace.id, name: "Delivery", identifier: "DSC" }).returning();
  await tx.insert(teamMembers).values({ teamId: team.id, userId: admin.id });
  const workflow = await tx
    .insert(statuses)
    .values((["backlog", "started", "completed", "cancelled"] as const).map((type, position) => ({
      teamId: team.id,
      name: type,
      type,
      color: "#888888",
      position,
    })))
    .returning();
  const input = { teamId: team.id, title: "Described task", statusId: workflow[0].id, priority: "Medium" as const };
  return { admin, workspace, team, workflow, input };
}
type Fixture = Awaited<ReturnType<typeof fixture>>;

async function run(test: (tx: Transaction, f: Fixture) => Promise<void>) {
  await getDb()
    .transaction(async (tx) => {
      await test(tx, await fixture(tx));
      throw rollback;
    })
    .catch((error) => {
      if (error !== rollback) throw error;
    });
}

const hostile =
  '<p>Deploy <strong>payments</strong></p><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a><a href="https://ok.example/x">ok</a>';
const cleaned =
  '<p>Deploy <strong>payments</strong></p><span>bad</span><a href="https://ok.example/x" target="_blank" rel="noopener noreferrer nofollow">ok</a>';

async function storedDescription(tx: Transaction, id: string) {
  const [row] = await tx.select({ description: issues.description }).from(issues).where(eq(issues.id, id));
  return row.description;
}

async function matches(tx: Transaction, id: string, term: string) {
  const rows = await tx.execute<{ n: number }>(
    sql`select count(*)::int as n from peregrine.issues where id = ${id} and search_vector @@ websearch_to_tsquery('english', ${term})`,
  );
  return rows[0].n;
}

describe.skipIf(!url)("PostgreSQL rich-text descriptions", () => {
  beforeAll(() => {
    if (!/test|e2e/.test(new URL(url!).pathname)) throw new Error("Description tests require a disposable test database.");
    vi.stubEnv("DATABASE_URL", url!);
  });
  afterAll(async () => {
    if (url) await closeDb();
    vi.unstubAllEnvs();
  });

  it("stores sanitized HTML when a task is created", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.admin.id, { ...f.input, description: hostile });
      expect(await storedDescription(tx, task.id)).toBe(cleaned);
    }));

  it("stores sanitized HTML when a description is updated, so a hostile payload never reaches the database", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.admin.id, f.input);
      await updateTaskTx(tx, f.admin.id, task.id, { description: hostile });
      const stored = await storedDescription(tx, task.id);
      expect(stored).toBe(cleaned);
      expect(stored).not.toMatch(/script|onerror|javascript:/i);
    }));

  it("leaves the description alone when a patch does not include one", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.admin.id, { ...f.input, description: "<p>keep me</p>" });
      await updateTaskTx(tx, f.admin.id, task.id, { title: "Renamed" });
      expect(await storedDescription(tx, task.id)).toBe("<p>keep me</p>");
    }));

  it("rejects input over the cap, and rejects input that only exceeds it after sanitizing", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.admin.id, f.input);
      await expect(updateTaskTx(tx, f.admin.id, task.id, { description: "x".repeat(50001) })).rejects.toMatchObject({ name: "ZodError" });
      // Under the cap as typed, but every link gains target and rel when stored.
      const links = Array.from({ length: 1300 }, (_, index) => `<a href="https://example.com/${index % 10}">x</a>`).join("");
      expect(links.length).toBeLessThanOrEqual(50000);
      await expect(updateTaskTx(tx, f.admin.id, task.id, { description: links })).rejects.toMatchObject({
        status: 400,
        code: "DESCRIPTION_TOO_LONG",
      });
      expect(await storedDescription(tx, task.id)).toBe("");
    }));

  it("indexes visible text for search and ignores markup names", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.admin.id, f.input);
      await updateTaskTx(tx, f.admin.id, task.id, {
        description: '<p>Deploy <strong>payments</strong></p><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>R&amp;D review</p></div></li></ul>',
      });
      for (const term of ["payments", "deploy", "review"]) expect(await matches(tx, task.id, term), term).toBe(1);
      for (const term of ["strong", "li", "taskList", "data-type", "amp"]) expect(await matches(tx, task.id, term), term).toBe(0);
    }));

  it("strips only real tags from the search index, so legacy plain text with angle brackets stays searchable", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.admin.id, f.input);
      // Direct SQL: descriptions written before the rich-text editor were plain text and never went through the sanitizer.
      const set = (description: string) => tx.execute(sql`update peregrine.issues set description = ${description} where id = ${task.id}`);
      // Postgres's own parser already drops tag-shaped tokens such as <String>; what the migration must not do is
      // swallow the words between a lone "<" and a later ">" (the earlier pattern, <[^>]*>, removed "limit ... errors").
      await set("Use List<String> and <b>bold</b> with R&AMP;D and &Eacute; if retries < limit and errors > zero");
      for (const term of ["list", "bold", "retries", "limit", "errors", "zero"]) expect(await matches(tx, task.id, term), term).toBe(1);
      // Entity names are removed regardless of case.
      for (const term of ["amp", "eacute"]) expect(await matches(tx, task.id, term), term).toBe(0);
      // Real tags go: self-closing, with attributes, and closing.
      await set('one<br/>two<hr />three <a href="https://x.example/path" target="_blank">link</a><P CLASS="x">upper</P>');
      for (const term of ["one", "two", "three", "link", "upper"]) expect(await matches(tx, task.id, term), term).toBe(1);
      for (const term of ["br", "hr", "href", "target", "class"]) expect(await matches(tx, task.id, term), term).toBe(0);
    }));

  it("fails the ClickUp import preview, not only the commit, when sanitizing pushes a description over the cap", async () => {
    const db = getDb();
    const f = await db.transaction((tx) => fixture(tx));
    try {
      const request = (description: string) => ({
        teamId: f.team.id,
        csv: `Task ID,Task Name,Status,Task Content\nbig,Big task,backlog,"${description}"`,
        statusMap: { backlog: f.workflow[0].id },
      });
      const urls = Array.from({ length: 700 }, (_, index) => `https://example.com/${index}`).join("\n");
      // Dry run must report the same failure the commit would hit, with the import's own error type.
      const preview = importClickUp(f.admin.id, request(urls), true);
      await expect(preview).rejects.toBeInstanceOf(ImportError);
      await expect(preview).rejects.toThrow(/too long after safe conversion/);
      expect(await db.select().from(issues).where(eq(issues.teamId, f.team.id))).toHaveLength(0);
      // A normal description still previews.
      const ok = await importClickUp(f.admin.id, request("See https://example.com/spec"), true);
      expect(ok.imported).toBe(1);
    } finally {
      await db.transaction(async (tx) => {
        await tx.delete(statuses).where(eq(statuses.teamId, f.team.id));
        await tx.delete(teamMembers).where(eq(teamMembers.teamId, f.team.id));
        await tx.delete(teams).where(eq(teams.id, f.team.id));
        await tx.delete(workspaceMembers).where(eq(workspaceMembers.workspaceId, f.workspace.id));
        await tx.delete(workspaces).where(eq(workspaces.id, f.workspace.id));
        await tx.delete(users).where(eq(users.id, f.admin.id));
      });
    }
  });
});
