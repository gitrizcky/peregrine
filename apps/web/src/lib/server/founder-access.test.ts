import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const current = vi.hoisted(() => ({ session: null as null | { user: { id: string; email: string }; signedInAt: Date } }));
const data = vi.hoisted(() => ({ createVoucher: vi.fn(), markOrderPaid: vi.fn(), markOrderRefunded: vi.fn(), resolveDuplicatePayment: vi.fn(), setVoucherActive: vi.fn() }));
vi.mock("./auth", () => ({ getCurrentSession: async () => current.session, clearSession: vi.fn() }));
vi.mock("./founder", () => data);
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error(`redirect ${to}`); },
  notFound: () => { throw new Error("404"); },
}));
const { requireFounder } = await import("./founder-access");
const { signInAgainAction, ...actions } = await import("@/actions/founder-actions");

const signIn = (email: string, hoursAgo = 0) => { current.session = { user: { id: "1", email }, signedInAt: new Date(Date.now() - hoursAgo * 3_600_000) }; };

describe("founder access", () => {
  beforeEach(() => vi.stubEnv("FOUNDER_EMAILS", "owner@example.com"));
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("admits only a listed email with a recent login", async () => {
    current.session = null;
    await expect(requireFounder()).rejects.toThrow("redirect /login");
    signIn("customer@example.com");
    await expect(requireFounder()).rejects.toThrow("404");
    signIn("owner@example.com", 13);
    await expect(requireFounder()).rejects.toThrow("redirect /founder/verify");
    signIn("Owner@example.com", 11);
    await expect(requireFounder()).resolves.toMatchObject({ id: "1" });
    vi.stubEnv("FOUNDER_EMAILS", "");
    await expect(requireFounder()).rejects.toThrow("404");
  });

  it("guards every action, however it is called", async () => {
    signIn("customer@example.com");
    expect(Object.keys(actions).length).toBeGreaterThan(4);
    for (const action of Object.values(actions)) await expect(action(new FormData())).rejects.toThrow("404");
    for (const write of Object.values(data)) expect(write).not.toHaveBeenCalled();
    await expect(signInAgainAction()).rejects.toThrow("redirect /founder");
  });

  it("checks access first in every page", () => {
    const root = path.join(__dirname, "../../app/(founder)/founder");
    const pages = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith("page.tsx"));
    expect(pages.length).toBeGreaterThan(3);
    for (const page of pages) {
      const body = readFileSync(path.join(root, page), "utf8").split("export default async function")[1];
      expect(body, page).toMatch(/^[^\n]*\{\n\s+(await requireFounder\(\);|const \{ state \} = await founderAccess\(\);)/);
    }
  });
});
