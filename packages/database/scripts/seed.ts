import { closeDb, getDb } from "../src/client";
import { emailColumns } from "../src/email-crypto";
import {
  billingAccounts,
  comments,
  cycles,
  issues,
  labels,
  projects,
  statuses,
  teamMembers,
  teams,
  users,
  workspaceMembers,
  workspaces,
} from "../src/schema";
import { config } from "dotenv";
import { and, eq } from "drizzle-orm";
import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";

config({ path: ".env.local" });
config();

const scrypt = promisify(scryptCallback);

const defaultStatuses = [
  { name: "Backlog", color: "#8b8d98", type: "backlog" as const, position: 0 },
  { name: "Ready", color: "#6e8ffb", type: "backlog" as const, position: 1 },
  { name: "In Progress", color: "#f2b84b", type: "started" as const, position: 2 },
  { name: "In Review", color: "#b66dff", type: "started" as const, position: 3 },
  { name: "Done", color: "#4fc88a", type: "completed" as const, position: 4 },
  { name: "Cancelled", color: "#f56f6f", type: "cancelled" as const, position: 5 },
];

const defaultLabels = [
  { name: "Platform", color: "#6e8ffb" },
  { name: "Bug", color: "#f56f6f" },
  { name: "Polish", color: "#4fc88a" },
  { name: "Growth", color: "#f2b84b" },
];

async function main() {
  const db = getDb();
  const passwordHash = await hashPassword("password123");

  const [user] = await upsertUser("maya@example.com", "Maya Chen", passwordHash);
  const [nolan] = await upsertUser("nolan@example.com", "Nolan Price", null);
  const [sari] = await upsertUser("sari@example.com", "Sari Wibowo", null);
  // Reuse the owner's billing account so reseeding does not create a new one each run.
  const [existingAccount] = await db.select({ id: billingAccounts.id }).from(billingAccounts).where(eq(billingAccounts.ownerId, user.id)).limit(1);
  const billingAccountId = existingAccount?.id ?? (await db.insert(billingAccounts).values({ ownerId: user.id }).returning())[0].id;
  const [workspace] = await db
    .insert(workspaces)
    .values({ name: "Acme Product", slug: "acme", createdBy: user.id, billingAccountId })
    .onConflictDoUpdate({
      target: workspaces.slug,
      set: { name: "Acme Product" },
    })
    .returning();

  await db
    .insert(workspaceMembers)
    .values([
      { workspaceId: workspace.id, userId: user.id, role: "Admin" },
      { workspaceId: workspace.id, userId: nolan.id, role: "Member" },
      { workspaceId: workspace.id, userId: sari.id, role: "Member" },
    ])
    .onConflictDoNothing();

  const team = await ensureTeam(workspace.id, user.id);
  await db
    .insert(teamMembers)
    .values([
      { teamId: team.id, userId: nolan.id, role: "Member" },
      { teamId: team.id, userId: sari.id, role: "Member" },
    ])
    .onConflictDoNothing();
  const statusRows = await ensureStatuses(team.id);
  const labelRows = await ensureLabels(team.id);
  await ensureCycle(team.id);
  const project = await ensureProject(team.id, user.id);
  const createdIssues = await ensureIssues(team.id, user.id, project.id, statusRows, labelRows);

  for (const issue of createdIssues) {
    await db
      .insert(comments)
      .values({
        issueId: issue.id,
        userId: user.id,
        linearId: `seed-${issue.identifier}`,
        body: "Seeded comment for local persistence verification.",
      })
      .onConflictDoUpdate({
        target: comments.linearId,
        set: { body: "Seeded comment for local persistence verification." },
      });
  }

  await db
    .update(teams)
    .set({ nextIssueNumber: 48 })
    .where(eq(teams.id, team.id));

  console.log("Seed complete: maya@example.com / password123");
}

async function upsertUser(email: string, name: string, passwordHash: string | null) {
  const avatarUrl = initials(name);

  return getDb()
    .insert(users)
    .values({ ...emailColumns(email), name, passwordHash, avatarUrl, timezone: "Asia/Jakarta", emailVerifiedAt: new Date() })
    .onConflictDoUpdate({
      target: users.emailHash,
      set: { name, passwordHash, avatarUrl, emailVerifiedAt: new Date() },
    })
    .returning();
}

