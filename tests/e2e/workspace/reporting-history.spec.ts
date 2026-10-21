import { test, expect } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL } from "../env";
test("database history is transactional, skips no-ops, and preserves status and membership history", async () => {
  const db = postgres(E2E_DATABASE_URL, { max: 1 });
  const rollback = new Error("rollback fixture");
  try {
    await db.begin(async (tx) => {
      const [team] = await tx`select * from peregrine.teams limit 1`;
      const [user] = await tx`select id from peregrine.users limit 1`;
      const [status] =
        await tx`insert into peregrine.statuses (team_id,name,color,type,position) values (${team.id},'History test','#888888','backlog',99) returning id`;
      const [done] =
        await tx`insert into peregrine.statuses (team_id,name,color,type,position) values (${team.id},'History done','#888888','completed',100) returning id`;
      const [task] =
        await tx`insert into peregrine.issues (team_id,identifier,sequence_number,title,status_id,created_by) values (${team.id},${"HISTORY-" + Date.now()},9901,'Audit test',${status.id},${user.id}) returning id`;
      const records = () =>
        tx`select * from peregrine.reporting_events where entity_id=${task.id} order by occurred_at,id`;
      expect(await records()).toHaveLength(1);
      await tx`update peregrine.issues set title=title where id=${task.id}`;
      expect(await records()).toHaveLength(1);
      await tx`update peregrine.statuses set type='completed' where id=${status.id}`;
      expect((await records()).at(-1)!.data.completedAt).toBeNull();
      expect((await records()).at(-1)!.kind).toBe("reclassified");
      await tx`update peregrine.statuses set type='started' where id=${status.id}`;
      expect((await records()).at(-1)!.data.currentStartedAt).toBeNull();
      const [cycle] =
        await tx`insert into peregrine.cycles(team_id,name,starts_at,ends_at) values (${team.id},'Audit cycle','2026-01-01','2026-01-31') returning id`;
      await tx`insert into peregrine.cycle_issues(cycle_id,issue_id) values (${cycle.id},${task.id})`;
      await tx`update peregrine.issues set status_id=${done.id} where id=${task.id}`;
      const completion = (await records()).at(-1)!.data;
      expect(completion.completedAt).toBeTruthy();
      expect(completion.completionCycleIds).toEqual([cycle.id]);
      await tx`update peregrine.issues set status_id=${status.id} where id=${task.id}`;
      expect((await records()).at(-1)!.data.completedAt).toBeNull();
      expect((await records()).at(-1)!.data.currentStartedAt).toBeTruthy();
      await tx`delete from peregrine.cycle_issues where issue_id=${task.id}`;
      expect((await records()).at(-1)!.data.cycleIds).toEqual([]);
      await tx`delete from peregrine.issues where id=${task.id}`;
      expect((await records()).at(-1)!.data.deleted).toBe(true);
      await tx`update peregrine.cycles set ends_at='2026-02-01' where id=${cycle.id}`;
      const [schedule] =
        await tx`select kind from peregrine.reporting_events where entity_id=${cycle.id} order by occurred_at desc,id desc limit 1`;
      expect(schedule.kind).toBe("schedule");
      const [existing] =
        await tx`insert into peregrine.issues(team_id,identifier,sequence_number,title,status_id,created_by) values (${team.id},${"BASELINE-" + Date.now()},9902,'Existing completed task',${done.id},${user.id}) returning *`;
      await tx`delete from peregrine.reporting_events where entity_id=${existing.id}`;
      await tx`select peregrine.record_issue_snapshot(to_jsonb(i),'baseline') from peregrine.issues i where id=${existing.id}`;
      const [baseline] =
        await tx`select data from peregrine.reporting_events where entity_id=${existing.id}`;
      expect(baseline.data.completedAt).toBeNull();
      await tx
        .savepoint(async (save) => {
          await expect(
            save`update peregrine.issues set planned_start='2026-02-01',due_date='2026-01-01' where id=${existing.id}`,
          ).rejects.toThrow();
          throw new Error("rollback invalid dates");
        })
        .catch((error) => {
          expect(error.message).toBe("rollback invalid dates");
        });
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    await db.end();
  }
});
