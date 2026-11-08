import { describe, expect, it } from "vitest";
import { registrationSchema } from "./registration-validation";

const valid = { name: "Guest", email: "guest@example.com", password: "password123" };
describe("registration input", () => {
  it("normalizes email and name without altering the password", () => {
    expect(registrationSchema.parse({ name: " Guest ", email: " Guest@Example.COM ", password: " password123 " }))
      .toEqual({ name: "Guest", email: "guest@example.com", password: " password123 ", template: "software" });
  });
  it("defaults to the software template and accepts known ones", () => {
    expect(registrationSchema.parse(valid).template).toBe("software");
    expect(registrationSchema.parse({ ...valid, template: "sales" }).template).toBe("sales");
  });
  it.each(["", "bad", "user@", "@example.com", "a b@example.com", "a@@example.com", "a@example..com", "a\nb@example.com", `${"a".repeat(250)}@example.com`])("rejects malformed email %j", (email) => {
    expect(registrationSchema.safeParse({ ...valid, email }).success).toBe(false);
  });
  it.each([{ name: " " }, { name: "a".repeat(201) }, { password: "short" }, { password: "a".repeat(1025) }, { email: null }, { template: "unknown" }])("rejects invalid registration fields %j", (fields) => {
    expect(registrationSchema.safeParse({ ...valid, ...fields }).success).toBe(false);
  });
});
