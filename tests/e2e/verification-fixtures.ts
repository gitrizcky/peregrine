import { createHash, randomBytes } from "node:crypto";
import postgres from "postgres";
import { E2E_DATABASE_URL, MAYA } from "./env";

/** Uses the dedicated test database and never sends email. */
export async function pendingRegistration(state: "active" | "expired" | "unsent" = "active") {
  const sql = postgres(E2E_DATABASE_URL, { max: 1 });
  const email = `verify-${randomBytes(8).toString("hex")}@example.com`;
  const token = randomBytes(32).toString("base64url");
  try {
    const [user] = await sql`insert into peregrine.users (email, name, password_hash)
      select ${email}, 'Verification Guest', password_hash from peregrine.users where email=${MAYA.email} returning id`;
    const [team] = await sql`select t.id, t.workspace_id from peregrine.teams t join peregrine.workspaces w on w.id=t.workspace_id where w.slug='acme' limit 1`;
    await sql`insert into peregrine.workspace_members (workspace_id, user_id) values (${team.workspace_id},${user.id})`;
    await sql`insert into peregrine.team_members (team_id,user_id) values (${team.id},${user.id})`;
    await sql`insert into peregrine.email_verifications (user_id,token_hash,expires_at,sent_at)
      values (${user.id},${createHash("sha256").update(token).digest("base64url")},
      ${new Date(Date.now() + (state === "expired" ? -1000 : 86400_000))},${state === "unsent" ? null : new Date()})`;
    return { id: user.id as string, email, token, path: `/verify-email?token=${token}` };
  } finally { await sql.end(); }
}

