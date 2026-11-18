"use client";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { timelineYears, type TimelineWindow } from "@/lib/scheduling/timeline";
import { formatScheduleDate, formatScheduleDay } from "@/lib/scheduling/format";
import {
  isWorkingDate,
  type ScheduledTask,
  type SchedulePlan,
} from "@peregrine/scheduling";
import { linkGeometry, type LinkEnd } from "@/lib/scheduling/links";
import { HEADER_HEIGHT, ROW_HEIGHT } from "./schedule-layout";

// Shared by every scale so switching views keeps the chart width; narrower panes scroll horizontally.
const MIN_CHART_WIDTH = 1400;
// Below this many px per day, weekend stripes turn into noise (e.g. the 1-year view).
const MIN_SHADING_SCALE = 6;
const CHIP_WIDTH = 72;

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function Gantt({
  tasks,
  critical,
  cpmAvailable,
  window,
  plan,
  targetDate,
  hoveredId,
  onHover,
  onJump,
  links = true,
}: {
  /** Exactly the rows the task grid renders, in the same order. */
  tasks: ScheduledTask[];
  critical: boolean;
  cpmAvailable: boolean;
  window: TimelineWindow;
  plan: SchedulePlan;
  targetDate: string | null;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onJump: (date: string) => void;
  /** Draw dependency connectors between predecessors and successors. */
  links?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [paneWidth, setPaneWidth] = useState(420);
  useEffect(() => {
    const node = container.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const size = Math.round(entries[0].contentRect.width);
      if (size > 0) setPaneWidth(size);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const base = Date.parse(window.start + "T00:00:00Z");
  const width = Math.max(paneWidth, MIN_CHART_WIDTH),
    { days } = window,
    scale = width / days,
    height = HEADER_HEIGHT + tasks.length * ROW_HEIGHT;
  const dayX = (date: string) =>
    ((Date.parse(date.slice(0, 10) + "T00:00:00Z") - base) / 86400000) * scale;
  const x = (date: string) => {
    const clock = Number(date.slice(11, 13)) * 60 + Number(date.slice(14, 16));
    return dayX(date) + Math.max(0, Math.min(1, (clock - 480) / 540)) * scale;
  };
  const shading = (top: number, bottom: number) =>
    scale < MIN_SHADING_SCALE
      ? null
      : Array.from({ length: days }, (_, i) => {
          const date = new Date(base + i * 86400000).toISOString().slice(0, 10);
          return isWorkingDate(date, plan.calendar.holidays) ? null : (
            <rect
              key={date}
              x={i * scale}
              y={top}
              width={scale}
              height={bottom - top}
              fill="var(--muted)"
            />
          );
        });
  const bands =
    window.view === "year"
      ? timelineYears(window)
      : window.view === "months"
        ? []
        : window.months;
  const singleRow = window.view === "months";
  const today = localToday();
  // Bar geometry used by connectors; must match the shapes drawn per row below.
  const ends = new Map<string, LinkEnd & { critical: boolean }>();
  tasks.forEach((task, i) => {
    const mid = HEADER_HEIGHT + i * ROW_HEIGHT + ROW_HEIGHT / 2,
      start = x(task.startDate);
    ends.set(
      task.id,
      task.duration === 0 && !task.summary
        ? { start: start - 9, end: start + 9, mid, half: 10, center: start, critical: task.critical }
        : {
            start,
            end: start + Math.max(3, x(task.finishDate) - start),
            mid,
            half: 9,
            critical: task.critical,
          },
    );
  });
  const connectors = links
    ? tasks.flatMap((task) =>
        task.predecessors.flatMap((link) => {
          const a = ends.get(link.taskId),
            b = ends.get(task.id);
          // Hidden (collapsed) predecessors have no row to connect from.
          if (!a || !b) return [];
          const hot = critical && cpmAvailable && a.critical && b.critical;
          return [{ key: `${link.taskId}-${task.id}`, hot, ...linkGeometry(link.type, a, b, ROW_HEIGHT) }];
        }),
      )
    : [];
  const markers = [
    targetDate && targetDate >= window.start && targetDate < window.end
      ? {
          key: "target",
          // The target is a finish date: draw at the end of that day.
          x: dayX(targetDate) + scale,
          color: "var(--color-amber-600, #d97706)",
          dash: "6 4",
          label: `Target ${formatScheduleDate(targetDate)}`,
        }
      : null,
    today >= window.start && today < window.end
      ? {
          key: "today",
          x: dayX(today) + scale / 2,
          color: "var(--color-blue-600, #2563eb)",
          dash: "2 4",
          label: `Today ${formatScheduleDate(today)}`,
        }
      : null,
  ].filter((m) => m !== null);
  const jumpKey = (date: string) => (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onJump(date);
    }
  };
  return (
    <div ref={container} className="min-w-[360px]">
      <div
        style={{ width }}
        data-range-start={window.start}
        data-range-end={window.end}
        data-window-days={days}
        data-timeline-view={window.view}
        className="text-foreground"
        role="img"
        aria-label="Project Gantt chart with calendar dates"
      >
        <svg
          width={width}
          height={HEADER_HEIGHT}
          viewBox={`0 0 ${width} ${HEADER_HEIGHT}`}
          className="sticky top-0 z-10 block"
        >
          <rect width={width} height={HEADER_HEIGHT} fill="var(--background)" />
          {shading(0, HEADER_HEIGHT)}
          {bands.map((band) => {
            const left = dayX(band.date),
              right = dayX(band.end);
            return (
              <g key={band.date}>
                {window.view === "year" && (
                  <line x1={left} x2={left} y1={0} y2={20} stroke="var(--border)" />
                )}
                {right - left >= 48 && (
                  <text
                    x={(left + right) / 2}
                    y={13}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={window.view === "year" ? 600 : 400}
                    fill="currentColor"
                  >
                    {band.label}
                  </text>
                )}
              </g>
            );
          })}
          {window.ticks.map((tick) => {
            const left = dayX(tick.date),
              right = dayX(tick.end);
            return (
              <g key={tick.date} data-timeline-tick={tick.date}>
                <title>{tick.date}</title>
                <line
                  x1={left}
                  x2={left}
                  y1={singleRow ? 0 : 20}
                  y2={HEADER_HEIGHT}
                  stroke="var(--border)"
                />
                <text
                  x={(left + right) / 2}
                  y={singleRow ? 29 : 35}
                  textAnchor="middle"
                  fontSize={window.view === "days" ? 9 : 10}
                  fill="currentColor"
                >
                  {tick.label}
                </text>
              </g>
            );
          })}
          {markers.map((marker) => (
            <path
              key={marker.key}
              d={`M${marker.x - 5},${HEADER_HEIGHT}l5,-7l5,7Z`}
              fill={marker.color}
            >
              <title>{marker.label}</title>
            </path>
          ))}
          <line
            x1={0}
            x2={width}
            y1={HEADER_HEIGHT - 0.5}
            y2={HEADER_HEIGHT - 0.5}
            stroke="var(--border)"
          />
        </svg>
        <svg
          width={width}
          height={height - HEADER_HEIGHT}
          viewBox={`0 ${HEADER_HEIGHT} ${width} ${height - HEADER_HEIGHT}`}
          className="block"
          onMouseLeave={() => onHover(null)}
        >
          <rect
            y={HEADER_HEIGHT}
            width={width}
            height={height - HEADER_HEIGHT}
            fill="var(--background)"
          />
          {shading(HEADER_HEIGHT, height)}
          {window.ticks.map((tick) => (
            <line
              key={tick.date}
              x1={dayX(tick.date)}
              x2={dayX(tick.date)}
              y1={HEADER_HEIGHT}
              y2={height}
              stroke="var(--border)"
            />
          ))}
          {tasks.map((task, i) => {
            const start = x(task.startDate),
              end = x(task.finishDate),
              y = HEADER_HEIGHT + i * ROW_HEIGHT,
              mid = y + ROW_HEIGHT / 2,
              color =
                critical && cpmAvailable && task.critical
                  ? "var(--destructive)"
                  : "var(--primary)";
            const before = end < 0,
              after = start > width;
            return (
              <g
                key={task.id}
                data-gantt-row={task.id}
                onMouseEnter={() => onHover(task.id)}
              >
                <title>
                  {task.name}: {formatScheduleDate(task.startDate)} →{" "}
                  {formatScheduleDate(task.finishDate)};{" "}
                  {task.mode === "manual"
                    ? "fixed dates"
                    : `float ${task.float ?? "unavailable"} working days`}
                </title>
                <rect
                  y={y}
                  width={width}
                  height={ROW_HEIGHT}
                  fill={hoveredId === task.id ? "var(--primary)" : "transparent"}
                  fillOpacity={hoveredId === task.id ? 0.07 : 0}
                />
                <line
                  x1={0}
                  x2={width}
                  y1={y + ROW_HEIGHT - 0.5}
                  y2={y + ROW_HEIGHT - 0.5}
                  stroke="var(--border)"
                />
                {before || after ? (
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label={`Show ${task.name} (${formatScheduleDate(task.startDate)})`}
                    data-offscreen={before ? "before" : "after"}
                    className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-ring"
                    onClick={() => onJump(task.startDate)}
                    onKeyDown={jumpKey(task.startDate)}
                  >
                    <rect
                      x={before ? 4 : width - CHIP_WIDTH - 4}
                      y={mid - 10}
                      width={CHIP_WIDTH}
                      height={20}
                      rx={10}
                      fill="var(--muted)"
                      stroke="var(--border)"
                      strokeWidth={1.5}
                    />
                    <text
                      x={before ? 4 + CHIP_WIDTH / 2 : width - 4 - CHIP_WIDTH / 2}
                      y={mid + 3.5}
                      textAnchor="middle"
                      fontSize={10}
                      fill="var(--muted-foreground)"
                    >
                      {before
                        ? `◀ ${formatScheduleDay(task.finishDate)}`
                        : `${formatScheduleDay(task.startDate)} ▶`}
                    </text>
                  </g>
                ) : task.summary ? (
                  <path
                    d={`M${start},${y + 16}H${Math.max(start + 4, end)}V${y + 28}L${Math.max(start + 4, end) - 5},${y + 22}H${start + 5}L${start},${y + 28}Z`}
                    fill={color}
                  />
                ) : task.duration === 0 ? (
                  <path
                    d={`M${start},${y + 14}l9,10l-9,10l-9,-10Z`}
                    fill={color}
                  />
                ) : (
                  <rect
                    x={start}
                    y={y + 15}
                    width={Math.max(3, end - start)}
                    height={18}
                    rx={3}
                    fill={color}
                    opacity={task.mode === "manual" ? 0.6 : 0.85}
                  />
                )}
              </g>
            );
          })}
          {/* Above the rows so the hover tint never hides a connector. */}
          <g data-links aria-hidden="true" pointerEvents="none">
            {connectors.map((link) => (
              <g key={link.key}>
                <path
                  d={link.d}
                  fill="none"
                  stroke={link.hot ? "var(--destructive)" : "var(--muted-foreground)"}
                  strokeOpacity={0.75}
                  strokeWidth={1.25}
                />
                <path
                  d={link.arrow}
                  fill={link.hot ? "var(--destructive)" : "var(--muted-foreground)"}
                />
              </g>
            ))}
          </g>
          {markers.map((marker) => (
            <line
              key={marker.key}
              data-marker={marker.key}
              x1={marker.x}
              x2={marker.x}
              y1={HEADER_HEIGHT}
              y2={height}
              stroke={marker.color}
              strokeWidth={1.5}
              strokeDasharray={marker.dash}
              pointerEvents="none"
            />
          ))}
        </svg>
      </div>
    </div>
  );
}
