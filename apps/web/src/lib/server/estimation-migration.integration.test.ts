import { describe, expect, it } from "vitest";
import postgres from "postgres";
import { readFileSync } from "node:fs";

const testUrl = process.env.ESTIMATION_TEST_DATABASE_URL;

describe.skipIf(!testUrl)("story-point migration compatibility", () => {
  it("upgrades populated databases without rewriting task-count history or inferring estimates and roles", async () => {
    const url = new URL(testUrl!);
    if (!/test|e2e/.test(url.pathname))
      throw new Error("Use a disposable test database.");
    const name =
      "estimation_upgrade_test_" + crypto.randomUUID().replaceAll("-", "");
    const admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
    let db: ReturnType<typeof postgres> | undefined;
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
      const migrate = async (tag: string) => {
        for (const statement of readFileSync(
          new URL(tag + ".sql", directory),
          "utf8",
        ).split("--> statement-breakpoint"))
          if (statement.trim()) await db!.unsafe(statement);
      };
      for (const entry of journal.entries.filter((entry) => entry.idx < 16))
        await migrate(entry.tag);
      const [person] =
        await db`insert into peregrine.users(name,email) values('Existing','upgrade@test.invalid') returning id`;
      const [workspace] =
        await db`insert into peregrine.workspaces(name,slug,created_by) values('Existing','existing',${person.id}) returning id`;
      await db`insert into peregrine.workspace_members(workspace_id,user_id,role) values(${workspace.id},${person.id},'Admin')`;
      const [team] =
        await db`insert into peregrine.teams(name,identifier,workspace_id) values('Existing','EX',${workspace.id}) returning id`;
      await db`insert into peregrine.team_members(team_id,user_id,role) values(${team.id},${person.id},'Admin')`;
      const [status] =
        await db`insert into peregrine.statuses(team_id,name,type,color,position) values(${team.id},'Ready','backlog','#888888',0) returning id`;
      const [task] =
        await db`insert into peregrine.issues(team_id,identifier,sequence_number,title,status_id,created_by) values(${team.id},'EX-1',1,'Existing task',${status.id},${person.id}) returning id`;
      const [cycle] =
        await db`insert into peregrine.cycles(team_id,name,starts_at,ends_at) values(${team.id},'Existing sprint','2026-11-01','2026-11-14') returning id`;
      await db`insert into peregrine.cycle_issues(cycle_id,issue_id) values(${cycle.id},${task.id})`;
      const before =
        await db`select id::text,data,kind,occurred_at from peregrine.reporting_events order by id`;
      await migrate(journal.entries.find((entry) => entry.idx === 16)!.tag);
      expect(
        await db`select title,story_points,story_point_allocations from peregrine.issues where id=${task.id}`,
      ).toEqual([
        {
          title: "Existing task",
          story_points: null,
          story_point_allocations: {},
        },
      ]);
      expect(
        await db`select role,job_role from peregrine.workspace_members`,
      ).toEqual([{ role: "Admin", job_role: null }]);
      expect(
        await db`select default_sprint_capacity from peregrine.team_members`,
      ).toEqual([{ default_sprint_capacity: null }]);
      expect(await db`select * from peregrine.sprint_capacities`).toHaveLength(
        0,
      );
      expect(await db`select * from peregrine.cycle_issues`).toHaveLength(1);
      const after =
        await db`select id::text,data,kind,occurred_at from peregrine.reporting_events order by id`;
      expect(after.slice(0, before.length)).toEqual(before);
      expect(after.at(-1)?.data).toMatchObject({
        storyPoints: null,
        storyPointAllocations: {},
        cycleIds: [cycle.id],
      });
      expect(
        before.every((event) => !Object.hasOwn(event.data, "storyPoints")),
      ).toBe(true);
    } finally {
      if (db) await db.end();
      await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.end();
    }
  });
});
