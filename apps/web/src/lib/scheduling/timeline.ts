export type TimelineView = "days" | "weeks" | "months" | "year";
export type TimelineWindow = {
  start: string;
  end: string;
  days: number;
  view: TimelineView;
  ticks: { date: string; label: string; end: string }[];
  months: { date: string; end: string; label: string }[];
};

const DAY = 86_400_000;
const dateString = (time: number) => new Date(time).toISOString().slice(0, 10);
const monthLabel = (time: number) =>
  new Intl.DateTimeFormat("en", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(time);

/** End is exclusive. Fixed windows depend on project start, never task finish. */
export function timelineWindow(
  projectStart: string,
  view: TimelineView,
  offset = 0,
): TimelineWindow {
  const anchor = new Date(projectStart + "T00:00:00Z");
  let start = anchor.getTime();
  let end: number;
  if (view === "months" || view === "year") {
    const span = view === "months" ? 3 : 12;
    start = Date.UTC(
      anchor.getUTCFullYear(),
      anchor.getUTCMonth() + offset * span,
      1,
    );
    end = Date.UTC(
      anchor.getUTCFullYear(),
      anchor.getUTCMonth() + (offset + 1) * span,
      1,
    );
  } else {
    const days = view === "days" ? 30 : 84;
    if (view === "weeks") start -= ((anchor.getUTCDay() + 6) % 7) * DAY;
    start += offset * days * DAY;
    end = start + days * DAY;
  }
  const ticks: TimelineWindow["ticks"] = [];
  const months: TimelineWindow["months"] = [];
  let month = start;
  while (month < end) {
    const date = new Date(month);
    const next = Math.min(
      end,
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1),
    );
    months.push({
      date: dateString(month),
      end: dateString(next),
      label: monthLabel(month),
    });
    month = next;
  }
  if (view === "months") {
    ticks.push(...months);
  } else if (view === "year") {
    ticks.push(
      ...months.map((month) => ({
        ...month,
        label: new Intl.DateTimeFormat("en", {
          month: "short",
          timeZone: "UTC",
        }).format(Date.parse(month.date + "T00:00:00Z")),
      })),
    );
  } else {
    const step = view === "days" ? DAY : 7 * DAY;
    for (let time = start; time < end; time += step) {
      const date = new Date(time);
      ticks.push({
        date: dateString(time),
        end: dateString(time + step),
        label:
          view === "days"
            ? String(date.getUTCDate()).padStart(2, "0")
            : new Intl.DateTimeFormat("en-GB", {
                day: "2-digit",
                month: "short",
                timeZone: "UTC",
              }).format(time),
      });
    }
  }
  return {
    start: dateString(start),
    end: dateString(end),
    days: (end - start) / DAY,
    view,
    ticks,
    months,
  };
}

export function timelineLastDate(window: TimelineWindow) {
  return dateString(Date.parse(window.end + "T00:00:00Z") - DAY);
}

/** Calendar-year groups for the top header row of the 1-year view. */
export function timelineYears(window: TimelineWindow) {
  const years: { date: string; end: string; label: string }[] = [];
  for (const month of window.months) {
    const label = month.date.slice(0, 4);
    const last = years.at(-1);
    if (last?.label === label) last.end = month.end;
    else years.push({ date: month.date, end: month.end, label });
  }
  return years;
}

/** Offset of the window that contains `date` (YYYY-MM-DD…) for this view. */
export function timelineOffsetFor(
  projectStart: string,
  view: TimelineView,
  date: string,
) {
  const target = Date.parse(date.slice(0, 10) + "T00:00:00Z");
  const first = timelineWindow(projectStart, view, 0);
  const start = Date.parse(first.start + "T00:00:00Z");
  if (view === "days" || view === "weeks")
    return Math.floor((target - start) / (first.days * DAY));
  const span = view === "months" ? 3 : 12;
  const a = new Date(start),
    b = new Date(target);
  const months =
    (b.getUTCFullYear() - a.getUTCFullYear()) * 12 +
    (b.getUTCMonth() - a.getUTCMonth());
  return Math.floor(months / span);
}
