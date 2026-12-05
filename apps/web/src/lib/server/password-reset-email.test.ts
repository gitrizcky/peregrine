import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emailConfig } from "./email";
import { sendPasswordResetEmail } from "./password-reset-email";

beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "test-key");
  vi.stubEnv("EMAIL_FROM", "KanbanKita <invites@kanbankita.my.id>");
  vi.stubEnv("APP_URL", "https://kanbankita.my.id");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("password reset email delivery", () => {
  const input = { email: "guest@example.com", name: "Guest", token: "test-token" };
  it("sends a reset link on the configured public origin", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{"id":"email-id"}'));
    vi.stubGlobal("fetch", fetch);
    await sendPasswordResetEmail(input);
    const [url, request] = fetch.mock.calls[0];
    const body = JSON.parse(request.body);
    expect(url).toBe("https://api.resend.com/emails");
    expect(request.headers.Authorization).toBe("Bearer test-key");
    expect(body.to).toEqual([input.email]);
    expect(body.from).toBe("KanbanKita <invites@kanbankita.my.id>");
    expect(body.text).toContain("https://kanbankita.my.id/reset-password?token=test-token");
    expect(body.text).toContain("owned and operated by Rizcky Fawzy Ramadhan (individual).\nSupport: support@kanbankita.my.id");
    expect(body.text).toContain("expires in 1 hour");
    expect(request.signal).toBeInstanceOf(AbortSignal);
  });
  it("fails before sending when configuration is missing", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    await expect(sendPasswordResetEmail(input)).rejects.toThrow("not configured");
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each(["http://kanbankita.my.id", "https://user:password@kanbankita.my.id", "not-a-url"])("rejects unsafe production origins: %s", (url) => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("APP_URL", url);
    expect(() => emailConfig("password-reset")).toThrow("public HTTPS address");
  });
  it("does not expose a rejected provider response", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("private provider response", { status: 403 })));
    await expect(sendPasswordResetEmail(input)).rejects.toThrow("could not be sent");
    expect(console.error).toHaveBeenCalledWith("Password reset email rejected by Resend", { status: 403 });
  });
  it("reports network failures as retryable delivery errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("private network details")));
    await expect(sendPasswordResetEmail(input)).rejects.toThrow("try requesting another");
  });
});
