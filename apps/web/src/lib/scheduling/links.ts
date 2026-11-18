// Dependency connector geometry shared by the on-screen Gantt and the slide export,
// drawn in the MS Project style: elbow lines that end in an arrowhead on the successor.
export type LinkType = "FS" | "SS" | "FF" | "SF";
/** Horizontal extent and vertical centre of a bar (or milestone diamond) in chart pixels. */
export type LinkEnd = {
  start: number;
  end: number;
  mid: number;
  half: number;
  /** Set for milestones: lines land on the diamond's centre. */
  center?: number;
};
export type LinkGeometry = { d: string; arrow: string };

const GAP = 8;
const INSET = 6;

function head(x: number, y: number, dir: "right" | "left" | "down" | "up", size: number) {
  const s = size,
    l = size * 1.6;
  switch (dir) {
    case "right":
      return `M${x},${y}l${-l},${-s}v${2 * s}Z`;
    case "left":
      return `M${x},${y}l${l},${-s}v${2 * s}Z`;
    case "down":
      return `M${x},${y}l${-s},${-l}h${2 * s}Z`;
    case "up":
      return `M${x},${y}l${-s},${l}h${2 * s}Z`;
  }
}
const r = (n: number) => Math.round(n * 10) / 10;

/**
 * Path from predecessor `a` to successor `b`. `rowHeight` is used to route a line between rows
 * when the successor starts before the predecessor's anchor point.
 */
export function linkGeometry(
  type: LinkType,
  a: LinkEnd,
  b: LinkEnd,
  rowHeight: number,
  arrowSize = 3.5,
): LinkGeometry {
  const below = b.mid >= a.mid;
  // Row boundary just past the predecessor's row, on the side of the successor.
  const between = a.mid + (below ? rowHeight / 2 : -rowHeight / 2);
  if (type === "FS") {
    const x1 = a.end;
    if (b.start >= x1 - 2) {
      // Right from the finish, then down (or up) into the successor's top edge.
      const x =
        b.center !== undefined && b.center >= x1 + 2
          ? b.center
          : Math.max(x1, b.start) + INSET;
      const tip = below ? b.mid - b.half : b.mid + b.half;
      return {
        d: `M${r(x1)},${r(a.mid)}H${r(x)}V${r(tip)}`,
        arrow: head(r(x), r(tip), below ? "down" : "up", arrowSize),
      };
    }
    // Successor starts earlier: loop around through the gap between rows into its left side.
    return {
      d: `M${r(x1)},${r(a.mid)}h${GAP}V${r(between)}H${r(b.start - GAP)}V${r(b.mid)}H${r(b.start)}`,
      arrow: head(r(b.start), r(b.mid), "right", arrowSize),
    };
  }
  if (type === "SS") {
    const x = Math.min(a.start, b.start) - GAP;
    return {
      d: `M${r(a.start)},${r(a.mid)}H${r(x)}V${r(b.mid)}H${r(b.start)}`,
      arrow: head(r(b.start), r(b.mid), "right", arrowSize),
    };
  }
  if (type === "FF") {
    const x = Math.max(a.end, b.end) + GAP;
    return {
      d: `M${r(a.end)},${r(a.mid)}H${r(x)}V${r(b.mid)}H${r(b.end)}`,
      arrow: head(r(b.end), r(b.mid), "left", arrowSize),
    };
  }
  // SF: from the predecessor's start, around to the successor's finish.
  return {
    d: `M${r(a.start)},${r(a.mid)}h${-GAP}V${r(between)}H${r(b.end + GAP)}V${r(b.mid)}H${r(b.end)}`,
    arrow: head(r(b.end), r(b.mid), "left", arrowSize),
  };
}
