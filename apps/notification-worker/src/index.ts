import { getSql, closeDb } from "@peregrine/database";
import { expandEvent, deliverOne } from "./delivery";
let stopping = false;
process.on("SIGTERM", () => {
  stopping = true;
});
process.on("SIGINT", () => {
  stopping = true;
});
const sql = getSql();
let lastHeartbeat = 0;
async function main() {
  while (!stopping) {
    try {
      if (process.env.PUSH_ENABLED === "true") {
        await expandEvent();
        await deliverOne();
      }
      if (Date.now() - lastHeartbeat > 60000) {
        const [metrics] =
          await sql`select count(*) filter (where state = 'pending')::int as queued,
          extract(epoch from (now() - min(created_at) filter (where state = 'pending')))::int as oldest_seconds from peregrine.notification_outbox`;
        const [deliveries] =
          await sql`select count(*) filter (where state = 'failed')::int as failed,
          count(*) filter (where state in ('pending','receipt','processing'))::int as outstanding,
          coalesce(sum(attempts), 0)::int as attempts from peregrine.push_deliveries`;
        console.log("push_worker_heartbeat", {
          enabled: process.env.PUSH_ENABLED === "true",
          ...metrics,
          ...deliveries,
        });
        await sql`delete from peregrine.mobile_sessions where expires_at < now()`;
        await sql`delete from peregrine.login_limits where resets_at < now() - interval '1 day'`;
        await sql`delete from peregrine.notification_outbox where created_at < now() - interval '7 days'`;
        // Idempotency responses intentionally remain for the lifetime of the account.
        lastHeartbeat = Date.now();
      }
    } catch (error) {
      console.error("push_worker_failure", {
        name: error instanceof Error ? error.name : "UnknownError",
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  await closeDb();
}
main().catch(() => {
  process.exitCode = 1;
});
