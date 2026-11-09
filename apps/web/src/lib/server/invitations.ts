import { randomBytes } from "node:crypto";
import { getDb } from "@peregrine/database";
import { emailColumns, emailHash } from "@peregrine/database/email-crypto";
import { emailVerifications, teamInvitations, teamMembers, teams, users, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { and, countDistinct, desc, eq, gt, inArray, isNotNull, isNull, ne, notInArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { hashPassword, hashSessionToken, requireUser, verifyPassword } from "./auth";
import { invitationEmailConfig, sendInvitationEmail } from "./invitation-email";
import { accountMemberCount, lockAccountMembers, readOnlyMessage, workspaceLimits, workspaceWritable } from "./billing-account";

export class InvitationError extends Error {}

/** Shown to the inviting admin ("admin") or to the person accepting ("invitee") when the plan has no free seat. */
const fullMessage = (planName: string, limit: number, reader: "admin" | "invitee") =>
  `This workspace is on the ${planName} plan (up to ${limit} members across its billing account's workspaces). ${reader === "admin" ? "Upgrade" : "Ask a workspace admin to upgrade"} in Settings → Plan & billing to add more people.`;

const inviteSchema = z.object({
  teamId: z.uuid(),
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  role: z.enum(["Admin", "Member"]).default("Member"),
});
const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

function activeInvitation(token: string) {
  return and(
    eq(teamInvitations.tokenHash, hashSessionToken(token)),
    gt(teamInvitations.expiresAt, new Date()),
    isNull(teamInvitations.acceptedAt),
    isNotNull(teamInvitations.sentAt),
  );
}

/** The team, if the actor administers it directly or through its workspace; otherwise undefined. */
async function administeredTeam(actorId: string, teamId: string) {
  const [team] = await getDb().select({ id: teams.id, name: teams.name, workspaceId: teams.workspaceId })
    .from(teams)
    .innerJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, teams.workspaceId), eq(workspaceMembers.userId, actorId)))
    .leftJoin(teamMembers, and(eq(teamMembers.teamId, teams.id), eq(teamMembers.userId, actorId)))
    .where(and(eq(teams.id, teamId), or(eq(workspaceMembers.role, "Admin"), eq(teamMembers.role, "Admin"))))
    .limit(1);
  return team;
}

export type InvitationStatus = "pending" | "not_sent" | "accepted" | "expired";

/** Recent invitations for a team, or null when the actor cannot manage them. */
export async function listTeamInvitations(teamId: unknown) {
  const actor = await requireUser();
  const id = z.uuid().safeParse(teamId);
  if (!id.success || !(await administeredTeam(actor.id, id.data))) return null;
  const rows = await getDb().select({
    id: teamInvitations.id, name: teamInvitations.name, email: teamInvitations.email, role: teamInvitations.role,
    createdAt: teamInvitations.createdAt, expiresAt: teamInvitations.expiresAt, sentAt: teamInvitations.sentAt, acceptedAt: teamInvitations.acceptedAt,
  }).from(teamInvitations).where(eq(teamInvitations.teamId, id.data)).orderBy(desc(teamInvitations.createdAt)).limit(50);
  const now = new Date();
  return rows.map(({ sentAt, acceptedAt, ...row }) => ({
    ...row,
    acceptedAt,
    // Unsent rows still count as open (e.g. team moves), so they stay visible and expirable.
    status: (acceptedAt ? "accepted" : row.expiresAt <= now ? "expired" : sentAt ? "pending" : "not_sent") as InvitationStatus,
  }));
}

/** Ends an open invitation now; its link stops working and it no longer holds a seat. */
export async function expireTeamInvitation(invitationId: unknown) {
  const actor = await requireUser();
  const id = z.uuid().safeParse(invitationId);
  if (!id.success) return { error: "This invitation could not be found." };
  const db = getDb();
  const [invitation] = await db.select({ teamId: teamInvitations.teamId }).from(teamInvitations).where(eq(teamInvitations.id, id.data));
  if (!invitation || !(await administeredTeam(actor.id, invitation.teamId))) return { error: "Only team or workspace administrators can expire invitations." };
  const now = new Date();
  // Acceptance locks the row, so this waits for it and then skips an invitation that was just accepted.
  const [expired] = await db.update(teamInvitations).set({ expiresAt: now })
    .where(and(eq(teamInvitations.id, id.data), isNull(teamInvitations.acceptedAt), gt(teamInvitations.expiresAt, now)))
    .returning({ id: teamInvitations.id });
  if (!expired) return { error: "This invitation was already accepted or has expired. Reload the list." };
  return { success: true as const };
}

