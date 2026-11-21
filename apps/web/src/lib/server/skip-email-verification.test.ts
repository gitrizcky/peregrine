import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { skipEmailVerification } from "./email";

afterEach(() => vi.unstubAllEnvs());

function env(values: Record<string, string>) {
  for (const [key, value] of Object.entries({ NODE_ENV: "development", DEV_SKIP_EMAIL_VERIFICATION: "1", APP_URL: "http://localhost:3000", ...values })) vi.stubEnv(key, value);
}

describe("skipEmailVerification", () => {
  it("is on only for the flag, a non-production build, and a local APP_URL", () => {
    env({});
    expect(skipEmailVerification()).toBe(true);
  });
  it("is off in production even when the flag is set", () => {
    env({ NODE_ENV: "production" });
    expect(skipEmailVerification()).toBe(false);
  });
  it("is off without the flag", () => {
    env({ DEV_SKIP_EMAIL_VERIFICATION: "" });
    expect(skipEmailVerification()).toBe(false);
  });
  it("is off when APP_URL is not this machine or is unusable", () => {
    for (const APP_URL of ["https://kanbankita.my.id", "https://localhost.evil.com", "not a url", ""]) {
      env({ APP_URL, NEXT_PUBLIC_APP_URL: "" });
      expect(skipEmailVerification(), APP_URL).toBe(false);
    }
  });
  it("is not set in the production deployment config", () => {
    expect(readFileSync(new URL("../../../../../render.yaml", import.meta.url), "utf8")).not.toContain("DEV_SKIP_EMAIL_VERIFICATION");
  });
});
