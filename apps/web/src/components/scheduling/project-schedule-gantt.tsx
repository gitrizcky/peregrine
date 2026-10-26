"use client";
import { useEffect, useRef, useState } from "react";
import type { TimelineWindow } from "@/lib/scheduling/timeline";
import {
  isWorkingDate,
  type CalculatedSchedule,
  type ScheduledTask,
  type SchedulePlan,
} from "@peregrine/scheduling";

// Shared by every scale so switching views keeps the chart width; narrower panes scroll horizontally.
const MIN_CHART_WIDTH = 1400;

export function Gantt({
  schedule,
  visible,
  critical,
  window,
  plan,
}: {
  schedule: CalculatedSchedule;
  visible: string[];
  critical: boolean;
  window: TimelineWindow;
  plan: SchedulePlan;
}) {
  const tasks = visible
    .map((id) => schedule.tasks.find((t) => t.id === id)!)
    .filter(Boolean);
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
    height = 48 + tasks.length * 48;
  const dayX = (date: string) =>
    ((Date.parse(date + "T00:00:00Z") - base) / 86400000) * scale;
  const x = (date: string) => {
    const day = Date.parse(date.slice(0, 10) + "T00:00:00Z");
    const clock = Number(date.slice(11, 13)) * 60 + Number(date.slice(14, 16));
    return (
      ((day - base) / 86400000 +
        Math.max(0, Math.min(1, (clock - 480) / 540))) *
      scale
    );
  };
  const shading = (top: number, bottom: number) =>
    Array.from({ length: days }, (_, i) => {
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
          height={48}
          viewBox={`0 0 ${width} 48`}
          className="sticky top-0 z-10 block"
        >
          <rect width={width} height={48} fill="var(--background)" />
          {shading(0, 48)}
          {window.view !== "months" &&
            window.months.map((month) => {
              const left = dayX(month.date),
                right = dayX(month.end);
              return right - left >= 48 ? (
                <text
                  key={month.date}
                  x={(left + right) / 2}
                  y={13}
                  textAnchor="middle"
                  fontSize={10}
                  fill="currentColor"
                >
                  {month.label}
                </text>
              ) : null;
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
                  y1={window.view === "months" ? 0 : 20}
                  y2={48}
                  stroke="var(--border)"
                />
                <text
                  x={(left + right) / 2}
                  y={window.view === "months" ? 29 : 35}
                  textAnchor="middle"
                  fontSize={window.view === "days" ? 9 : 10}
                  fill="currentColor"
                >
                  {tick.label}
                </text>
              </g>
            );
          })}
          <line x1={0} x2={width} y1={47.5} y2={47.5} stroke="var(--border)" />
        </svg>
        <svg
          width={width}
          height={height - 48}
          viewBox={`0 48 ${width} ${height - 48}`}
          className="block"
        >
          <rect
            y={48}
            width={width}
            height={height - 48}
            fill="var(--background)"
          />
          {shading(48, height)}
          {window.ticks.map((tick) => (
            <line
              key={tick.date}
              x1={dayX(tick.date)}
              x2={dayX(tick.date)}
              y1={48}
              y2={height}
              stroke="var(--border)"
            />
          ))}
          {tasks.map((task: ScheduledTask, i) => {
            const start = x(task.startDate),
              end = x(task.finishDate),
              y = 48 + i * 48,
              color =
                critical && schedule.cpmAvailable && task.critical
                  ? "var(--destructive)"
                  : "var(--primary)";
            return (
              <g key={task.id}>
                <title>
                  {task.name}: {task.startDate} → {task.finishDate};{" "}
                  {task.mode === "manual"
                    ? "fixed dates"
                    : `float ${task.float ?? "unavailable"} working days`}
                </title>
                <line
                  x1={0}
                  x2={width}
                  y1={y + 48}
                  y2={y + 48}
                  stroke="var(--border)"
                />
                {task.summary ? (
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
        </svg>
      </div>
    </div>
  );
}
