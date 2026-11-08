import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { closeDb, getDb } from "@peregrine/database";
import { cycles, issues, labels, projects, statuses, teamMembers, teams, users, workspaceMembers } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { findWorkflowTemplate } from "../workflow/templates";
import { workspaceTemplates } from "../workspace-templates";
import { createStarterWorkspace, listUserWorkspaces, workspaceHomePath } from "./workspaces";

const testUrl = process.env.WORKSPACES_TEST_DATABASE_URL;
describe.skipIf(!testUrl)("creating and opening workspaces with PostgreSQL", () => {
  let admin: ReturnType<typeof postgres>;
  let sql: ReturnType<typeof postgres>;
  let databaseName: string;

  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!/test|e2e/i.test(url.pathname)) throw new Error("Use a dedicated test database.");
    databaseName = `workspaces_test_${randomBytes(8).toString("hex")}`;
    admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
    url.pathname = `/${databaseName}`;
    sql = postgres(url.toString(), { max: 5, onnotice: () => {} });
    vi.stubEnv("DATABASE_URL", url.toString());
    const directory = new URL("../../../../../packages/database/migrations/", import.meta.url);
    const journal = JSON.parse(readFileSync(new URL("meta/_journal.json", directory), "utf8")) as {
      entries: { idx: number; tag: string }[];
    };
    for (const entry of journal.entries) {
      const source = readFileSync(new URL(`${entry.tag}.sql`, directory), "utf8");
      for (const statement of source.split("--> statement-breakpoint")) {
        if (statement.trim()) await sql.unsafe(statement);
      }
    }
  }, 60_000);
  afterAll(async () => {
    await closeDb();
    if (sql) await sql.end();
    if (admin) {
      if (databaseName) await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
      await admin.end();
    }
    vi.unstubAllEnvs();
  });

  async function person(name: string) {
    const [user] = await getDb().insert(users).values({ email: `${randomBytes(6).toString("hex")}@example.com`, name }).returning();
    return user;
  }

  it("gives an invited person their own starter workspace alongside existing ones", async () => {
    const db = getDb();
    const owner = await person("Owner");
    const guest = await person("Guest");
    const shared = await db.transaction((tx) => createStarterWorkspace(tx, owner, { name: "Acme", slugBase: "Acme Inc" }));
    await db.insert(workspaceMembers).values({ workspaceId: shared.workspace.id, userId: guest.id });

    const own = await db.transaction((tx) => createStarterWorkspace(tx, guest, { name: "Guest's Lab", slugBase: "Guest's Lab" }));
    expect(own.workspace.slug).toMatch(/^guest-s-lab-[0-9a-f]{6}$/);
    expect(await db.select().from(teamMembers).where(eq(teamMembers.teamId, own.team.id))).toEqual([
      expect.objectContaining({ userId: guest.id, role: "Admin" }),
    ]);
    expect((await db.select().from(statuses).where(eq(statuses.teamId, own.team.id))).length).toBeGreaterThan(0);
    expect((await db.select().from(labels).where(eq(labels.teamId, own.team.id))).length).toBeGreaterThan(0);
    expect(await db.select().from(cycles).where(eq(cycles.teamId, own.team.id))).toHaveLength(1);

    expect(await listUserWorkspaces(guest.id)).toEqual([
      { slug: shared.workspace.slug, name: "Acme", role: "Member" },
      { slug: own.workspace.slug, name: "Guest's Lab", role: "Admin" },
    ]);
    expect(await workspaceHomePath(own.workspace.slug, guest.id)).toBe(`/${own.workspace.slug}/team/${own.team.id}/issues`);
  });

  it("opens settings for a workspace without teams", async () => {
    const db = getDb();
    const owner = await person("Owner");
    const { workspace, team } = await db.transaction((tx) => createStarterWorkspace(tx, owner, { name: "Empty", slugBase: "Empty" }));
    await db.delete(teams).where(eq(teams.id, team.id));
    expect(await workspaceHomePath(workspace.slug, owner.id)).toBe(`/${workspace.slug}/settings#teams`);
  });

  it.each(workspaceTemplates.map((template) => [template.id, template] as const))("builds the %s template with example work", async (templateId, template) => {
    const db = getDb();
    const owner = await person("Owner");
    const { team, cycle } = await db.transaction((tx) =>
      createStarterWorkspace(tx, owner, { name: "T", slugBase: "t", templateId, includeExamples: true }),
    );
    expect(team.name).toBe(template.team.name);
    expect(team.identifier).toBe(template.team.identifier);
    expect(Boolean(cycle)).toBe(template.sprint);
    const rows = await db.select().from(statuses).where(eq(statuses.teamId, team.id)).orderBy(statuses.position);
    expect(rows.map((status) => status.name)).toEqual(findWorkflowTemplate(template.workflowTemplateId)!.statuses.map((status) => status.name));
    expect((await db.select().from(labels).where(eq(labels.teamId, team.id))).map((l) => l.name)).toContain("Example");
    const created = await db.select().from(issues).where(eq(issues.teamId, team.id));
    expect(created).toHaveLength(template.projects.flatMap((project) => project.tasks).length);
    expect(created.every((issue) => issue.identifier.startsWith(`${template.team.identifier}-`) && issue.labelIds.length > 1)).toBe(true);
    expect(await db.select().from(projects).where(eq(projects.teamId, team.id))).toHaveLength(template.projects.length);
  });

  it("creates no example work unless asked", async () => {
    const db = getDb();
    const owner = await person("Owner");
    const { team } = await db.transaction((tx) => createStarterWorkspace(tx, owner, { name: "Plain", slugBase: "plain", templateId: "sales" }));
    expect(await db.select().from(issues).where(eq(issues.teamId, team.id))).toHaveLength(0);
    expect((await db.select().from(labels).where(eq(labels.teamId, team.id))).map((l) => l.name)).not.toContain("Example");
  });
});
