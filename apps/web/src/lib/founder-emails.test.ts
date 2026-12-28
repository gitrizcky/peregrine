import { describe, expect, it } from "vitest";
import { isFounderEmail } from "./founder-emails";

describe("founder emails", () => {
  it("matches listed emails only, in any case", () => {
    const list = " Owner@Example.com, second@example.com ";
    expect(isFounderEmail("owner@example.com", list)).toBe(true);
    expect(isFounderEmail("SECOND@example.com", list)).toBe(true);
    expect(isFounderEmail("third@example.com", list)).toBe(false);
    expect(isFounderEmail("example.com", list)).toBe(false);
  });

  it("allows nobody when the list is empty", () => {
    for (const list of ["", " ", ",", "*", undefined]) expect(isFounderEmail("owner@example.com", list ?? "")).toBe(false);
    expect(isFounderEmail("", "")).toBe(false);
  });
});
