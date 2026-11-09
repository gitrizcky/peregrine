import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { closeDb, getDb } from "@peregrine/database";
import { emailColumns } from "@peregrine/database/email-crypto";
import { billingAccounts, orders, users, workspaceMembers, workspaces } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { accountMemberCount, chooseActiveWorkspaces, workspaceAccountId, workspaceWritable } from "./billing-account";
import { createTaskTx, taskAccess } from "./tasks";
import { createStarterWorkspace } from "./workspaces";

const testUrl = process.env.BILLING_TEST_DATABASE_URL;
const billingTag = "0027_billing_accounts";

describe.skipIf(!testUrl)("billing accounts with PostgreSQL", () => {
  let admin: ReturnType<typeof postgres>;
  let connection: ReturnType<typeof postgres>;
  let databaseName: string;
  // Seeded before migration 0027 to check its backfill.
  const legacy = { freeOwner: "", freeA: "", freeB: "", paidOwner: "", paidA: "", paidB: "", paidFree: "" };

  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!/test|e2e/i.test(url.pathname)) throw new Error("Use a dedicated test database.");
    databaseName = `billing_test_${randomBytes(8).toString("hex")}`;
    admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
    url.pathname = `/${databaseName}`;
    connection = postgres(url.toString(), { max: 1, onnotice: () => {} });
    vi.stubEnv("DATABASE_URL", url.toString());
    const directory = new URL("../../../../../packages/database/migrations/", import.meta.url);
    const journal = JSON.parse(readFileSync(new URL("meta/_journal.json", directory), "utf8")) as { entries: { tag: string }[] };
    const apply = async (tag: string) => {
      for (const statement of readFileSync(new URL(`${tag}.sql`, directory), "utf8").split("--> statement-breakpoint")) {
        if (statement.trim()) await connection.unsafe(statement);
      }
    };
    const index = journal.entries.findIndex((entry) => entry.tag === billingTag);
    for (const entry of journal.entries.slice(0, index)) await apply(entry.tag);

    // Users are unchanged by 0027, so the ORM can create them; workspaces and orders use the pre-0027 columns.
    const [freeOwner, paidOwner] = await getDb().insert(users).values(["Free", "Paid"].map((name) => ({ ...emailColumns(`${name}-${randomBytes(4).toString("hex")}@example.com`), name }))).returning();
    legacy.freeOwner = freeOwner.id;
    legacy.paidOwner = paidOwner.id;
    const workspace = async (owner: string, slug: string, createdAt: string) =>
      (await connection`insert into peregrine.workspaces(name, slug, created_by, created_at) values (${slug}, ${slug}, ${owner}, ${createdAt}) returning id`)[0].id as string;
    legacy.freeA = await workspace(freeOwner.id, "free-a", "2026-01-01");
    legacy.freeB = await workspace(freeOwner.id, "free-b", "2026-02-01");
    legacy.paidA = await workspace(paidOwner.id, "paid-a", "2026-01-01");
    legacy.paidFree = await workspace(paidOwner.id, "paid-free", "2026-01-15");
    legacy.paidB = await workspace(paidOwner.id, "paid-b", "2026-02-01");
    for (const [id, number] of [[legacy.paidA, "KK-A"], [legacy.paidB, "KK-B"]]) {
      await connection`insert into peregrine.orders(order_number, workspace_id, user_id, plan, billing_period, member_limit, amount, status, expires_at, paid_at)
        values (${number}, ${id}, ${paidOwner.id}, 'tim', 'tahunan', 15, 2990000, 'paid', now() + interval '3 days', now())`;
    }

    for (const entry of journal.entries.slice(index)) await apply(entry.tag);
  }, 90_000);

  afterAll(async () => {
    await closeDb();
    if (connection) await connection.end();
    if (admin) {
      if (databaseName) await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
      await admin.end();
    }
    vi.unstubAllEnvs();
  });

  it("backfills one account per creator and never merges separately paid workspaces", async () => {
    expect(await workspaceAccountId(legacy.freeA)).toBe(await workspaceAccountId(legacy.freeB));
    // A legacy free account over quota keeps its oldest workspace editable.
    expect(await workspaceWritable(legacy.freeA)).toBe(true);
    expect(await workspaceWritable(legacy.freeB)).toBe(false);

    const paidA = await workspaceAccountId(legacy.paidA);
    expect(await workspaceAccountId(legacy.paidFree)).toBe(paidA);
    expect(await workspaceAccountId(legacy.paidB)).not.toBe(paidA);
    const [orderB] = await getDb().select().from(orders).where(eq(orders.orderNumber, "KK-B"));
    expect(orderB.billingAccountId).toBe(await workspaceAccountId(legacy.paidB));
    // Tim covers two workspaces, so both in the first paid account stay editable.
    expect(await workspaceWritable(legacy.paidA)).toBe(true);
    expect(await workspaceWritable(legacy.paidFree)).toBe(true);
  });

  async function owner() {
    const [user] = await getDb().insert(users).values({ ...emailColumns(`${randomBytes(6).toString("hex")}@example.com`), name: "Owner" }).returning();
    return user;
  }
  const create = (user: { id: string }, name: string) =>
    getDb().transaction((tx) => createStarterWorkspace(tx, user, { name, slugBase: name, includeExamples: true }));

  it("limits Gratis to one workspace and a paid plan to its quota", async () => {
    const user = await owner();
    const first = await create(user, "First");
    await expect(create(user, "Second")).rejects.toThrow("Gratis plan includes one workspace");
    const accountId = await workspaceAccountId(first.workspace.id);
    await getDb().insert(orders).values({ orderNumber: `KK-${randomBytes(4).toString("hex")}`, billingAccountId: accountId, workspaceId: first.workspace.id, userId: user.id,
      plan: "tim", billingPeriod: "bulanan", memberLimit: 15, amount: 299_000, status: "paid", expiresAt: new Date(Date.now() + 86_400_000), paidAt: new Date() });
    const second = await create(user, "Second");
    expect(await workspaceAccountId(second.workspace.id)).toBe(accountId);
    await expect(create(user, "Third")).rejects.toThrow("up to 2 workspaces");
  });

  it("counts a person in several of the account's workspaces once", async () => {
    const user = await owner();
    const first = await create(user, "One");
    const accountId = await workspaceAccountId(first.workspace.id);
    // A second workspace in the same account, inserted directly to bypass the quota for this check.
    const [second] = await getDb().insert(workspaces).values({ name: "Two", slug: `two-${randomBytes(4).toString("hex")}`, createdBy: user.id, billingAccountId: accountId }).returning();
    const [guest] = await getDb().insert(users).values({ ...emailColumns(`${randomBytes(6).toString("hex")}@example.com`), name: "Guest" }).returning();
    await getDb().insert(workspaceMembers).values([{ workspaceId: second.id, userId: user.id, role: "Admin" }, { workspaceId: first.workspace.id, userId: guest.id }, { workspaceId: second.id, userId: guest.id }]);
    expect(await accountMemberCount(accountId)).toBe(2);
  });

  it("keeps over-quota workspaces readable but not writable, and lets the owner choose which stay active", async () => {
    const user = await owner();
    const first = await create(user, "Active");
    const accountId = await workspaceAccountId(first.workspace.id);
    const [extra] = await getDb().insert(workspaces).values({ name: "Extra", slug: `extra-${randomBytes(4).toString("hex")}`, createdBy: user.id, billingAccountId: accountId }).returning();
    const team = first.team;
    const [task] = await getDb().transaction((tx) => tx.query.issues.findMany({ where: (issue, { eq: equals }) => equals(issue.teamId, team.id), limit: 1 }));

    // Choosing the other workspace makes the first one read-only.
    expect(await chooseActiveWorkspaces(user.id, first.workspace.id, [extra.id])).toEqual({ success: true });
    expect(await workspaceWritable(first.workspace.id)).toBe(false);
    await expect(taskAccess(user.id, task.id)).rejects.toThrow("read-only");
    expect((await taskAccess(user.id, task.id, undefined, "read")).id).toBe(task.id);
    await expect(getDb().transaction((tx) => createTaskTx(tx, user.id, { teamId: team.id, title: "Blocked", statusId: task.statusId, priority: "Medium" }))).rejects.toThrow("read-only");

    const [stranger] = await getDb().insert(users).values({ ...emailColumns(`${randomBytes(6).toString("hex")}@example.com`), name: "Stranger" }).returning();
    expect(await chooseActiveWorkspaces(stranger.id, first.workspace.id, [first.workspace.id])).toHaveProperty("error");
    expect(await chooseActiveWorkspaces(user.id, first.workspace.id, [first.workspace.id, extra.id])).toHaveProperty("error");
    expect(await chooseActiveWorkspaces(user.id, first.workspace.id, [first.workspace.id])).toEqual({ success: true });
    expect(await workspaceWritable(first.workspace.id)).toBe(true);
    const [account] = await getDb().select().from(billingAccounts).where(eq(billingAccounts.id, accountId));
    expect(account.ownerId).toBe(user.id);
  });
});
