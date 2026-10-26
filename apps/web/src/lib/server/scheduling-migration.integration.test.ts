import { describe, it, expect } from "vitest";
import postgres from "postgres";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const testUrl = process.env.SCHEDULE_TEST_DATABASE_URL;
describe.skipIf(!testUrl)("scheduling migration compatibility", () => {
  it("upgrades populated 0011 projects without scheduling or changing their dates", async () => {
    const url = new URL(testUrl!);
    if (!/test|e2e/.test(url.pathname)) throw new Error("Use a test database.");
    const name =
      "schedule_upgrade_test_" + crypto.randomUUID().replaceAll("-", "");
    const admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
    let db: ReturnType<typeof postgres> | null = null;
    try {
      await admin.unsafe(`CREATE DATABASE "${name}"`);
      url.pathname = "/" + name;
      db = postgres(url.toString(), { max: 1, onnotice: () => {} });
      const directory = new URL(
        "../../../../../packages/database/migrations/",
        import.meta.url,
      );
      const journal = JSON.parse(
        readFileSync(new URL("meta/_journal.json", directory), "utf8"),
      ) as { entries: { idx: number; tag: string }[] };
      async function migrate(tag: string) {
        const source = readFileSync(
          fileURLToPath(new URL(tag + ".sql", directory)),
          "utf8",
        );
        for (const statement of source.split("--> statement-breakpoint"))
          if (statement.trim()) await db!.unsafe(statement);
      }
      for (const entry of journal.entries.filter((e) => e.idx < 12))
        await migrate(entry.tag);
      const [user] =
        await db`insert into peregrine.users(email,name) values('upgrade@test.invalid','Upgrade') returning id`;
      const [workspace] =
        await db`insert into peregrine.workspaces(name,slug,created_by) values('Upgrade','upgrade',${user.id}) returning id`;
      const [team] =
        await db`insert into peregrine.teams(workspace_id,name,identifier) values(${workspace.id},'Team','UP') returning id`;
      const [status] =
        await db`insert into peregrine.statuses(team_id,name,color,type,position) values(${team.id},'Todo','#888888','backlog',0) returning id`;
      const [project] =
        await db`insert into peregrine.projects(team_id,name,lead_id,planned_start,target_date) values(${team.id},'Existing project',${user.id},'2026-08-01','2026-12-01') returning id`;
      const [task] =
        await db`insert into peregrine.issues(team_id,project_id,identifier,sequence_number,title,description,status_id,planned_start,due_date,created_by) values(${team.id},${project.id},'UP-1',1,'Existing task','Original description',${status.id},'2026-08-03','2026-08-07',${user.id}) returning id`;
      await migrate(journal.entries.find((e) => e.idx === 12)!.tag);
      const [saved] =
        await db`select planned_start::text,target_date::text,schedule_calendar,schedule_revision from peregrine.projects where id=${project.id}`;
      expect(saved).toEqual({
        planned_start: "2026-08-01",
        target_date: "2026-12-01",
        schedule_calendar: null,
        schedule_revision: 0,
      });
      const [savedTask] =
        await db`select title,description,planned_start::text,due_date::text from peregrine.issues where id=${task.id}`;
      expect(savedTask).toEqual({
        title: "Existing task",
        description: "Original description",
        planned_start: "2026-08-03",
        due_date: "2026-08-07",
      });
      expect(await db`select * from peregrine.task_schedules`).toHaveLength(0);
      await db`update peregrine.issues set title='Changed task' where id=${task.id}`;
      const [revision] =
        await db`select schedule_revision from peregrine.projects where id=${project.id}`;
      expect(revision.schedule_revision).toBe(1);
    } finally {
      if (db) await db.end();
      await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.end();
    }
  });
});
