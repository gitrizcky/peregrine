import { afterEach, describe, expect, it, vi } from "vitest";
import { invitationEmailConfig, sendInvitationEmail } from "./invitation-email";

const invitation = { email: "guest@example.com", name: "Guest", teamName: "Engineering", inviterName: "Rizcky", token: "test-token" };

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function configure() {
  vi.stubEnv("RESEND_API_KEY", "test-key");
  vi.stubEnv("EMAIL_FROM", "KanbanKita <invites@send.rizcky.com>");
  vi.stubEnv("APP_URL", "https://kanbankita.my.id");
}

describe("invitation email", () => {
  it("requires configuration before attempting to send", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    await expect(sendInvitationEmail(invitation)).rejects.toThrow("not configured");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the verified sender and the application's public invitation URL", async () => {
    configure();
    const fetch = vi.fn().mockResolvedValue(new Response('{"id":"email-id"}', { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    await sendInvitationEmail(invitation);
    const [url, request] = fetch.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(request.headers.Authorization).toBe("Bearer test-key");
    const body = JSON.parse(request.body);
    expect(body.from).toBe("KanbanKita <invites@send.rizcky.com>");
    expect(body.to).toEqual([invitation.email]);
    expect(body.text).toContain("https://kanbankita.my.id/invite?token=test-token");
    expect(body.text).toContain("expires in 7 days");
  });

  it("reports provider rejection without exposing credentials or response contents", async () => {
    configure();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("private provider response", { status: 403 })));
    await expect(sendInvitationEmail(invitation)).rejects.toThrow("could not be sent");
    expect(console.error).toHaveBeenCalledWith("Invitation email rejected by Resend", { status: 403 });
  });

  it("reports timeouts so users can retry", async () => {
    configure();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
    await expect(sendInvitationEmail(invitation)).rejects.toThrow("could not be reached");
  });

  it("requires HTTPS for invitation links in production", () => {
    configure(); vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("APP_URL", "http://kanbankita.my.id");
    expect(invitationEmailConfig).toThrow("HTTPS");
  });
});
