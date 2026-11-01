import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { describe, expect, it } from "vitest";

const testUrl = process.env.ESTIMATION_TEST_DATABASE_URL;

describe.skipIf(!testUrl)("manual story-point migration recovery", () => {
  it("rejects partial installation, preserves data, records the exact migration, and lets Drizzle continue", async () => {
    const url = new URL(testUrl!);
    if (!/test|e2e/.test(url.pathname))
      throw new Error("Use a disposable test database.");
    const name = "estimation_recovery_test_" + crypto.randomUUID().replaceAll("-", "");
    const admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
    let db: ReturnType<typeof postgres> | undefined;
    try {
      await admin.unsafe(`CREATE DATABASE "${name}"`);
      url.pathname = "/" + name;
      db = postgres(url.toString(), { max: 1, onnotice: () => {} });
      const directory = new URL("../../../../../packages/database/migrations/", import.meta.url);
      const recovery = readFileSync(new URL("../../../../../scripts/sql/reconcile-0016-story-points.sql", import.meta.url), "utf8");
      const journal = JSON.parse(readFileSync(new URL("meta/_journal.json", directory), "utf8")) as {
        entries: { idx: number; tag: string; when: number }[];
      };
      const source = (tag: string) => readFileSync(new URL(tag + ".sql", directory), "utf8");
      const hash = (sql: string) => createHash("sha256").update(sql).digest("hex");
      for (const entry of journal.entries.filter((entry) => entry.idx < 16))
        for (const statement of source(entry.tag).split("--> statement-breakpoint"))
          if (statement.trim()) await db.unsafe(statement);

      await db.unsafe("CREATE SCHEMA drizzle; CREATE TABLE drizzle.__drizzle_migrations (id serial PRIMARY KEY, hash text NOT NULL, created_at bigint)");
      const previous = journal.entries.find((entry) => entry.idx === 15)!;
      const target = journal.entries.find((entry) => entry.idx === 16)!;
      await db`insert into drizzle.__drizzle_migrations(hash,created_at) values(${hash(source(previous.tag))},${previous.when})`;
      const [person] = await db`insert into peregrine.users(name,email) values('Existing','recovery@test.invalid') returning id`;
      const [workspace] = await db`insert into peregrine.workspaces(name,slug,created_by) values('Existing','existing',${person.id}) returning id`;
      await db`insert into peregrine.workspace_members(workspace_id,user_id,role) values(${workspace.id},${person.id},'Admin')`;
      const [team] = await db`insert into peregrine.teams(name,identifier,workspace_id) values('Existing','EX',${workspace.id}) returning id`;
      await db`insert into peregrine.team_members(team_id,user_id,role) values(${team.id},${person.id},'Admin')`;
      const [status] = await db`insert into peregrine.statuses(team_id,name,type,color,position) values(${team.id},'Ready','backlog','#888888',0) returning id`;
      await db`insert into peregrine.issues(team_id,identifier,sequence_number,title,status_id,created_by) values(${team.id},'EX-1',1,'Preserved task',${status.id},${person.id})`;

      await expect(db.unsafe(recovery)).rejects.toThrow("Missing or mismatched column");
      const migration = source(target.tag);
      // Simulate a manual installation that skipped the history backfill.
      for (const statement of migration.split("--> statement-breakpoint"))
        if (statement.trim() && !statement.includes("'estimation_baseline'"))
          await db.unsafe(statement);
      await expect(db.unsafe(recovery)).rejects.toThrow("Task estimation history is incomplete");
      await db`select peregrine.record_issue_snapshot(to_jsonb(i),'estimation_baseline') from peregrine.issues i`;

      await db.unsafe("DROP TRIGGER estimation_job_role ON peregrine.workspace_members");
      await expect(db.unsafe(recovery)).rejects.toThrow("Missing or mismatched trigger");
      await db.unsafe("CREATE TRIGGER estimation_job_role AFTER INSERT OR UPDATE OR DELETE ON peregrine.workspace_members FOR EACH ROW EXECUTE FUNCTION peregrine.track_estimation_configuration()");

      await db.unsafe("ALTER TABLE peregrine.issues DROP CONSTRAINT task_points_nonnegative; ALTER TABLE peregrine.issues ADD CONSTRAINT task_points_nonnegative CHECK (story_points >= -1)");
      await expect(db.unsafe(recovery)).rejects.toThrow("Missing or mismatched constraint");
      await db.unsafe("ALTER TABLE peregrine.issues DROP CONSTRAINT task_points_nonnegative; ALTER TABLE peregrine.issues ADD CONSTRAINT task_points_nonnegative CHECK (story_points IS NULL OR story_points >= 0)");

      await db.unsafe("CREATE OR REPLACE FUNCTION peregrine.valid_point_allocations(points integer, allocations jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$BEGIN RETURN true; END$$");
      await expect(db.unsafe(recovery)).rejects.toThrow("Missing or mismatched function");
      const allocationFunction = migration.match(/CREATE FUNCTION peregrine\.valid_point_allocations[\s\S]*?END \$\$;/)![0];
      await db.unsafe(allocationFunction.replace("CREATE FUNCTION", "CREATE OR REPLACE FUNCTION"));

      await db`update drizzle.__drizzle_migrations set hash='unexpected'`;
      await expect(db.unsafe(recovery)).rejects.toThrow("Expected migration 0015");
      await db`update drizzle.__drizzle_migrations set hash=${hash(source(previous.tag))}`;
      expect(await db`select * from drizzle.__drizzle_migrations`).toHaveLength(1);

      const snapshot = async () => ({
        tasks: await db!`select *, created_at::text as created_at from peregrine.issues order by id`,
        events: await db!`select *, occurred_at::text as occurred_at from peregrine.reporting_events order by id`,
        members: await db!`select * from peregrine.workspace_members order by user_id`,
        teamMembers: await db!`select * from peregrine.team_members order by user_id`,
        capacities: await db!`select * from peregrine.sprint_capacities`,
      });
      const before = await snapshot();
      await db.unsafe(recovery);
      await db.unsafe(recovery); // Idempotent when the correct row already exists.
      const records = await db`select hash,created_at::text as timestamp from drizzle.__drizzle_migrations order by created_at`;
      expect(records).toHaveLength(2);
      expect(records[1]).toEqual({ hash: hash(migration), timestamp: String(target.when) });
      // Real Drizzle must skip the manually installed objects, without conflicts.
      await migrate(drizzle(db), { migrationsFolder: directory.pathname });
      expect(await db`select * from drizzle.__drizzle_migrations`).toHaveLength(1 + journal.entries.filter(entry => entry.idx > 15).length);
      const after = await snapshot();
      expect(after.tasks).toMatchObject(before.tasks);
      expect(after.events.slice(0, before.events.length)).toEqual(before.events);
      expect(after.members).toEqual(before.members);
      expect(after.teamMembers).toEqual(before.teamMembers);
    } finally {
      if (db) await db.end();
      await admin.unsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.end();
    }
  });
});
