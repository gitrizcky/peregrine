// Renders the schedule as self-contained 16:9 SVG slides for PowerPoint.
// Self-contained means: hex colours only (no CSS variables or oklch) and a system font stack,
// because an SVG rasterised through <img> cannot load web fonts and PowerPoint ignores CSS vars.
import { isWorkingDate } from "@peregrine/scheduling";
import { linkGeometry, type LinkEnd, type LinkType } from "./links";

export const SLIDE_WIDTH = 1920;
export const SLIDE_HEIGHT = 1080;
export const SLIDE_FONT = `"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif`;

const DAY = 86_400_000;
const MARGIN = 56;
const TABLE_TOP = 168;
const HEADER = 56;
const BODY_TOP = TABLE_TOP + HEADER;
const BODY_BOTTOM = SLIDE_HEIGHT - 88;
const BODY = BODY_BOTTOM - BODY_TOP;
const MIN_ROW = 34;
const MAX_ROW = 64;
export const ROWS_PER_SLIDE = Math.floor(BODY / MIN_ROW);
const COLUMNS = { wbs: 64, name: 440, start: 136, finish: 136, days: 72 };
const TABLE_WIDTH = Object.values(COLUMNS).reduce((a, b) => a + b, 0);
const CHART_LEFT = MARGIN + TABLE_WIDTH + 24;
const CHART_RIGHT = SLIDE_WIDTH - MARGIN;
const COLOR = {
  background: "#ffffff",
  foreground: "#18211d",
  muted: "#59675f",
  border: "#dce5df",
  grid: "#e8eeea",
  shade: "#f1f5f2",
  zebra: "#f8faf9",
  primary: "#087f5b",
  summary: "#18211d",
  critical: "#c4372b",
  target: "#d97706",
  today: "#2563eb",
  link: "#59675f",
};

export type ExportRow = {
  /** Only needed to draw dependency connectors. */
  id?: string;
  predecessors?: { taskId: string; type: LinkType }[];
  wbs: string;
  name: string;
  depth: number;
  start: string;
  finish: string;
  duration: number;
  summary: boolean;
  critical: boolean;
  manual: boolean;
};
export type ExportModel = {
  title: string;
  rows: ExportRow[];
  holidays: string[];
  targetDate: string | null;
  forecast: string | null;
  today: string;
  critical: boolean;
  /** Draw dependency connectors (both ends must be on the same slide). */
  links?: boolean;
  /** Half-open YYYY-MM-DD range. Omit to fit the whole project. */
  range?: { start: string; end: string };
};
/** Width in px of `text` at `size` px and `weight` in SLIDE_FONT. */
export type Measure = (text: string, size: number, weight: number) => number;

const dayNumber = (date: string) =>
  Date.parse(date.slice(0, 10) + "T00:00:00Z") / DAY;
const isoDay = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
const fmt = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" });
  return (day: number) => format.format(day * DAY);
};
const cellDate = fmt({ day: "2-digit", month: "short", year: "2-digit" });
const longDate = fmt({ day: "2-digit", month: "short", year: "numeric" });
const shortDate = fmt({ day: "2-digit", month: "short" });
const monthYear = fmt({ month: "short", year: "numeric" });
const monthOnly = fmt({ month: "short" });

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (value: number) => Math.round(value * 100) / 100;

function ellipsize(measure: Measure, text: string, max: number, size: number, weight = 400) {
  if (measure(text, size, weight) <= max) return text;
  let low = 0,
    high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (measure(text.slice(0, mid) + "…", size, weight) <= max) low = mid;
    else high = mid - 1;
  }
  return text.slice(0, low).trimEnd() + "…";
}

