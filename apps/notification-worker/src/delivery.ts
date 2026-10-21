import { getSql } from "@peregrine/database";
import { z } from "zod";
import { notificationBody, permanentPushError, retryDelay } from "./policy";
const resultSchema = z.object({
  status: z.enum(["ok", "error"]),
  id: z.string().optional(),
  details: z.object({ error: z.string().optional() }).optional(),
});
const sql = getSql();
async function expo(path: string, body: unknown) {
  const response = await fetch(`https://exp.host/--/api/v2/push/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(process.env.EXPO_ACCESS_TOKEN
        ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` }
        : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Expo HTTP ${response.status}`);
  return await response.json();
}
export async function expandEvent() {
  return sql.begin(async (tx) => {
    const [event] =
      await tx`select id, user_id from peregrine.notification_outbox where state = 'pending' order by created_at for update skip locked limit 1`;
    if (!event) return false;
    await tx`insert into peregrine.push_deliveries (event_id, device_id)
      select ${event.id}, d.id from peregrine.mobile_devices d join peregrine.mobile_sessions s on s.id = d.session_id
      where d.user_id = ${event.user_id} and d.enabled and s.expires_at > now()
      on conflict do nothing`;
    await tx`update peregrine.notification_outbox set state = 'expanded' where id = ${event.id}`;
    return true;
  });
}
export async function deliverOne() {
  const [job] = await sql`
    update peregrine.push_deliveries set state = 'processing', available_at = now() + interval '60 seconds', attempts = attempts + 1
    where id = (select id from peregrine.push_deliveries where state in ('pending', 'receipt', 'processing') and available_at <= now()
      order by available_at for update skip locked limit 1) returning *`;
  if (!job) return false;
  try {
    const [recipient] = await sql`
      select d.token, e.issue_id, e.kind, e.created_at from peregrine.mobile_devices d
      join peregrine.mobile_sessions s on s.id = d.session_id
      join peregrine.notification_outbox e on e.id = ${job.event_id} and e.user_id = d.user_id
      join peregrine.issues i on i.id = e.issue_id
      join peregrine.teams t on t.id = i.team_id
      join peregrine.workspace_members m on m.workspace_id = t.workspace_id and m.user_id = d.user_id
      left join peregrine.notification_preferences p on p.user_id = d.user_id
      where d.id = ${job.device_id} and d.enabled and s.expires_at > now()
        and e.created_at > now() - interval '24 hours'
        and case when e.kind = 'assignment' then coalesce(p.assignments, true) else coalesce(p.mentions, true) end`;
    if (!recipient) {
      await sql`update peregrine.push_deliveries set state = 'skipped' where id = ${job.id}`;
      return true;
    }
    let result: z.infer<typeof resultSchema>;
    if (job.ticket_id) {
      const response = await expo("getReceipts", { ids: [job.ticket_id] });
      if (!response.data?.[job.ticket_id]) throw new Error("Receipt pending");
      result = resultSchema.parse(response.data[job.ticket_id]);
    } else {
      const response = await expo("send", {
        to: recipient.token,
        title: "Peregrine",
        body: notificationBody(recipient.kind),
        data: { taskId: recipient.issue_id, eventId: job.event_id },
        channelId: "tasks",
        sound: "default",
        ttl: 3600,
      });
      result = resultSchema.parse(
        Array.isArray(response.data) ? response.data[0] : response.data,
      );
    }
    if (result.status === "error") {
      const code = result.details?.error;
      if (code === "DeviceNotRegistered")
        await sql`update peregrine.mobile_devices set enabled = false where id = ${job.device_id}`;
      if (permanentPushError(code)) {
        await sql`update peregrine.push_deliveries set state = 'failed' where id = ${job.id}`;
        return true;
      }
      // Receipt errors require a new send attempt, not another receipt lookup.
      await sql`update peregrine.push_deliveries set ticket_id = null where id = ${job.id}`;
      throw new Error(code ?? "Push provider error");
    }
    if (job.ticket_id) {
      await sql`update peregrine.push_deliveries set state = 'delivered' where id = ${job.id}`;
    } else {
      if (!result.id) throw new Error("Push ticket missing");
      await sql`update peregrine.push_deliveries set state = 'receipt', ticket_id = ${result.id}, available_at = now() + interval '15 minutes' where id = ${job.id}`;
    }
  } catch (error) {
    const state = job.attempts >= 30 ? "failed" : "pending";
    await sql`update peregrine.push_deliveries set state = ${state}, available_at = now() + ${retryDelay(job.attempts)} * interval '1 second' where id = ${job.id}`;
    await sql`update peregrine.notification_outbox set last_error = ${error instanceof Error ? error.message.slice(0, 100) : "Delivery failure"} where id = ${job.event_id}`;
    console.error("push_delivery_retry", {
      deliveryId: job.id,
      attempts: job.attempts,
      state,
    });
  }
  return true;
}
