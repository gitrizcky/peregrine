"use client";
import { useEffect, useId, useRef, useState } from "react";
import type { TimelineWindow } from "@/lib/scheduling/timeline";
import {
  isWorkingDate,
  type CalculatedSchedule,
  type ScheduledTask,
  type SchedulePlan,
} from "@peregrine/scheduling";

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
  const [width, setWidth] = useState(420);
  const clipId = useId();
  useEffect(() => {
    const node = container.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const size = Math.round(entries[0].contentRect.width);
      if (size > 0) setWidth(size);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const base = Date.parse(window.start + "T00:00:00Z");
  const { days } = window,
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
  return (
    <div ref={container} className="min-w-[360px] flex-1">
      <svg
        width="100%"
        viewBox={`0 0 ${width} ${height}`}
        data-range-start={window.start}
        data-range-end={window.end}
        data-window-days={days}
        data-timeline-view={window.view}
        height={height}
        className="block overflow-hidden text-foreground"
        role="img"
        aria-label="Project Gantt chart with calendar dates"
      >
        <rect width={width} height={height} fill="var(--background)" />
        {Array.from({ length: days }, (_, i) => {
          const date = new Date(base + i * 86400000).toISOString().slice(0, 10);
          return (
            <g key={date}>
              {!isWorkingDate(date, plan.calendar.holidays) && (
                <rect
                  x={i * scale}
                  y={0}
                  width={scale}
                  height={height}
                  fill="var(--muted)"
                />
              )}
            </g>
          );
        })}
        <defs>
          <clipPath id={clipId}>
            <rect
              x={0}
              y={48}
              width={width}
              height={Math.max(0, height - 48)}
            />
          </clipPath>
        </defs>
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
                y2={height}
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
        <line x1={0} x2={width} y1={48} y2={48} stroke="var(--border)" />
        <g clipPath={`url(#${clipId})`}>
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
        </g>
      </svg>
    </div>
  );
}
