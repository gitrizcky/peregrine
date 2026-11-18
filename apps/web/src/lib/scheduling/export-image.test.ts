import { describe, expect, it } from "vitest";
import {
  ROWS_PER_SLIDE,
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  buildScheduleSlides,
  type ExportModel,
} from "./export-image";

const measure = (text: string, size: number) => text.length * size * 0.55;
function model(count: number, patch: Partial<ExportModel> = {}): ExportModel {
  return {
    title: "MyTelkomsel Order Tracking Flag",
    holidays: [],
    targetDate: "2026-12-03",
    forecast: "2026-12-04T17:00",
    today: "2026-11-18",
    critical: false,
    rows: Array.from({ length: count }, (_, i) => ({
      wbs: String(i + 1),
      name: `Task <${i + 1}> & a rather long name that needs truncation on the slide`,
      depth: 0,
      start: "2026-11-09T08:00",
      finish: "2026-11-13T17:00",
      duration: 5,
      summary: false,
      critical: false,
      manual: false,
    })),
    ...patch,
  };
}

describe("schedule slide export", () => {
  it("renders a single 16:9 slide for a small schedule", () => {
    const slides = buildScheduleSlides(model(5), measure);
    expect(slides).toHaveLength(1);
    expect(slides[0]).toContain(`viewBox="0 0 ${SLIDE_WIDTH} ${SLIDE_HEIGHT}"`);
    expect(SLIDE_WIDTH / SLIDE_HEIGHT).toBeCloseTo(16 / 9, 5);
    expect(slides[0]).toContain("Forecast exceeds target");
    expect(slides[0]).toContain("&#60;1&#62; &#38;");
    expect(slides[0]).toContain("…");
  });
  it("spills large schedules onto balanced extra slides", () => {
    expect(buildScheduleSlides(model(ROWS_PER_SLIDE), measure)).toHaveLength(1);
    const slides = buildScheduleSlides(model(ROWS_PER_SLIDE * 2 + 1), measure);
    expect(slides).toHaveLength(3);
    expect(slides[2]).toContain("Slide 3 of 3");
  });
  it("uses only portable colours that PowerPoint can render", () => {
    const [svg] = buildScheduleSlides(model(3, { critical: true }), measure);
    expect(svg).not.toMatch(/var\(|oklch|currentColor/);
  });
  it("respects an explicit range and still renders an empty schedule", () => {
    const [svg] = buildScheduleSlides(
      model(0, { range: { start: "2026-11-01", end: "2027-11-01" } }),
      measure,
    );
    expect(svg).toContain("01 Nov 2026 – 31 Oct 2027");
  });
  it("draws dependency connectors between rows on the same slide", () => {
    const base = model(3, { links: true });
    base.rows = base.rows.map((row, i) => ({
      ...row,
      id: `t${i}`,
      start: `2026-11-${String(9 + i * 7).padStart(2, "0")}T08:00`,
      finish: `2026-11-${String(13 + i * 7).padStart(2, "0")}T17:00`,
      predecessors: i ? [{ taskId: `t${i - 1}`, type: "FS" as const }] : [],
    }));
    const [svg] = buildScheduleSlides(base, measure);
    expect(svg.match(/stroke-width="2"\/>/g)?.length).toBeGreaterThanOrEqual(2);
    expect(svg).toContain("Dependency");
    const [plain] = buildScheduleSlides({ ...base, links: false }, measure);
    expect(plain).not.toContain("Dependency");
  });
});
