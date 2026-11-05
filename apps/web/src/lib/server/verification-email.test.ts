import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emailConfig } from "./email";
import { sendVerificationEmail } from "./verification-email";

beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "test-key");
  vi.stubEnv("EMAIL_FROM", "KanbanKita <invites@send.rizcky.com>");
  vi.stubEnv("APP_URL", "https://kanbankita.my.id");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("verification email delivery", () => {
  const input = { email: "guest@example.com", name: "Guest", token: "test-token" };
  it("sends a confirmation link on the configured public origin", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{"id":"email-id"}'));
    vi.stubGlobal("fetch", fetch);
    await sendVerificationEmail(input);
    const [url, request] = fetch.mock.calls[0];
    const body = JSON.parse(request.body);
    expect(url).toBe("https://api.resend.com/emails");
    expect(request.headers.Authorization).toBe("Bearer test-key");
    expect(body.to).toEqual([input.email]);
    expect(body.from).toBe("KanbanKita <invites@send.rizcky.com>");
    expect(body.text).toContain("https://kanbankita.my.id/verify-email?token=test-token");
    expect(body.text).toContain("expires in 24 hours");
    expect(body.text).toContain("select Verify email");
    expect(request.signal).toBeInstanceOf(AbortSignal);
  });
  it("fails before sending when configuration is missing", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    await expect(sendVerificationEmail(input)).rejects.toThrow("not configured");
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each(["http://kanbankita.my.id", "https://user:password@kanbankita.my.id", "not-a-url"])("rejects unsafe production origins: %s", (url) => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("APP_URL", url);
    expect(() => emailConfig("verification")).toThrow("public HTTPS address");
  });
  it("does not expose a rejected provider response", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("private provider response", { status: 403 })));
    await expect(sendVerificationEmail(input)).rejects.toThrow("could not be sent");
    expect(console.error).toHaveBeenCalledWith("Verification email rejected by Resend", { status: 403 });
  });
  it("reports network failures as retryable delivery errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("private network details")));
    await expect(sendVerificationEmail(input)).rejects.toThrow("try resending");
  });
});
