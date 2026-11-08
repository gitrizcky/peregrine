import { createHash, randomBytes } from "node:crypto";
import postgres from "postgres";
import { E2E_DATABASE_URL, MAYA } from "./env";
import { emailHash, encryptEmail } from "../../packages/database/src/email-crypto";

/** Uses the dedicated test database and never sends email. */
export async function pendingRegistration(state: "active" | "expired" | "unsent" = "active") {
  const sql = postgres(E2E_DATABASE_URL, { max: 1 });
  const email = `verify-${randomBytes(8).toString("hex")}@example.com`;
  const token = randomBytes(32).toString("base64url");
  try {
    const [user] = await sql`insert into peregrine.users (email, email_hash, name, password_hash)
      select ${encryptEmail(email)}, ${emailHash(email)}, 'Verification Guest', password_hash from peregrine.users where email_hash=${emailHash(MAYA.email)} returning id`;
    const [team] = await sql`select t.id, t.workspace_id from peregrine.teams t join peregrine.workspaces w on w.id=t.workspace_id where w.slug='acme' limit 1`;
    await sql`insert into peregrine.workspace_members (workspace_id, user_id) values (${team.workspace_id},${user.id})`;
    await sql`insert into peregrine.team_members (team_id,user_id) values (${team.id},${user.id})`;
    await sql`insert into peregrine.email_verifications (user_id,token_hash,expires_at,sent_at)
      values (${user.id},${createHash("sha256").update(token).digest("base64url")},
      ${new Date(Date.now() + (state === "expired" ? -1000 : 86400_000))},${state === "unsent" ? null : new Date()})`;
    return { id: user.id as string, email, token, path: `/verify-email?token=${token}` };
  } finally { await sql.end(); }
}

/**
 * seed-fixtures.ts marks only the users that exist at seed time as having seen the product tour. A user
 * created during a test (for example by accepting an invitation) would otherwise get the tour overlay,
 * which covers the controls the test clicks.
 */
export async function markTourCompleted(email: string) {
  const sql = postgres(E2E_DATABASE_URL, { max: 1 });
  try { await sql`update peregrine.users set tour_completed_at = now() where email_hash = ${emailHash(email)}`; }
  finally { await sql.end(); }
}

/** Verified, empty workspace for UI-state tests; registration/email delivery is tested separately. */
export async function verifiedEmptyWorkspace() {
  const sql = postgres(E2E_DATABASE_URL, { max: 1 });
  const key = randomBytes(8).toString("hex");
  const email = `empty-${key}@example.com`;
  try {
    await sql.begin(async tx => {
      const [user] = await tx`insert into peregrine.users(email,email_hash,name,password_hash,email_verified_at,tour_completed_at)
        select ${encryptEmail(email)}, ${emailHash(email)}, 'Empty Tester', password_hash, now(), now() from peregrine.users where email_hash=${emailHash(MAYA.email)} returning id`;
      const [workspace] = await tx`insert into peregrine.workspaces(name,slug,created_by)
        values('Empty workspace',${"empty-" + key},${user.id}) returning id`;
      await tx`insert into peregrine.workspace_members(workspace_id,user_id,role) values(${workspace.id},${user.id},'Admin')`;
      const [team] = await tx`insert into peregrine.teams(workspace_id,name,identifier) values(${workspace.id},'Engineering','ENG') returning id`;
      await tx`insert into peregrine.team_members(team_id,user_id,role) values(${team.id},${user.id},'Admin')`;
      await tx`insert into peregrine.statuses(team_id,name,color,type,position) values(${team.id},'Backlog','#888888','backlog',0)`;
    });
    return { email, password: MAYA.password };
  } finally { await sql.end(); }
}

