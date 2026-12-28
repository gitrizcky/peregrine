// Extra E2E data layered on top of the regular seed: enough tasks, projects, and cycles to exercise
// grouping, long titles, progress, and cycle planning. Run only against the dedicated E2E database.
import { closeDb, getDb } from "../../packages/database/src/client";
import { cycleIssues, cycles, issues, labels, orders, projects, statuses, teams, users, vouchers, workspaces } from "../../packages/database/src/schema";
import { eq } from "drizzle-orm";
import { LONG_TITLE } from "./env";


async function main() {
  const db = getDb();
  const [team] = await db.select().from(teams).where(eq(teams.identifier, "ENG")).limit(1);
  // Seeded users have already "seen" the product tour so it doesn't cover workspace tests.
  await db.update(users).set({ tourCompletedAt: new Date() });
  await db.insert(vouchers).values([{ code: "HEMAT20", percentOff: 20 }, { code: "SKALA50", percentOff: 50, plans: ["skala"] }]);
  const people = await db.select().from(users);
  const teamStatuses = await db.select().from(statuses).where(eq(statuses.teamId, team.id));
  const teamLabels = await db.select().from(labels).where(eq(labels.teamId, team.id));
  const [maya] = people.filter((user) => user.email === "maya@example.com");
  const nolan = people.find((user) => user.email === "nolan@example.com")!;
  const sari = people.find((user) => user.email === "sari@example.com")!;
  const status = (name: string) => teamStatuses.find((candidate) => candidate.name === name)!.id;
  const label = (name: string) => teamLabels.find((candidate) => candidate.name === name)!.id;

  const [mobile, billing] = await db
    .insert(projects)
    .values([
      {
        teamId: team.id,
        name: "Mobile onboarding",
        description: "Shorten the first-run flow on phones and make invites work from the share sheet.",
        status: "In Progress",
        leadId: sari.id,
        targetDate: "2026-11-14",
      },
      {
        teamId: team.id,
        name: "Billing migration",
        description: "Move invoices to the new provider without interrupting renewals.",
        status: "Planned",
        leadId: nolan.id,
        targetDate: "2026-12-05",
      },
    ])
    .returning();

  const fixtures = [
    { n: 30, title: "Draft onboarding checklist copy", status: "Done", priority: "Low", assignee: sari, project: mobile, labels: ["Polish"], due: "2026-10-12" },
    { n: 31, title: "Support invite links from the iOS share sheet", status: "In Progress", priority: "High", assignee: sari, project: mobile, labels: ["Growth"], due: "2026-10-28" },
    { n: 32, title: "Fix avatar cropping on Android tablets", status: "In Review", priority: "Medium", assignee: nolan, project: mobile, labels: ["Bug"], due: null },
    { n: 33, title: "Map legacy invoice states to the new provider", status: "Ready", priority: "High", assignee: nolan, project: billing, labels: ["Platform"], due: "2026-11-20" },
    { n: 34, title: "Add retry queue for failed renewal webhooks", status: "Backlog", priority: "Urgent", assignee: maya, project: billing, labels: ["Platform", "Bug"], due: "2026-11-02" },
    { n: 35, title: LONG_TITLE, status: "In Progress", priority: "Medium", assignee: maya, project: null, labels: ["Bug", "Platform", "Polish"], due: "2026-10-30" },
    { n: 36, title: "Tidy empty states across settings", status: "Backlog", priority: "No Priority", assignee: null, project: null, labels: [], due: null },
    { n: 37, title: "Measure board drag latency on large teams", status: "Done", priority: "Medium", assignee: maya, project: null, labels: ["Platform"], due: "2026-10-09" },
  ] as const;

  const created = await db
    .insert(issues)
    .values(
      fixtures.map((fixture) => ({
        teamId: team.id,
        identifier: `ENG-${fixture.n}`,
        sequenceNumber: fixture.n,
        title: fixture.title,
        description: "",
        statusId: status(fixture.status),
        priority: fixture.priority,
        assigneeId: fixture.assignee?.id ?? null,
        assigneeIds: fixture.assignee ? [fixture.assignee.id] : [],
        projectId: fixture.project?.id ?? null,
        labelIds: fixture.labels.map(label),
        dueDate: fixture.due,
        createdBy: maya.id,
      })),
    )
    .returning();

  const [cycle] = await db.select().from(cycles).where(eq(cycles.teamId, team.id)).limit(1);
  await db.insert(cycles).values({ teamId: team.id, name: "Sprint 2", startsAt: "2026-11-03", endsAt: "2026-11-17" });
  await db.insert(cycleIssues).values(
    created.filter((issue) => [31, 32, 35, 37].includes(issue.sequenceNumber)).map((issue) => ({ cycleId: cycle.id, issueId: issue.id })),
  );

  // A full E2E run grows Acme past Gratis's 8 members (invitations, imports), and invites are limited to the plan.
  // Put it on the largest plan, so only billing.spec.ts exercises plan limits.
  // The year is nearly over, so checkout is inside the 30-day renewal window.
  const paidAt = new Date(Date.now() - 345 * 24 * 60 * 60 * 1000);
  const [{ billingAccountId }] = await db.select({ billingAccountId: workspaces.billingAccountId }).from(workspaces).where(eq(workspaces.id, team.workspaceId));
  await db.insert(orders).values({
    orderNumber: "KK-20260101-SEEDED", billingAccountId, workspaceId: team.workspaceId, userId: maya.id, plan: "50-plus", billingPeriod: "tahunan",
    memberLimit: 100, amount: 14_990_000, status: "paid", paidAt, expiresAt: paidAt,
  });
}

main()
  .then(() => closeDb())
  .catch(async (error) => {
    console.error(error);
    await closeDb();
    process.exit(1);
  });
