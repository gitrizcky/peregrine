import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const signedIn = vi.hoisted(() => ({ user: { id: "", name: "Buyer", email: "buyer@example.com" } }));
vi.mock("./auth", () => ({ requireUser: async () => signedIn.user }));
import { closeDb, getDb } from "@peregrine/database";
import { emailColumns } from "@peregrine/database/email-crypto";
import { orders, users, workspaces } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { changePaymentMethod, handleMidtransNotification, refreshOrderPayment, snapTokenForOrder } from "./order-payments";
import { accountPlan } from "./billing-account";
import { createStarterWorkspace } from "./workspaces";

const testUrl = process.env.BILLING_TEST_DATABASE_URL;

/** Just enough of Midtrans: transactions exist once a method is chosen, and only pending ones can be expired. */
const gateway = {
  transactions: new Map<string, { status: string; id: string }>(),
  opened: [] as string[],
  outage: false,
  /** Runs when an expiry request arrives, before it is processed. */
  beforeExpire: null as (() => void) | null,
  choose(orderId: string, status = "pending") { this.transactions.set(orderId, { status, id: `tx-${orderId}` }); },
};
const json = (status: number, body: object) => new Response(JSON.stringify(body), { status });
async function fakeMidtrans(input: string | URL | Request, init?: RequestInit) {
  const url = new URL(String(input));
  if (gateway.outage) return json(403, { status_code: "403" });
  if (url.pathname === "/snap/v1/transactions") {
    const id = (JSON.parse(String(init?.body)) as { transaction_details: { order_id: string } }).transaction_details.order_id;
    gateway.opened.push(id);
    return json(201, { token: `token-${id}` });
  }
  const [, id, action] = /^\/v2\/([^/]+)\/(status|expire)$/.exec(url.pathname)!;
  if (action === "expire") { gateway.beforeExpire?.(); gateway.beforeExpire = null; }
  const transaction = gateway.transactions.get(id);
  if (!transaction) return json(404, { status_code: "404" });
  if (action === "expire") {
    if (transaction.status !== "pending") return json(412, { status_code: "412" });
    transaction.status = "expire";
  }
  return json(200, { order_id: id, status_code: "200", gross_amount: "299000.00", transaction_status: transaction.status, transaction_id: transaction.id });
}

