import { describe, expect, it } from "vitest";
import { INDONESIA_PUBLIC_HOLIDAYS, isWorkingDate, withPublicHolidays } from "./index";

describe("Indonesian public holidays", () => {
  it("lists 17 dates for 2026 and 18 for 2027, all valid ISO days", () => {
    const dates = INDONESIA_PUBLIC_HOLIDAYS.map((h) => h.date);
    expect(dates.filter((d) => d.startsWith("2026"))).toHaveLength(17);
    expect(dates.filter((d) => d.startsWith("2027"))).toHaveLength(18);
    for (const d of dates)
      expect(new Date(d + "T00:00:00Z").toISOString().slice(0, 10)).toBe(d);
  });

  it("merges into custom holidays without duplicates", () => {
    const merged = withPublicHolidays(["2026-12-24", "2026-12-25"]);
    expect(merged).toContain("2026-12-24");
    expect(merged.filter((d) => d === "2026-12-25")).toHaveLength(1);
    expect(merged).toEqual([...merged].sort());
    expect(isWorkingDate("2027-01-05", merged)).toBe(false);
  });
});