async function ensureTeam(workspaceId: string, userId: string) {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(teams)
    .where(and(eq(teams.workspaceId, workspaceId), eq(teams.identifier, "ENG")))
    .limit(1);

  const [team] = existing
    ? [existing]
    : await db
        .insert(teams)
        .values({ workspaceId, name: "Engineering", identifier: "ENG", nextIssueNumber: 48 })
        .returning();

  await db.insert(teamMembers).values({ teamId: team.id, userId, role: "Admin" }).onConflictDoNothing();

  return team;
}

async function ensureStatuses(teamId: string) {
  const db = getDb();
  const existing = await db.select().from(statuses).where(eq(statuses.teamId, teamId));

  if (existing.length) {
    return existing;
  }

  return db.insert(statuses).values(defaultStatuses.map((status) => ({ ...status, teamId }))).returning();
}

async function ensureLabels(teamId: string) {
  const db = getDb();
  const existing = await db.select().from(labels).where(eq(labels.teamId, teamId));

  if (existing.length) {
    return existing;
  }

  return db.insert(labels).values(defaultLabels.map((label) => ({ ...label, teamId }))).returning();
}

async function ensureCycle(teamId: string) {
  const db = getDb();
  const [existing] = await db.select().from(cycles).where(eq(cycles.teamId, teamId)).limit(1);

  if (existing) {
    return existing;
  }

  const now = new Date();
  const endsAt = new Date(now);
  endsAt.setDate(endsAt.getDate() + 14);

  const [cycle] = await db
    .insert(cycles)
    .values({
      teamId,
      name: "Sprint 1",
      startsAt: now.toISOString().slice(0, 10),
      endsAt: endsAt.toISOString().slice(0, 10),
    })
    .returning();

  return cycle;
}

async function ensureProject(teamId: string, leadId: string) {
  const db = getDb();
  const [existing] = await db.select().from(projects).where(eq(projects.teamId, teamId)).limit(1);

  if (existing) {
    return existing;
  }

  const [project] = await db
    .insert(projects)
    .values({
      teamId,
      name: "Command Center",
      description: "Unify quick actions, search, and team switching in one keyboard-first surface.",
      status: "In Progress",
      leadId,
      targetDate: "2026-05-22",
    })
    .returning();

  return project;
}

async function ensureIssues(
  teamId: string,
  userId: string,
  projectId: string,
  statusRows: Array<typeof statuses.$inferSelect>,
  labelRows: Array<typeof labels.$inferSelect>,
) {
  const db = getDb();
  const existing = await db.select().from(issues).where(eq(issues.teamId, teamId));

  if (existing.length) {
    return existing;
  }

  const statusByName = new Map(statusRows.map((status) => [status.name, status]));
  const labelByName = new Map(labelRows.map((label) => [label.name, label]));
  const rows = [
    {
      identifier: "ENG-42",
      sequenceNumber: 42,
      title: "Build command palette navigation model",
      description: "Index tasks, projects, saved filters, and team routes.",
      statusId: statusByName.get("In Progress")?.id,
      priority: "Urgent" as const,
      labelIds: [labelByName.get("Platform")?.id].filter(Boolean) as string[],
    },
    {
      identifier: "ENG-43",
      sequenceNumber: 43,
      title: "Persist filter state in shareable URLs",
      description: "Filters should round-trip through query params.",
      statusId: statusByName.get("Ready")?.id,
      priority: "High" as const,
      labelIds: [labelByName.get("Growth")?.id].filter(Boolean) as string[],
    },
    {
      identifier: "ENG-44",
      sequenceNumber: 44,
      title: "Add optimistic status changes to board cards",
      description: "Dragging a card should update locally first.",
      statusId: statusByName.get("In Review")?.id,
      priority: "Medium" as const,
      labelIds: [labelByName.get("Polish")?.id].filter(Boolean) as string[],
    },
  ];

  return db
    .insert(issues)
    .values(
      rows.map((issue) => ({
        ...issue,
        teamId,
        projectId,
        statusId: issue.statusId ?? statusRows[0].id,
        assigneeId: userId,
        createdBy: userId,
      })),
    )
    .returning();
}

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = (await scrypt(password, salt, 64)) as Buffer;

  return `${salt}:${derivedKey.toString("hex")}`;
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