describe.skipIf(!testUrl)("order payments with PostgreSQL", () => {
  let admin: ReturnType<typeof postgres>;
  let databaseName: string;
  let workspace: typeof workspaces.$inferSelect;

  beforeAll(async () => {
    const url = new URL(testUrl!);
    if (!/test|e2e/i.test(url.pathname)) throw new Error("Use a dedicated test database.");
    databaseName = `payments_test_${randomBytes(8).toString("hex")}`;
    admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
    await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
    url.pathname = `/${databaseName}`;
    vi.stubEnv("DATABASE_URL", url.toString());
    vi.stubEnv("MIDTRANS_SERVER_KEY", "server");
    vi.stubEnv("MIDTRANS_CLIENT_KEY", "client");
    vi.stubEnv("MIDTRANS_IS_PRODUCTION", "false");
    vi.stubGlobal("fetch", fakeMidtrans);
    const directory = new URL("../../../../../packages/database/migrations/", import.meta.url);
    const journal = JSON.parse(readFileSync(new URL("meta/_journal.json", directory), "utf8")) as { entries: { tag: string }[] };
    const connection = postgres(url.toString(), { max: 1, onnotice: () => {} });
    for (const { tag } of journal.entries) {
      for (const statement of readFileSync(new URL(`${tag}.sql`, directory), "utf8").split("--> statement-breakpoint")) {
        if (statement.trim()) await connection.unsafe(statement);
      }
    }
    await connection.end();
    const [user] = await getDb().insert(users).values({ ...emailColumns("buyer@example.com"), name: "Buyer" }).returning();
    signedIn.user.id = user.id;
    await getDb().transaction((tx) => createStarterWorkspace(tx, { id: user.id }, { name: "Payments", slugBase: "payments" }));
    [workspace] = await getDb().select().from(workspaces);
  }, 60_000);

  afterAll(async () => {
    vi.unstubAllGlobals();
    await closeDb();
    vi.unstubAllEnvs();
    await admin.unsafe(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
    await admin.end();
  });

  beforeEach(() => {
    gateway.transactions.clear();
    gateway.opened = [];
    gateway.outage = false;
    gateway.beforeExpire = null;
    vi.restoreAllMocks();
  });

  async function newOrder() {
    const [order] = await getDb().insert(orders).values({
      orderNumber: `KK-20261228-${randomBytes(3).toString("hex").toUpperCase()}`, billingAccountId: workspace.billingAccountId, workspaceId: workspace.id,
      userId: signedIn.user.id, plan: "tim", billingPeriod: "bulanan", memberLimit: 15, amount: 299_000, expiresAt: new Date(Date.now() + 3 * 86_400_000),
    }).returning();
    return order;
  }
  const read = async (id: string) => (await getDb().select().from(orders).where(eq(orders.id, id)))[0];
  /** Opens attempt 1, then ages its Snap token past the reuse window. */
  async function orderWithStaleToken() {
    const order = await newOrder();
    expect(await snapTokenForOrder(order.id)).toEqual({ token: `token-${order.orderNumber}-1` });
    await getDb().update(orders).set({ snapTokenExpiresAt: new Date(Date.now() - 1000) }).where(eq(orders.id, order.id));
    return order;
  }

  it("expires a still-payable virtual account before opening a new attempt", async () => {
    const order = await orderWithStaleToken();
    gateway.choose(`${order.orderNumber}-1`);
    expect(await snapTokenForOrder(order.id)).toEqual({ token: `token-${order.orderNumber}-2` });
    expect(gateway.transactions.get(`${order.orderNumber}-1`)?.status).toBe("expire");
  });

  it("marks the order paid when the old attempt is paid just before it would be expired", async () => {
    const order = await orderWithStaleToken();
    gateway.choose(`${order.orderNumber}-1`);
    gateway.beforeExpire = () => gateway.choose(`${order.orderNumber}-1`, "settlement");
    expect(await snapTokenForOrder(order.id)).toEqual({ paid: true });
    expect(gateway.opened).toHaveLength(1);
    expect((await read(order.id)).status).toBe("paid");
  });

  it("opens no new attempt while the old one cannot be checked", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const order = await orderWithStaleToken();
    gateway.outage = true;
    expect(await snapTokenForOrder(order.id)).toEqual({ error: "gateway" });
    expect(await changePaymentMethod(order.id)).toEqual({ error: "gateway" });
    expect((await read(order.id)).paymentAttempts).toBe(1);
    await expect(refreshOrderPayment(order.id)).resolves.toBeUndefined();
    // The route answers 500, so Midtrans sends the notification again.
    await expect(handleMidtransNotification({ order_id: `${order.orderNumber}-1` })).rejects.toThrow("Midtrans status 403");
  });

  it("lets only one of two simultaneous requests open an attempt", async () => {
    const order = await newOrder();
    const results = await Promise.all([snapTokenForOrder(order.id), snapTokenForOrder(order.id)]);
    expect(new Set(results.flatMap((result) => ("token" in result ? [result.token] : [])))).toEqual(new Set([`token-${order.orderNumber}-1`]));
    expect(gateway.opened).toEqual([`${order.orderNumber}-1`]);
  });

  it("stops the newer attempt when an older one is paid, and reports a second payment", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const order = await orderWithStaleToken();
    // No method was chosen in the first popup, so there is nothing to expire yet.
    expect(await snapTokenForOrder(order.id)).toEqual({ token: `token-${order.orderNumber}-2` });
    gateway.choose(`${order.orderNumber}-2`);
    gateway.choose(`${order.orderNumber}-1`, "settlement");
    expect(await handleMidtransNotification({ order_id: `${order.orderNumber}-1` })).toBe("ok");
    expect(gateway.transactions.get(`${order.orderNumber}-2`)?.status).toBe("expire");
    expect(await handleMidtransNotification({ order_id: `${order.orderNumber}-1` })).toBe("ok");
    expect(errors).not.toHaveBeenCalled();

    gateway.choose(`${order.orderNumber}-2`, "settlement");
    expect(await handleMidtransNotification({ order_id: `${order.orderNumber}-2` })).toBe("ok");
    expect(errors).toHaveBeenCalledWith(expect.stringContaining("DUPLICATE PAYMENT"), expect.objectContaining({ transactionId: `tx-${order.orderNumber}-2` }));
    expect((await read(order.id)).paymentReference).toBe(`tx-${order.orderNumber}-1`);
  });

  describe("refunds", () => {
    const planId = async () => (await accountPlan(workspace.billingAccountId)).plan.id;
    const notify = (order: { orderNumber: string }, attempt = 1) => handleMidtransNotification({ order_id: `${order.orderNumber}-${attempt}` });
    async function paidOrder() {
      const order = await newOrder();
      await snapTokenForOrder(order.id);
      gateway.choose(`${order.orderNumber}-1`, "settlement");
      await notify(order);
      expect(await planId()).toBe("tim");
      return order;
    }
    beforeEach(async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.spyOn(console, "error").mockImplementation(() => {});
      await getDb().delete(orders);
    });

    it("ends the plan on a full refund and cancels open upgrades", async () => {
      const order = await paidOrder();
      const upgrade = await newOrder();
      await getDb().update(orders).set({ kind: "upgrade", plan: "skala" }).where(eq(orders.id, upgrade.id));
      await snapTokenForOrder(upgrade.id);
      gateway.choose(`${upgrade.orderNumber}-1`);

      gateway.choose(`${order.orderNumber}-1`, "refund");
      await notify(order);
      await notify(order); // Midtrans sends refund notifications twice.
      expect(await read(order.id)).toMatchObject({ status: "refunded", refundedAt: expect.any(Date) });
      expect(await planId()).toBe("gratis");
      expect((await read(upgrade.id)).status).toBe("cancelled");
      expect(gateway.transactions.get(`${upgrade.orderNumber}-1`)?.status).toBe("expire");
    });

    it("does not revive an order refunded by hand while Midtrans still reports it settled", async () => {
      const order = await paidOrder();
      await getDb().update(orders).set({ status: "refunded", refundedAt: new Date() }).where(eq(orders.id, order.id));
      await notify(order);
      await refreshOrderPayment(order.id);
      expect((await read(order.id)).status).toBe("refunded");
      expect(await planId()).toBe("gratis");
    });

    it("keeps the plan on a partial refund", async () => {
      const order = await paidOrder();
      gateway.choose(`${order.orderNumber}-1`, "partial_refund");
      await notify(order);
      expect(await planId()).toBe("tim");
    });

    it.each([1, 2])("keeps the plan when payment %i of a duplicate pair is refunded, until both are", async (first) => {
      const order = await paidOrder();
      await getDb().update(orders).set({ paymentAttempts: 2 }).where(eq(orders.id, order.id));
      gateway.choose(`${order.orderNumber}-2`, "settlement");
      await notify(order, 2);
      gateway.choose(`${order.orderNumber}-${first}`, "refund");
      await notify(order, first);
      expect(await planId()).toBe("tim");
      gateway.choose(`${order.orderNumber}-${3 - first}`, "refund");
      await notify(order, 3 - first);
      expect(await planId()).toBe("gratis");
    });
  });
});
