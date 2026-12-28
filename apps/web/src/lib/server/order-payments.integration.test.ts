import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const signedIn = vi.hoisted(() => ({ user: { id: "", name: "Buyer", email: "buyer@example.com" } }));
vi.mock("./auth", () => ({ requireUser: async () => signedIn.user }));
import { closeDb, getDb } from "@peregrine/database";
import { emailColumns } from "@peregrine/database/email-crypto";
import { billingAccounts, duplicatePayments, founderActions, orders, users, vouchers, workspaces } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { changePaymentMethod, handleMidtransNotification, placeOrder, refreshOrderPayment, snapTokenForOrder } from "./order-payments";
import { accountPlan } from "./billing-account";
import { createVoucher, founderOrders, founderOverview, founderVouchers, markOrderPaid, markOrderRefunded, resolveDuplicatePayment, setVoucherActive } from "./founder";
import { createStarterWorkspace } from "./workspaces";

const testUrl = process.env.BILLING_TEST_DATABASE_URL;

/** Just enough of Midtrans: transactions exist once a method is chosen, and only pending ones can be expired. */
const gateway = {
  transactions: new Map<string, { status: string; id: string }>(),
  opened: [] as string[],
  outage: false,
  amounts: new Map<string, number>(),
  /** Runs when an expiry request arrives, before it is processed. */
  beforeExpire: null as (() => void) | null,
  choose(orderId: string, status = "pending") { this.transactions.set(orderId, { status, id: `tx-${orderId}` }); },
};
const json = (status: number, body: object) => new Response(JSON.stringify(body), { status });
async function fakeMidtrans(input: string | URL | Request, init?: RequestInit) {
  const url = new URL(String(input));
  if (gateway.outage) return json(403, { status_code: "403" });
  if (url.pathname === "/snap/v1/transactions") {
    const { order_id: id, gross_amount } = (JSON.parse(String(init?.body)) as { transaction_details: { order_id: string; gross_amount: number } }).transaction_details;
    gateway.amounts.set(id, gross_amount);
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
  return json(200, { order_id: id, status_code: "200", gross_amount: `${gateway.amounts.get(id) ?? 299_000}.00`, transaction_status: transaction.status, transaction_id: transaction.id });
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

  describe("vouchers", () => {
    beforeEach(async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      await getDb().delete(orders);
      await getDb().delete(vouchers);
    });
    const voucher = async (values: Partial<typeof vouchers.$inferInsert> = {}) =>
      (await getDb().insert(vouchers).values({ code: "HEMAT20", ...(values.amountOff ? {} : { percentOff: 20 }), ...values }).returning())[0];
    const place = (changes: { plan?: string; period?: string; voucher?: string } = {}) =>
      placeOrder({ workspaceId: workspace.id, plan: "tim", period: "bulanan", voucher: "hemat20", ...changes });
    async function placed(changes?: Parameters<typeof place>[0]) {
      const result = await place(changes);
      if (!("orderId" in result)) throw new Error(result.error);
      return read(result.orderId);
    }
    async function pay(order: { id: string; orderNumber: string }) {
      await snapTokenForOrder(order.id);
      gateway.choose(`${order.orderNumber}-1`, "settlement");
      await handleMidtransNotification({ order_id: `${order.orderNumber}-1` });
    }
    /** An order using the voucher from somebody else's billing account. */
    async function usedElsewhere(voucherId: string, values: Partial<typeof orders.$inferInsert> = {}) {
      const [account] = await getDb().insert(billingAccounts).values({ ownerId: signedIn.user.id }).returning();
      await getDb().insert(orders).values({
        orderNumber: `KK-OTHER-${randomBytes(4).toString("hex")}`, billingAccountId: account.id, userId: signedIn.user.id, plan: "tim", billingPeriod: "bulanan",
        memberLimit: 15, amount: 239_200, discountAmount: 59_800, voucherId, expiresAt: new Date(Date.now() + 86_400_000), ...values,
      });
    }

    it("charges the reduced price through Midtrans and works once per billing account", async () => {
      await voucher();
      const order = await placed();
      expect(order).toMatchObject({ amount: 239_200, discountAmount: 59_800 });
      await pay(order);
      expect(gateway.amounts.get(`${order.orderNumber}-1`)).toBe(239_200);
      expect((await read(order.id)).status).toBe("paid");
      expect((await accountPlan(workspace.billingAccountId)).plan.id).toBe("tim");
      expect(await place({ plan: "tumbuh" })).toEqual({ error: "voucher-upgrade" });

      // Refunding does not hand the voucher back.
      gateway.choose(`${order.orderNumber}-1`, "refund");
      await handleMidtransNotification({ order_id: `${order.orderNumber}-1` });
      expect(await place()).toEqual({ error: "voucher-used" });
    });

    it("moves to the new order when the buyer changes plan, and closes the old payment", async () => {
      await voucher({ maxUses: 1 });
      const first = await placed();
      expect((await placed()).id).toBe(first.id);
      await snapTokenForOrder(first.id);
      gateway.choose(`${first.orderNumber}-1`);
      const second = await placed({ plan: "tumbuh" });
      expect(second.amount).toBe(439_200);
      expect((await read(first.id)).status).toBe("cancelled");
      expect(gateway.transactions.get(`${first.orderNumber}-1`)?.status).toBe("expire");
    });

    it("keeps the old order when its payment cannot be closed", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      await voucher();
      const first = await placed();
      await snapTokenForOrder(first.id);
      gateway.outage = true;
      expect(await place({ plan: "tumbuh" })).toEqual({ error: "voucher-busy" });
      expect((await read(first.id)).status).toBe("pending");
    });

    it("counts paid and open orders against the limit, but not expired or cancelled ones", async () => {
      const { id } = await voucher({ maxUses: 1 });
      await usedElsewhere(id, { status: "cancelled" });
      await usedElsewhere(id, { expiresAt: new Date(Date.now() - 1000) });
      const order = await placed();
      await getDb().delete(orders).where(eq(orders.id, order.id));
      await usedElsewhere(id);
      expect(await place()).toEqual({ error: "voucher-used-up" });
    });

    it("gives a contested voucher to one order only", async () => {
      await voucher();
      const results = await Promise.all([place(), place(), place()]);
      expect(new Set(results.map((result) => ("orderId" in result ? result.orderId : result.error))).size).toBe(1);
      expect(await getDb().$count(orders)).toBe(1);
    });

    it("rejects unknown, inactive, expired and non-matching vouchers", async () => {
      expect(await place()).toEqual({ error: "voucher-invalid" });
      const { id } = await voucher({ plans: ["skala"], billingPeriods: ["tahunan"] });
      const change = (values: Partial<typeof vouchers.$inferInsert>) => getDb().update(vouchers).set(values).where(eq(vouchers.id, id));
      expect(await place()).toEqual({ error: "voucher-not-applicable" });
      expect(await place({ plan: "skala" })).toEqual({ error: "voucher-not-applicable" });
      expect((await placed({ plan: "skala", period: "tahunan" })).amount).toBe(6_792_000);
      await change({ startsAt: new Date(Date.now() + 86_400_000) });
      expect(await place()).toEqual({ error: "voucher-invalid" });
      await change({ startsAt: null, expiresAt: new Date(Date.now() - 1000) });
      expect(await place()).toEqual({ error: "voucher-expired" });
      await change({ expiresAt: null, active: false });
      expect(await place()).toEqual({ error: "voucher-invalid" });
    });

    it("refuses free vouchers in the database", async () => {
      await expect(voucher({ percentOff: 100 })).rejects.toThrow();
      await expect(voucher({ amountOff: 10_000, percentOff: 10 })).rejects.toThrow();
      await expect(voucher({ plans: ["gratis"] })).rejects.toThrow();
    });
  });

  describe("founder dashboard", () => {
    beforeEach(async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.spyOn(console, "error").mockImplementation(() => {});
      await getDb().delete(orders);
      await getDb().delete(vouchers);
      await getDb().delete(founderActions);
    });
    const me = () => signedIn.user.id;
    const planId = async () => (await accountPlan(workspace.billingAccountId)).plan.id;
    const log = async () => (await getDb().select().from(founderActions)).map((row) => [row.action, row.target, row.detail]);

    it("marks a transfer paid once, closing the buyer's open virtual account", async () => {
      const order = await newOrder();
      await snapTokenForOrder(order.id);
      gateway.choose(`${order.orderNumber}-1`);
      expect(await markOrderPaid(me(), order.id, "BCA 123")).toBe("order-paid");
      expect(gateway.transactions.get(`${order.orderNumber}-1`)?.status).toBe("expire");
      expect(await read(order.id)).toMatchObject({ status: "paid", paymentProvider: "manual", paymentReference: "BCA 123" });
      expect(await planId()).toBe("tim");
      expect(await markOrderPaid(me(), order.id, "again")).toBe("changed");
      expect(await log()).toEqual([["order-paid", order.orderNumber, "BCA 123"]]);
    });

    it("does not mark an order paid by hand when Midtrans was paid or cannot be checked", async () => {
      const paid = await newOrder();
      await snapTokenForOrder(paid.id);
      gateway.choose(`${paid.orderNumber}-1`, "settlement");
      expect(await markOrderPaid(me(), paid.id, "BCA")).toBe("already-paid");
      expect((await read(paid.id)).paymentProvider).toBe("midtrans");
      const open = await newOrder();
      await snapTokenForOrder(open.id);
      gateway.outage = true;
      expect(await markOrderPaid(me(), open.id, "BCA")).toBe("payment-open");
      expect((await read(open.id)).status).toBe("pending");
      expect(await log()).toEqual([]);
    });

    it("ends the plan when a refund is recorded", async () => {
      const order = await newOrder();
      expect(await markOrderRefunded(me(), order.id, "x")).toBe("changed");
      await markOrderPaid(me(), order.id, "BCA");
      expect(await markOrderRefunded(me(), order.id, "BCA back")).toBe("order-refunded");
      expect(await planId()).toBe("gratis");
      expect(await markOrderRefunded(me(), "not-an-id", "x")).toBe("changed");
    });

    it("lists a duplicate payment once until it is refunded or handled", async () => {
      const order = await newOrder();
      await getDb().update(orders).set({ paymentAttempts: 3 }).where(eq(orders.id, order.id));
      const notify = (attempt: number, status = "settlement") => {
        gateway.choose(`${order.orderNumber}-${attempt}`, status);
        return handleMidtransNotification({ order_id: `${order.orderNumber}-${attempt}` });
      };
      await notify(1);
      for (const attempt of [2, 2, 3]) await notify(attempt);
      const open = async () => (await founderOverview()).duplicates.map((item) => item.gatewayOrderId).sort();
      expect(await open()).toEqual([`${order.orderNumber}-2`, `${order.orderNumber}-3`]);
      await notify(2, "refund");
      expect(await open()).toEqual([`${order.orderNumber}-3`]);
      // Refunding the first payment instead makes the remaining one pay for the order.
      await notify(1, "refund");
      expect(await open()).toEqual([]);
      expect(await planId()).toBe("tim");
      const [row] = await getDb().update(duplicatePayments).set({ resolvedAt: null }).returning();
      expect(await resolveDuplicatePayment(me(), row.id)).toBe("duplicate-resolved");
      expect(await resolveDuplicatePayment(me(), row.id)).toBe("changed");
    });

    it("counts revenue without refunds and shows plans that end soon", async () => {
      const [kept, refunded] = [await newOrder(), await newOrder()];
      for (const order of [kept, refunded]) await markOrderPaid(me(), order.id, "BCA");
      await markOrderRefunded(me(), refunded.id, "back");
      await newOrder();
      const overview = await founderOverview();
      expect(overview.money).toMatchObject({ thisMonth: 299_000, refundedThisMonth: 299_000, awaiting: 1 });
      expect(overview).toMatchObject({ activePlans: 1, endingSoon: [], payments: "sandbox" });
      const later = await founderOverview(new Date(Date.now() + 20 * 86_400_000));
      expect(later.endingSoon).toMatchObject([{ planName: "Tim", ownerEmail: "buyer@example.com" }]);
    });

    it("finds orders by number, workspace or full email, and treats wildcards literally", async () => {
      const order = await newOrder();
      const find = async (query: string, filter: "all" | "paid" | "expired" = "all") => (await founderOrders({ query, filter, page: 1 })).orders.length;
      for (const query of [order.orderNumber.toLowerCase(), "paym", "buyer@example.com", ""]) expect(await find(query)).toBe(1);
      for (const query of ["%", "_", "other@example.com"]) expect(await find(query)).toBe(0);
      expect(await find("", "paid")).toBe(0);
      await getDb().update(orders).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(orders.id, order.id));
      expect(await find("", "expired")).toBe(1);
    });

    it("creates and stops vouchers, refusing free or invalid ones", async () => {
      const base = { code: "launch20", type: "percent", value: "20", maxUses: "", lastDay: "", plans: [], billingPeriods: [], note: "" };
      expect(await createVoucher(me(), { ...base, lastDay: "2099-01-31", plans: ["tim"] })).toBe("voucher-created");
      expect(await createVoucher(me(), base)).toBe("voucher-exists");
      for (const bad of [{ value: "100" }, { value: "0" }, { value: "" }, { code: "a b" }, { plans: ["gratis"] }, { lastDay: "2020-01-01" }, { maxUses: "0" }, { type: "free" }])
        expect(await createVoucher(me(), { ...base, code: "OTHER", ...bad })).toBe("invalid-voucher");
      const [{ voucher }] = await founderVouchers();
      expect(voucher).toMatchObject({ code: "LAUNCH20", percentOff: 20, amountOff: null, maxUses: null, plans: ["tim"], billingPeriods: null });
      expect(voucher.expiresAt?.toISOString()).toBe("2099-01-31T16:59:59.000Z");
      expect(await setVoucherActive(me(), voucher.id, false)).toBe("voucher-stopped");
      expect(await placeOrder({ workspaceId: workspace.id, plan: "tim", period: "bulanan", voucher: "LAUNCH20" })).toEqual({ error: "voucher-invalid" });
      expect(await setVoucherActive(me(), voucher.id, true)).toBe("voucher-resumed");
      expect((await log()).map(([action]) => action)).toEqual(["voucher-created", "voucher-stopped", "voucher-resumed"]);
    });
  });
});
