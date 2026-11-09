import { beforeEach, describe, expect, it, vi } from "vitest";
import { teamInvitations } from "@peregrine/database/schema";

const mocks = vi.hoisted(() => ({
  actor: { id: "actor", name: "Owner" },
  team: { id: "00000000-0000-4000-8000-000000000001", name: "Engineering" } as { id: string; name: string } | undefined,
  config: vi.fn(), send: vi.fn(), insert: vi.fn(), update: vi.fn(), remove: vi.fn(),
  // Seat check: the first .limit() query is the team lookup; later ones ask whether the invitee is already a member.
  limitCalls: 0, existingMember: false, memberCount: 1, pending: 0, limit: { limit: 8, planName: "Gratis" },
}));

vi.mock("./auth", () => ({
  requireUser: vi.fn(async () => mocks.actor),
  hashSessionToken: (token: string) => `hash:${token}`,
}));
// Seats are pooled per billing account; these stand in for the account-level queries.
vi.mock("./billing-account", () => ({
  workspaceLimits: async () => ({ accountId: "account", ...mocks.limit }),
  accountMemberCount: async () => mocks.memberCount,
  workspaceWritable: async () => true,
  lockAccountMembers: async () => undefined,
  readOnlyMessage: "read-only",
}));
vi.mock("./invitation-email", () => ({ invitationEmailConfig: mocks.config, sendInvitationEmail: mocks.send }));
vi.mock("@peregrine/database", () => ({
  getDb: () => ({
    select: () => {
      const query = {
        from: () => query, innerJoin: () => query, leftJoin: () => query, where: () => query,
        limit: async () => mocks.limitCalls++ === 0 ? (mocks.team ? [mocks.team] : []) : (mocks.existingMember ? [{ email: input.email }] : []),
        // Count queries are awaited without .limit().
        then: (resolve: (rows: unknown[]) => void) => resolve([{ memberCount: mocks.memberCount, pending: mocks.pending }]),
      };
      return query;
    },
    insert: mocks.insert, update: mocks.update, delete: mocks.remove,
  }),
}));

import { inviteToTeam } from "./invitations";

const input = { teamId: "00000000-0000-4000-8000-000000000001", name: "Guest", email: "guest@example.com" };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.team = { id: input.teamId, name: "Engineering" };
  Object.assign(mocks, { limitCalls: 0, existingMember: false, memberCount: 1, pending: 0, limit: { limit: 8, planName: "Gratis" } });
  mocks.insert.mockReturnValue({ values: () => ({ returning: async () => [{ id: "invitation-id" }] }) });
  mocks.update.mockReturnValue({ set: () => ({ where: async () => undefined }) });
  mocks.remove.mockReturnValue({ where: async () => undefined });
});

describe("sending team invitations", () => {
  it("stores an invitation and marks it sent without granting membership", async () => {
    await expect(inviteToTeam(input)).resolves.toEqual({ success: true });
    expect(mocks.insert).toHaveBeenCalledExactlyOnceWith(teamInvitations);
    expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({ email: input.email, teamName: "Engineering", inviterName: "Owner", token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/) }));
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith(teamInvitations);
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("deletes a failed invitation and returns the delivery error", async () => {
    mocks.send.mockRejectedValue(new Error("Delivery failed"));
    await expect(inviteToTeam(input)).resolves.toEqual({ error: "Delivery failed" });
    expect(mocks.remove).toHaveBeenCalledExactlyOnceWith(teamInvitations);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("refuses invitations when administrator access is absent", async () => {
    mocks.team = undefined;
    await expect(inviteToTeam(input)).resolves.toEqual({ error: expect.stringContaining("administrators") });
    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("fails before creating an invitation when email is unconfigured", async () => {
    mocks.config.mockImplementation(() => { throw new Error("Not configured"); });
    await expect(inviteToTeam(input)).resolves.toEqual({ error: "Not configured" });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("rejects malformed email addresses and roles", async () => {
    for (const bad of [{ ...input, email: "bad" }, { ...input, role: "Owner" }]) {
      await expect(inviteToTeam(bad)).resolves.toHaveProperty("error");
    }
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("refuses a new person when members and open invitations fill the plan", async () => {
    Object.assign(mocks, { memberCount: 6, pending: 2 });
    await expect(inviteToTeam(input)).resolves.toEqual({ error: expect.stringContaining("Gratis plan (up to 8 members across") });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("still lets a full workspace invite an existing member to another team", async () => {
    Object.assign(mocks, { memberCount: 8, existingMember: true });
    await expect(inviteToTeam(input)).resolves.toEqual({ success: true });
  });
});
