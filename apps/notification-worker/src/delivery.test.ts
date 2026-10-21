import { beforeEach, describe, expect, it, vi } from "vitest";
const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@peregrine/database", () => ({ getSql: () => query }));
import { deliverOne } from "./delivery";
const job = {
  id: "delivery",
  event_id: "event",
  device_id: "device",
  attempts: 1,
  ticket_id: null,
};
const recipient = {
  token: "ExpoPushToken[test]",
  issue_id: "task",
  kind: "mention",
};
const statements = () =>
  query.mock.calls.map(([strings]) => strings.join("?")).join("\n");
beforeEach(() => {
  query.mockReset();
  vi.unstubAllGlobals();
});
describe("delivery lifecycle", () => {
  it("skips inaccessible recipients without contacting Expo", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    query
      .mockResolvedValueOnce([job])
      .mockResolvedValueOnce([])
      .mockResolvedValue([]);
    await deliverOne();
    expect(fetch).not.toHaveBeenCalled();
    expect(statements()).toContain("state = 'skipped'");
  });
  it("saves a successful send ticket for later receipt inspection", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue({
        ok: true,
        json: async () => ({ data: { status: "ok", id: "ticket-1" } }),
      });
    vi.stubGlobal("fetch", fetch);
    query
      .mockResolvedValueOnce([job])
      .mockResolvedValueOnce([recipient])
      .mockResolvedValue([]);
    await deliverOne();
    expect(fetch.mock.calls[0][0]).toContain("/send");
    expect(statements()).toContain("state = 'receipt'");
    expect(JSON.parse(fetch.mock.calls[0][1].body).data).toEqual({
      taskId: "task",
      eventId: "event",
    });
  });
  it("checks a saved ticket after restart without sending again", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue({
        ok: true,
        json: async () => ({ data: { "ticket-1": { status: "ok" } } }),
      });
    vi.stubGlobal("fetch", fetch);
    query
      .mockResolvedValueOnce([{ ...job, ticket_id: "ticket-1" }])
      .mockResolvedValueOnce([recipient])
      .mockResolvedValue([]);
    await deliverOne();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toContain("/getReceipts");
    expect(statements()).toContain("state = 'delivered'");
  });
  it("disables unregistered devices and stops retrying", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue({
          ok: true,
          json: async () => ({
            data: {
              status: "error",
              details: { error: "DeviceNotRegistered" },
            },
          }),
        }),
    );
    query
      .mockResolvedValueOnce([job])
      .mockResolvedValueOnce([recipient])
      .mockResolvedValue([]);
    await deliverOne();
    expect(statements()).toContain("enabled = false");
    expect(statements()).toContain("state = 'failed'");
  });
  it("retains a receipt ticket while retrying a temporary provider failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("temporarily unavailable")),
    );
    query
      .mockResolvedValueOnce([{ ...job, ticket_id: "ticket-1" }])
      .mockResolvedValueOnce([recipient])
      .mockResolvedValue([]);
    await deliverOne();
    expect(statements()).not.toContain("ticket_id = null");
    expect(statements()).toContain("available_at = now() +");
  });
});
