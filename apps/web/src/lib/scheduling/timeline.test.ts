import { describe, expect, it } from "vitest";
import {
  timelineLastDate,
  timelineOffsetFor,
  timelineWindow,
  timelineYears,
} from "./timeline";

describe("fixed schedule timeline windows", () => {
  it("shows 30 consecutive calendar days and moves by complete windows", () => {
    const window = timelineWindow("2027-01-04", "days");
    expect(window).toMatchObject({
      start: "2027-01-04",
      end: "2027-02-03",
      days: 30,
    });
    expect(window.ticks).toHaveLength(30);
    expect(timelineLastDate(window)).toBe("2027-02-02");
    expect(timelineWindow("2027-01-04", "days", 1).start).toBe(window.end);
    expect(timelineWindow("2027-01-04", "days", -1).end).toBe(window.start);
  });
  it("shows exactly 12 Monday-based weeks across the year boundary", () => {
    const window = timelineWindow("2027-01-03", "weeks");
    expect(window).toMatchObject({
      start: "2026-12-28",
      end: "2027-03-22",
      days: 84,
    });
    expect(window.ticks).toHaveLength(12);
    expect(window.ticks[1].date).toBe("2027-01-04");
    expect(timelineWindow("2027-01-03", "weeks", 1).start).toBe(window.end);
    expect(timelineWindow("2027-01-03", "weeks", -1).end).toBe(window.start);
  });
  it("uses three real calendar months rather than 90 fixed days", () => {
    const window = timelineWindow("2024-02-29", "months");
    expect(window).toMatchObject({
      start: "2024-02-01",
      end: "2024-05-01",
      days: 90,
    });
    expect(window.ticks.map((tick) => tick.date)).toEqual([
      "2024-02-01",
      "2024-03-01",
      "2024-04-01",
    ]);
    expect(timelineWindow("2024-02-29", "months", 1)).toMatchObject({
      start: "2024-05-01",
      end: "2024-08-01",
      days: 92,
    });
    expect(timelineWindow("2024-02-29", "months", -1).end).toBe(window.start);
  });
  it("aligns month ends and keeps leap-day and DST boundaries in calendar time", () => {
    expect(timelineWindow("2027-01-31", "months", 1).start).toBe("2027-04-01");
    expect(timelineWindow("2024-02-20", "days").end).toBe("2024-03-21");
    expect(timelineWindow("2024-03-10", "days").end).toBe("2024-04-09");
  });
  it("creates bounded month bands for partial first and last months", () => {
    const window = timelineWindow("2027-01-28", "days");
    expect(window.months).toEqual([
      { date: "2027-01-28", end: "2027-02-01", label: "Jan 2027" },
      { date: "2027-02-01", end: "2027-02-27", label: "Feb 2027" },
    ]);
  });
  it("shows twelve calendar months from the project start month for the 1-year view", () => {
    const window = timelineWindow("2026-11-09", "year");
    expect(window).toMatchObject({
      start: "2026-11-01",
      end: "2027-11-01",
      days: 365,
    });
    expect(window.ticks).toHaveLength(12);
    expect(window.ticks[0]).toMatchObject({ date: "2026-11-01", label: "Nov" });
    expect(timelineYears(window).map((y) => y.label)).toEqual(["2026", "2027"]);
    expect(timelineWindow("2026-11-09", "year", 1).start).toBe(window.end);
    expect(timelineWindow("2026-11-09", "year", -1).end).toBe(window.start);
    expect(timelineWindow("2024-01-15", "year").days).toBe(366);
  });
  it("finds the window offset that contains a date for every view", () => {
    for (const view of ["days", "weeks", "months", "year"] as const)
      for (const date of ["2026-08-30", "2026-11-09", "2027-02-14", "2028-06-01"]) {
        const offset = timelineOffsetFor("2026-11-09", view, date);
        const window = timelineWindow("2026-11-09", view, offset);
        expect(window.start <= date && date < window.end).toBe(true);
      }
  });
});