type Unit = "day" | "week" | "month";
function axis(model: ExportModel) {
  let first: number, last: number;
  if (model.range) {
    first = dayNumber(model.range.start);
    last = dayNumber(model.range.end);
  } else {
    const starts = model.rows.map((r) => dayNumber(r.start)),
      finishes = model.rows.map((r) => dayNumber(r.finish));
    first = starts.length ? Math.min(...starts) : dayNumber(model.today);
    last = (finishes.length ? Math.max(...finishes) : first) + 1;
  }
  const span = Math.max(1, last - first);
  const unit: Unit = span <= 45 ? "day" : span <= 182 ? "week" : "month";
  if (!model.range) {
    if (unit === "day") {
      first -= 1;
      last += 1;
    } else if (unit === "week") {
      first -= (new Date(first * DAY).getUTCDay() + 6) % 7;
      last += (7 - ((new Date(last * DAY).getUTCDay() + 6) % 7)) % 7;
    } else {
      const a = new Date(first * DAY),
        b = new Date((last - 1) * DAY);
      first = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1) / DAY;
      last = Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 1) / DAY;
    }
  }
  const ticks: { day: number; end: number; label: string }[] = [];
  if (unit === "month") {
    for (let day = first; day < last; ) {
      const d = new Date(day * DAY);
      const end = Math.min(last, Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / DAY);
      ticks.push({ day, end, label: monthOnly(day) });
      day = end;
    }
  } else {
    const step = unit === "day" ? 1 : 7;
    for (let day = first; day < last; day += step)
      ticks.push({
        day,
        end: Math.min(last, day + step),
        label: unit === "day" ? String(new Date(day * DAY).getUTCDate()).padStart(2, "0") : shortDate(day),
      });
  }
  // Top band: months for day/week scales, years for the month scale.
  const bands: { day: number; end: number; label: string }[] = [];
  for (let day = first; day < last; ) {
    const d = new Date(day * DAY);
    const end = Math.min(
      last,
      unit === "month"
        ? Date.UTC(d.getUTCFullYear() + 1, 0, 1) / DAY
        : Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / DAY,
    );
    bands.push({ day, end, label: unit === "month" ? String(d.getUTCFullYear()) : monthYear(day) });
    day = end;
  }
  const scale = (CHART_RIGHT - CHART_LEFT) / (last - first);
  return { first, last, unit, ticks, bands, scale };
}