export async function inviteToTeam(input: unknown) {
  const actor = await requireUser();
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return { error: "Enter a valid name, email address, and role." };
  const values = parsed.data;
  const db = getDb();
  const team = await administeredTeam(actor.id, values.teamId);
  if (!team) return { error: "Only team or workspace administrators can invite people." };

  if (!(await workspaceWritable(team.workspaceId))) return { error: readOnlyMessage };

  // Seats are counted across the billing account: unique members of any of its workspaces plus people with an
  // invitation still open. Anyone already in one of the account's workspaces takes no new seat.
  // Compared by blind index: encrypted emails differ on every write, so they can be neither matched nor de-duplicated.
  const invitedHash = emailHash(values.email);
  const { accountId, limit, planName } = await workspaceLimits(team.workspaceId);
  const accountWorkspaceIds = db.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.billingAccountId, accountId));
  const members = db.select({ emailHash: users.emailHash }).from(workspaceMembers).innerJoin(users, eq(users.id, workspaceMembers.userId))
    .where(and(inArray(workspaceMembers.workspaceId, accountWorkspaceIds), isNotNull(users.emailHash)));
  const [memberCount, [alreadyMember], [{ pending }]] = await Promise.all([
    accountMemberCount(accountId),
    db.select({ id: users.id }).from(workspaceMembers).innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(and(inArray(workspaceMembers.workspaceId, accountWorkspaceIds), eq(users.emailHash, invitedHash))).limit(1),
    db.select({ pending: countDistinct(teamInvitations.emailHash) }).from(teamInvitations).innerJoin(teams, eq(teams.id, teamInvitations.teamId))
      .where(and(inArray(teams.workspaceId, accountWorkspaceIds), gt(teamInvitations.expiresAt, new Date()), isNull(teamInvitations.acceptedAt), isNotNull(teamInvitations.sentAt),
        ne(teamInvitations.emailHash, invitedHash), notInArray(teamInvitations.emailHash, members))),
  ]);
  if (!alreadyMember && memberCount + pending + 1 > limit) return { error: fullMessage(planName, limit, "admin") };

  // Validate configuration before creating any invitation or account.
  try { invitationEmailConfig(); } catch (error) {
    return { error: error instanceof Error ? error.message : "Email invitations are not configured." };
  }
  const token = randomBytes(32).toString("base64url");
  const [invitation] = await db.insert(teamInvitations).values({
    ...values,
    ...emailColumns(values.email),
    invitedBy: actor.id,
    tokenHash: hashSessionToken(token),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  }).returning({ id: teamInvitations.id });
  try {
    await sendInvitationEmail({ ...values, teamName: team.name, inviterName: actor.name, token });
  } catch (error) {
    await db.delete(teamInvitations).where(eq(teamInvitations.id, invitation.id));
    return { error: error instanceof Error ? error.message : "The invitation email could not be sent." };
  }
  await db.update(teamInvitations).set({ sentAt: new Date() }).where(eq(teamInvitations.id, invitation.id));
  return { success: true as const };
}

export async function getInvitation(token: string) {
  if (!tokenSchema.safeParse(token).success) return null;
  const [invitation] = await getDb().select({
    name: teamInvitations.name, email: teamInvitations.email, teamName: teams.name,
  }).from(teamInvitations).innerJoin(teams, eq(teams.id, teamInvitations.teamId))
    .where(activeInvitation(token)).limit(1);
  return invitation ?? null;
}

export async function acceptInvitation(token: string, password: string) {
  if (!tokenSchema.safeParse(token).success) throw new InvitationError("This invitation is invalid or has expired. Ask for a new invitation.");
  if (password.length < 8 || password.length > 1024) throw new InvitationError("Use a password between 8 and 1024 characters.");
  return getDb().transaction(async (tx) => {
    // Lock the invitation so concurrent submissions cannot redeem it twice.
    const [invitation] = await tx.select().from(teamInvitations).where(activeInvitation(token)).limit(1).for("update");
    if (!invitation) throw new InvitationError("This invitation is invalid, has expired, or has already been accepted. Ask for a new invitation.");
    const [team] = await tx.select({ id: teams.id, workspaceId: teams.workspaceId, slug: workspaces.slug })
      .from(teams).innerJoin(workspaces, eq(workspaces.id, teams.workspaceId))
      .where(eq(teams.id, invitation.teamId)).limit(1);
    if (!team) throw new InvitationError("This team no longer exists.");

    await tx.insert(users).values({ ...emailColumns(invitation.email), name: invitation.name })
      .onConflictDoNothing({ target: users.emailHash });
    // Also lock the account: invitations to different teams may target the same email.
    const [user] = await tx.select().from(users).where(eq(users.emailHash, emailHash(invitation.email))).limit(1).for("update");
    if (user.passwordHash) {
      if (!(await verifyPassword(password, user.passwordHash))) {
        throw new InvitationError("This email already has an account. Enter its existing password to accept the invitation.");
      }
    } else {
      await tx.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, user.id));
    }
    // Possession of a delivered invitation proves ownership of its email address.
    if (!user.emailVerifiedAt) {
      await tx.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, user.id));
      await tx.delete(emailVerifications).where(eq(emailVerifications.userId, user.id));
    }
    // Seats are pooled per billing account, so lock the account first (concurrent acceptances in any of its
    // workspaces cannot both take the last seat), then the workspace, as member removal and team moves do.
    const { accountId, limit, planName } = await workspaceLimits(team.workspaceId, tx);
    await lockAccountMembers(tx, accountId);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"members:" + team.workspaceId}, 0))`);
    if (!(await workspaceWritable(team.workspaceId, tx))) throw new InvitationError("This workspace is read-only on its current plan. Ask a workspace admin to upgrade, then accept the invitation again.");
    const [member] = await tx.select({ userId: workspaceMembers.userId }).from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(and(eq(workspaces.billingAccountId, accountId), eq(workspaceMembers.userId, user.id))).limit(1);
    if (!member && (await accountMemberCount(accountId, tx)) >= limit) throw new InvitationError(fullMessage(planName, limit, "invitee"));
    await tx.insert(workspaceMembers).values({ workspaceId: team.workspaceId, userId: user.id, role: "Member" }).onConflictDoNothing();
    // Inviting an existing member never changes their current role.
    await tx.insert(teamMembers).values({ teamId: team.id, userId: user.id, role: invitation.role }).onConflictDoNothing();
    await tx.update(teamInvitations).set({ acceptedAt: new Date() }).where(eq(teamInvitations.id, invitation.id));
    return { userId: user.id, path: `/${team.slug}/team/${team.id}/issues` };
  });
}
