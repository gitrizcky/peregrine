import { describe, expect, it } from "vitest";
import { normalizeLinkInput } from "./editor-link-field";

describe("normalizeLinkInput", () => {
  it("treats empty input as removing the link", () => {
    expect(normalizeLinkInput("")).toBe("");
    expect(normalizeLinkInput("   ")).toBe("");
  });
  it("adds https to bare domains and hosts with a port", () => {
    expect(normalizeLinkInput("example.com")).toBe("https://example.com");
    expect(normalizeLinkInput("example.com/a?b=1")).toBe("https://example.com/a?b=1");
    expect(normalizeLinkInput("localhost:3000")).toBe("https://localhost:3000");
    expect(normalizeLinkInput("example.com:8080/x")).toBe("https://example.com:8080/x");
  });
  it("keeps explicit http, https and mailto links", () => {
    expect(normalizeLinkInput("https://a.com/x")).toBe("https://a.com/x");
    expect(normalizeLinkInput("http://a.com")).toBe("http://a.com");
    expect(normalizeLinkInput("mailto:a@b.co")).toBe("mailto:a@b.co");
  });
  it("turns a bare email into mailto, not a user@host URL", () => {
    expect(normalizeLinkInput("user@example.com")).toBe("mailto:user@example.com");
  });
  it("rejects relative, protocol-relative, script, data, and malformed input", () => {
    for (const value of ["/internal", "//evil.com", "#frag", "javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,x", "vbscript:x", "tel:123", "a b"]) {
      expect(normalizeLinkInput(value), value).toBeNull();
    }
  });
});
