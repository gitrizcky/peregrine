import { describe, expect, it } from "vitest";
import { normalizeAuthError } from "./auth-errors";

describe("normalizeAuthError", () => {
  it("maps login errors", () => {
    expect(normalizeAuthError("login", "invalid")).toBe("invalid-credentials");
    expect(normalizeAuthError("login", "exists")).toBeUndefined();
  });

  it("maps the sign-in rate limit on the login page only", () => {
    expect(normalizeAuthError("login", "rate")).toBe("too-many-attempts");
    expect(normalizeAuthError("register", "rate")).toBeUndefined();
  });

  it("maps registration errors", () => {
    expect(normalizeAuthError("register", "invalid")).toBe("invalid-registration");
    expect(normalizeAuthError("register", "exists")).toBe("account-exists");
    expect(normalizeAuthError("register", "email")).toBe("email-unavailable");
    expect(normalizeAuthError("login", "email")).toBeUndefined();
  });

  it("ignores missing, unknown, and repeated values", () => {
    expect(normalizeAuthError("login", undefined)).toBeUndefined();
    expect(normalizeAuthError("register", "<script>")).toBeUndefined();
    expect(normalizeAuthError("register", ["exists", "invalid"])).toBe("account-exists");
  });
});
