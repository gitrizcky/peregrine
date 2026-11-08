import { afterEach, describe, expect, it } from "vitest";
import { decryptEmail, emailColumns, emailHash, encryptEmail, isEncryptedEmail, normalizeEmail } from "./email-crypto";

const original = { key: process.env.EMAIL_ENCRYPTION_KEY, env: process.env.NODE_ENV };
afterEach(() => {
  if (original.key === undefined) delete process.env.EMAIL_ENCRYPTION_KEY; else process.env.EMAIL_ENCRYPTION_KEY = original.key;
  (process.env as Record<string, string | undefined>).NODE_ENV = original.env;
});

describe("email encryption", () => {
  it("round-trips an address and never stores it in the clear", () => {
    const stored = encryptEmail("maya@example.com");
    expect(isEncryptedEmail(stored)).toBe(true);
    expect(stored).not.toContain("maya");
    expect(decryptEmail(stored)).toBe("maya@example.com");
  });

  it("uses a fresh IV, so the same address encrypts differently each time", () => {
    expect(encryptEmail("a@example.com")).not.toBe(encryptEmail("a@example.com"));
  });

  it("passes through values that were stored before encryption was introduced", () => {
    expect(decryptEmail("legacy@example.com")).toBe("legacy@example.com");
  });

  it("rejects tampered ciphertext", () => {
    const stored = encryptEmail("a@example.com");
    const tampered = stored.slice(0, -2) + (stored.endsWith("AA") ? "BB" : "AA");
    expect(() => decryptEmail(tampered)).toThrow();
  });

  it("cannot be read with a different key", () => {
    process.env.EMAIL_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString("base64");
    const stored = encryptEmail("a@example.com");
    process.env.EMAIL_ENCRYPTION_KEY = Buffer.alloc(32, 2).toString("base64");
    expect(() => decryptEmail(stored)).toThrow();
  });
});

describe("email blind index", () => {
  it("is stable and ignores case and surrounding spaces", () => {
    expect(emailHash("  Maya@Example.com ")).toBe(emailHash("maya@example.com"));
    expect(emailHash("maya@example.com")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("differs per address and per key", () => {
    expect(emailHash("a@example.com")).not.toBe(emailHash("b@example.com"));
    const first = emailHash("a@example.com");
    process.env.EMAIL_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    expect(emailHash("a@example.com")).not.toBe(first);
  });

  it("emailColumns returns the normalized address with its hash", () => {
    expect(emailColumns(" Sari@Example.com ")).toEqual({ email: "sari@example.com", emailHash: emailHash("sari@example.com") });
    expect(normalizeEmail(" X@Y.Z ")).toBe("x@y.z");
  });
});

describe("key configuration", () => {
  it("refuses to run in production without a key", () => {
    delete process.env.EMAIL_ENCRYPTION_KEY;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    expect(() => encryptEmail("a@example.com")).toThrow(/EMAIL_ENCRYPTION_KEY is not set/);
  });

  it("rejects a key that is too short", () => {
    process.env.EMAIL_ENCRYPTION_KEY = Buffer.alloc(8).toString("base64");
    expect(() => encryptEmail("a@example.com")).toThrow(/at least 32 bytes/);
  });
});
