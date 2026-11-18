import { describe, expect, it } from "vitest";
import { linkGeometry } from "./links";

const a = { start: 100, end: 200, mid: 24, half: 9 };
const later = { start: 200, end: 260, mid: 72, half: 9 };

describe("dependency connectors", () => {
  it("drops a finish-to-start line into the top of a later successor", () => {
    const { d, arrow } = linkGeometry("FS", a, later, 48);
    expect(d).toBe("M200,24H206V63");
    expect(arrow.startsWith("M206,63")).toBe(true);
  });
  it("lands on a milestone diamond's centre", () => {
    const milestone = { start: 291, end: 309, mid: 72, half: 10, center: 300 };
    expect(linkGeometry("FS", a, milestone, 48).d).toBe("M200,24H300V62");
  });
  it("points up when the successor sits above its predecessor", () => {
    const { d } = linkGeometry("FS", { ...a, mid: 120 }, later, 48);
    expect(d).toBe("M200,120H206V81");
  });
  it("routes between rows into the left side when the successor starts earlier", () => {
    const { d, arrow } = linkGeometry("FS", a, { ...later, start: 150 }, 48);
    expect(d).toBe("M200,24h8V48H142V72H150");
    expect(arrow.startsWith("M150,72")).toBe(true);
  });
  it("draws start-to-start on the left and finish-to-finish on the right", () => {
    expect(linkGeometry("SS", a, later, 48).d).toBe("M100,24H92V72H200");
    expect(linkGeometry("FF", a, later, 48).d).toBe("M200,24H268V72H260");
    expect(linkGeometry("SF", a, later, 48).d).toBe("M100,24h-8V48H268V72H260");
  });
});
