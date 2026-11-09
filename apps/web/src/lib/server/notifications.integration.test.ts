import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { closeDb, getDb } from "@peregrine/database";
import {
  billingAccounts,
  notificationPreferences,
  statuses,
  teamMembers,
  teams,
  userNotifications,
  users,
  workspaceMembers,
  workspaces,
} from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { commentTx, createTaskTx, updateTaskTx, type Transaction } from "./tasks";

const url = process.env.ESTIMATION_TEST_DATABASE_URL;
const rollback = new Error("rollback fixture");

async function fixture(tx: Transaction) {
  const [actor, member] = await tx
    .insert(users)
    .values([
      { name: "Actor", email: `actor-${crypto.randomUUID()}@test.invalid` },
      { name: "Member", email: `member-${crypto.randomUUID()}@test.invalid` },
    ])
    .returning();
  const [billing] = await tx.insert(billingAccounts).values({ ownerId: actor.id }).returning();
  const [workspace] = await tx
    .insert(workspaces)
    .values({ name: "Notify test", slug: `notify-${crypto.randomUUID()}`, createdBy: actor.id, billingAccountId: billing.id })
    .returning();
  await tx.insert(workspaceMembers).values([
    { workspaceId: workspace.id, userId: actor.id, role: "Admin" },
    { workspaceId: workspace.id, userId: member.id, role: "Member" },
  ]);
  const [team] = await tx.insert(teams).values({ workspaceId: workspace.id, name: "Delivery", identifier: "NTF" }).returning();
  await tx.insert(teamMembers).values([{ teamId: team.id, userId: actor.id }, { teamId: team.id, userId: member.id }]);
  const workflow = await tx
    .insert(statuses)
    .values((["backlog", "started", "completed"] as const).map((type, position) => ({ teamId: team.id, name: type, type, color: "#888888", position })))
    .returning();
  const input = { teamId: team.id, title: "Notified task", statusId: workflow[0].id, priority: "Medium" as const };
  return { actor, member, team, workflow, input };
}
type Fixture = Awaited<ReturnType<typeof fixture>>;

async function run(test: (tx: Transaction, f: Fixture) => Promise<void>) {
  await getDb()
    .transaction(async (tx) => {
      await test(tx, await fixture(tx));
      throw rollback;
    })
    .catch((error) => {
      if (error !== rollback) throw error;
    });
}

const rowsFor = (tx: Transaction, userId: string) => tx.select().from(userNotifications).where(eq(userNotifications.userId, userId));

describe.skipIf(!url)("PostgreSQL user notifications", () => {
  beforeAll(() => {
    if (!/test|e2e/.test(new URL(url!).pathname)) throw new Error("Notification tests require a disposable test database.");
    vi.stubEnv("DATABASE_URL", url!);
  });
  afterAll(async () => {
    if (url) await closeDb();
    vi.unstubAllEnvs();
  });

  it("notifies a new assignee but never the actor", () =>
    run(async (tx, f) => {
      await createTaskTx(tx, f.actor.id, { ...f.input, assigneeIds: [f.actor.id, f.member.id] });
      expect(await rowsFor(tx, f.actor.id)).toHaveLength(0);
      const rows = await rowsFor(tx, f.member.id);
      expect(rows.map((row) => row.kind)).toEqual(["assignment"]);
    }));

  it("notifies assignees when someone else changes status, and respects preferences", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.actor.id, { ...f.input, assigneeIds: [f.member.id] }, { notify: false });
      await updateTaskTx(tx, f.actor.id, task.id, { statusId: f.workflow[1].id });
      expect((await rowsFor(tx, f.member.id)).map((row) => [row.kind, row.detail])).toEqual([["status_change", "started"]]);
      await tx.insert(notificationPreferences).values({ userId: f.member.id, assignments: false });
      await updateTaskTx(tx, f.actor.id, task.id, { statusId: f.workflow[2].id });
      expect(await rowsFor(tx, f.member.id)).toHaveLength(1);
      await updateTaskTx(tx, f.member.id, task.id, { statusId: f.workflow[0].id });
      expect(await rowsFor(tx, f.member.id)).toHaveLength(1);
    }));

  it("notifies mentioned users when a comment is added", () =>
    run(async (tx, f) => {
      const task = await createTaskTx(tx, f.actor.id, f.input, { notify: false });
      await commentTx(tx, f.actor.id, task.id, { body: "Please review", mentionUserIds: [f.member.id, f.actor.id] });
      expect((await rowsFor(tx, f.member.id)).map((row) => [row.kind, row.detail])).toEqual([["mention", "Please review"]]);
      expect(await rowsFor(tx, f.actor.id)).toHaveLength(0);
    }));
});