/** One SVG string per slide; schedules taller than ROWS_PER_SLIDE spill onto more slides. */
export function buildScheduleSlides(model: ExportModel, measure: Measure): string[] {
  const { first, last, unit, ticks, bands, scale } = axis(model);
  const dayX = (day: number) => CHART_LEFT + (day - first) * scale;
  const timeX = (iso: string) => {
    const clock = Number(iso.slice(11, 13) || 8) * 60 + Number(iso.slice(14, 16) || 0);
    return dayX(dayNumber(iso) + Math.max(0, Math.min(1, (clock - 480) / 540)));
  };
  const pageCount = Math.max(1, Math.ceil(model.rows.length / ROWS_PER_SLIDE));
  const perPage = Math.ceil(model.rows.length / pageCount) || 1;
  const rowHeight = Math.max(MIN_ROW, Math.min(MAX_ROW, BODY / perPage));
  const fontSize = rowHeight >= 44 ? 22 : 20;
  const range = `${longDate(first)} – ${longDate(last - 1)}`;
  const facts = [
    range,
    model.targetDate && `Target ${longDate(dayNumber(model.targetDate))}`,
    model.forecast && `Forecast ${longDate(dayNumber(model.forecast))}`,
  ].filter(Boolean);
  const late =
    model.targetDate && model.forecast && model.forecast.slice(0, 10) > model.targetDate;

  const pages: string[] = [];
  for (let page = 0; page < pageCount; page++) {
    const rows = model.rows.slice(page * perPage, (page + 1) * perPage);
    const out: string[] = [];
    const push = (s: string) => out.push(s);
    const bodyEnd = BODY_TOP + rows.length * rowHeight;
    push(`<rect width="${SLIDE_WIDTH}" height="${SLIDE_HEIGHT}" fill="${COLOR.background}"/>`);
    // Title block
    push(
      `<text x="${MARGIN}" y="${MARGIN + 34}" font-size="40" font-weight="700" fill="${COLOR.foreground}">${escape(
        ellipsize(measure, model.title, SLIDE_WIDTH - MARGIN * 2 - 240, 40, 700),
      )}</text>`,
    );
    push(
      `<text x="${MARGIN}" y="${MARGIN + 78}" font-size="22" fill="${COLOR.muted}">${escape(
        ["Project schedule", ...facts].join("  ·  "),
      )}</text>`,
    );
    if (late)
      push(
        `<text x="${SLIDE_WIDTH - MARGIN}" y="${MARGIN + 78}" text-anchor="end" font-size="22" font-weight="600" fill="${COLOR.target}">Forecast exceeds target</text>`,
      );
    // Zebra rows across table and chart
    rows.forEach((_, i) => {
      if (i % 2)
        push(
          `<rect x="${MARGIN}" y="${n(BODY_TOP + i * rowHeight)}" width="${CHART_RIGHT - MARGIN}" height="${n(rowHeight)}" fill="${COLOR.zebra}"/>`,
        );
    });
    // Non-working days (only when a day is wide enough to read as a column)
    if (scale >= 6)
      for (let day = first; day < last; day++)
        if (!isWorkingDate(isoDay(day), model.holidays))
          push(
            `<rect x="${n(dayX(day))}" y="${TABLE_TOP + HEADER / 2}" width="${n(scale)}" height="${n(bodyEnd - TABLE_TOP - HEADER / 2)}" fill="${COLOR.shade}"/>`,
          );
    // Table header
    let cx = MARGIN;
    const headers: [keyof typeof COLUMNS, string, "start" | "end"][] = [
      ["wbs", "WBS", "start"],
      ["name", "Task", "start"],
      ["start", "Start", "start"],
      ["finish", "Finish", "start"],
      ["days", "Days", "end"],
    ];
    const columnX: Record<string, number> = {};
    for (const [key, label, anchor] of headers) {
      columnX[key] = cx;
      push(
        `<text x="${anchor === "end" ? cx + COLUMNS[key] - 8 : cx + 8}" y="${BODY_TOP - 16}" text-anchor="${anchor}" font-size="18" font-weight="600" fill="${COLOR.muted}">${label}</text>`,
      );
      cx += COLUMNS[key];
    }
    // Timeline header
    for (const band of bands) {
      const left = dayX(band.day),
        right = dayX(band.end);
      push(`<line x1="${n(left)}" x2="${n(left)}" y1="${TABLE_TOP}" y2="${TABLE_TOP + HEADER / 2}" stroke="${COLOR.border}"/>`);
      if (right - left >= measure(band.label, 16, 600) + 8)
        push(
          `<text x="${n((left + right) / 2)}" y="${TABLE_TOP + 20}" text-anchor="middle" font-size="16" font-weight="600" fill="${COLOR.foreground}">${escape(band.label)}</text>`,
        );
    }
    const tickWidth = Math.min(...ticks.map((t) => dayX(t.end) - dayX(t.day)));
    const labelWidth = Math.max(...ticks.map((t) => measure(t.label, 16, 400))) + 10;
    const every = Math.max(1, Math.ceil(labelWidth / Math.max(1, tickWidth)));
    ticks.forEach((tick, i) => {
      const left = dayX(tick.day),
        right = dayX(tick.end);
      push(`<line x1="${n(left)}" x2="${n(left)}" y1="${TABLE_TOP + HEADER / 2}" y2="${n(bodyEnd)}" stroke="${COLOR.grid}"/>`);
      if (i % every === 0)
        push(
          `<text x="${n(every > 1 ? left + 4 : (left + right) / 2)}" y="${BODY_TOP - 10}" text-anchor="${every > 1 ? "start" : "middle"}" font-size="16" fill="${COLOR.muted}">${escape(tick.label)}</text>`,
        );
    });
    push(`<line x1="${MARGIN}" x2="${CHART_RIGHT}" y1="${BODY_TOP}" y2="${BODY_TOP}" stroke="${COLOR.foreground}" stroke-opacity="0.35"/>`);
    push(`<line x1="${CHART_LEFT}" x2="${CHART_LEFT}" y1="${TABLE_TOP}" y2="${n(bodyEnd)}" stroke="${COLOR.border}"/>`);
    push(`<line x1="${CHART_RIGHT}" x2="${CHART_RIGHT}" y1="${TABLE_TOP}" y2="${n(bodyEnd)}" stroke="${COLOR.border}"/>`);
    // Rows
    const ends = new Map<string, LinkEnd & { critical: boolean }>();
    push(`<clipPath id="chart"><rect x="${CHART_LEFT}" y="${BODY_TOP}" width="${CHART_RIGHT - CHART_LEFT}" height="${n(bodyEnd - BODY_TOP)}"/></clipPath>`);
    rows.forEach((row, i) => {
      const top = BODY_TOP + i * rowHeight,
        mid = top + rowHeight / 2,
        baseline = mid + fontSize * 0.35,
        weight = row.summary ? 700 : 400;
      push(`<line x1="${MARGIN}" x2="${CHART_RIGHT}" y1="${n(top + rowHeight)}" y2="${n(top + rowHeight)}" stroke="${COLOR.grid}"/>`);
      push(`<text x="${columnX.wbs + 8}" y="${n(baseline)}" font-size="${fontSize - 2}" fill="${COLOR.muted}">${escape(row.wbs)}</text>`);
      const indent = Math.min(row.depth, 6) * 20;
      push(
        `<text x="${columnX.name + 8 + indent}" y="${n(baseline)}" font-size="${fontSize}" font-weight="${weight}" fill="${COLOR.foreground}">${escape(
          ellipsize(measure, row.name, COLUMNS.name - 16 - indent, fontSize, weight),
        )}</text>`,
      );
      push(`<text x="${columnX.start + 8}" y="${n(baseline)}" font-size="${fontSize - 2}" fill="${COLOR.foreground}">${cellDate(dayNumber(row.start))}</text>`);
      push(`<text x="${columnX.finish + 8}" y="${n(baseline)}" font-size="${fontSize - 2}" fill="${COLOR.foreground}">${cellDate(dayNumber(row.finish))}</text>`);
      push(
        `<text x="${columnX.days + COLUMNS.days - 8}" y="${n(baseline)}" text-anchor="end" font-size="${fontSize - 2}" fill="${COLOR.foreground}">${n(row.duration)}</text>`,
      );
      const color = model.critical && row.critical ? COLOR.critical : row.summary ? COLOR.summary : COLOR.primary;
      const start = timeX(row.start),
        end = Math.max(timeX(row.finish), start + 3);
      const bar = rowHeight * 0.46;
      if (row.id)
        ends.set(
          row.id,
          row.duration === 0 && !row.summary
            ? { start: start - rowHeight * 0.26, end: start + rowHeight * 0.26, mid, half: rowHeight * 0.26, center: start, critical: row.critical }
            : { start, end, mid, half: row.summary ? bar / 3 : bar / 2, critical: row.critical },
        );
      if (row.summary) {
        const y = mid - bar / 3,
          h = bar / 2;
        push(
          `<path clip-path="url(#chart)" d="M${n(start)},${n(y)}H${n(end)}V${n(y + h + 6)}L${n(end - 7)},${n(y + h)}H${n(start + 7)}L${n(start)},${n(y + h + 6)}Z" fill="${color}"/>`,
        );
      } else if (row.duration === 0) {
        const r = rowHeight * 0.26;
        push(`<path clip-path="url(#chart)" d="M${n(start)},${n(mid - r)}l${n(r)},${n(r)}l${n(-r)},${n(r)}l${n(-r)},${n(-r)}Z" fill="${color}"/>`);
        if (start + r + 6 < CHART_RIGHT - 60 && start >= CHART_LEFT)
          push(
            `<text x="${n(start + r + 6)}" y="${n(mid + 6)}" font-size="16" font-weight="600" fill="${COLOR.foreground}">${shortDate(dayNumber(row.start))}</text>`,
          );
      } else
        push(
          `<rect clip-path="url(#chart)" x="${n(start)}" y="${n(mid - bar / 2)}" width="${n(end - start)}" height="${n(bar)}" rx="4" fill="${color}" fill-opacity="${row.manual ? 0.75 : 1}"/>`,
        );
    });
    // Dependency connectors
    let linked = false;
    if (model.links)
      for (const row of rows)
        for (const link of row.predecessors ?? []) {
          const a = ends.get(link.taskId),
            b = row.id ? ends.get(row.id) : undefined;
          if (!a || !b) continue;
          linked = true;
          const color = model.critical && a.critical && b.critical ? COLOR.critical : COLOR.link;
          const g = linkGeometry(link.type, a, b, rowHeight, 5);
          push(`<path clip-path="url(#chart)" d="${g.d}" fill="none" stroke="${color}" stroke-width="2"/>`);
          push(`<path clip-path="url(#chart)" d="${g.arrow}" fill="${color}"/>`);
        }
    // Reference lines
    const marker = (date: string | null, color: string, label: string, dash: string) => {
      if (!date) return;
      const day = dayNumber(date);
      if (day < first || day >= last) return;
      const x = dayX(day + (label === "Today" ? 0.5 : 1));
      push(`<line x1="${n(x)}" x2="${n(x)}" y1="${BODY_TOP}" y2="${n(bodyEnd)}" stroke="${color}" stroke-width="2.5" stroke-dasharray="${dash}"/>`);
      const text = label === "Today" ? "Today" : `${label} ${shortDate(day)}`;
      const width = measure(text, 15, 600) + 12;
      const left = Math.min(Math.max(x - width / 2, CHART_LEFT), CHART_RIGHT - width);
      push(`<rect x="${n(left)}" y="${n(bodyEnd + 6)}" width="${n(width)}" height="24" rx="4" fill="${color}"/>`);
      push(`<text x="${n(left + width / 2)}" y="${n(bodyEnd + 23)}" text-anchor="middle" font-size="15" font-weight="600" fill="#ffffff">${text}</text>`);
    };
    marker(model.targetDate, COLOR.target, "Target", "8 6");
    marker(model.today, COLOR.today, "Today", "2 5");
    // Legend and footer
    const legend: [string, string][] = [
      ["Task", COLOR.primary],
      ["Summary", COLOR.summary],
      ...(model.critical ? ([["Critical path", COLOR.critical]] as [string, string][]) : []),
    ];
    let lx = MARGIN;
    // Legend sits just under the chart (below the marker labels); the footer stays at the bottom.
    const fy = Math.min(SLIDE_HEIGHT - 32, bodyEnd + 64);
    for (const [label, color] of legend) {
      push(`<rect x="${lx}" y="${fy - 13}" width="28" height="14" rx="3" fill="${color}"/>`);
      push(`<text x="${lx + 36}" y="${fy}" font-size="16" fill="${COLOR.muted}">${label}</text>`);
      lx += 36 + measure(label, 16, 400) + 28;
    }
    push(`<path d="M${lx + 9},${fy - 16}l9,9l-9,9l-9,-9Z" fill="${COLOR.primary}"/>`);
    push(`<text x="${lx + 26}" y="${fy}" font-size="16" fill="${COLOR.muted}">Milestone</text>`);
    lx += 26 + measure("Milestone", 16, 400) + 28;
    if (linked) {
      // Elbow with a downward arrow, like the connectors on the chart.
      push(`<path d="M${lx},${fy - 13}H${lx + 18}V${fy - 5}" fill="none" stroke="${COLOR.link}" stroke-width="2"/>`);
      push(`<path d="M${lx + 18},${fy + 1}l-5,-8h10Z" fill="${COLOR.link}"/>`);
      push(`<text x="${lx + 32}" y="${fy}" font-size="16" fill="${COLOR.muted}">Dependency</text>`);
      lx += 32 + measure("Dependency", 16, 400) + 28;
    }
    if (unit === "day" && scale >= 6) {
      push(`<rect x="${lx}" y="${fy - 13}" width="28" height="14" fill="${COLOR.shade}" stroke="${COLOR.border}"/>`);
      push(`<text x="${lx + 36}" y="${fy}" font-size="16" fill="${COLOR.muted}">Non-working day</text>`);
    }
    push(
      `<text x="${SLIDE_WIDTH - MARGIN}" y="${SLIDE_HEIGHT - 32}" text-anchor="end" font-size="16" fill="${COLOR.muted}">${escape(
        `Generated ${longDate(dayNumber(model.today))} · KanbanKita${pageCount > 1 ? `  ·  Slide ${page + 1} of ${pageCount}` : ""}`,
      )}</text>`,
    );
    pages.push(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${SLIDE_WIDTH}" height="${SLIDE_HEIGHT}" viewBox="0 0 ${SLIDE_WIDTH} ${SLIDE_HEIGHT}" font-family='${SLIDE_FONT}'>${out.join("")}</svg>`,
    );
  }
  return pages;
}

/** Canvas-backed text measurement matching what the rasteriser will draw. */
export function canvasMeasure(): Measure {
  const context = document.createElement("canvas").getContext("2d")!;
  return (text, size, weight) => {
    context.font = `${weight} ${size}px ${SLIDE_FONT}`;
    return context.measureText(text).width;
  };
}

/** Rasterise a slide SVG to PNG at `scale`× (2 → 3840×2160). */
export async function rasterizeSlide(svg: string, scale = 2): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = SLIDE_WIDTH * scale;
    canvas.height = SLIDE_HEIGHT * scale;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not render the image."))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
