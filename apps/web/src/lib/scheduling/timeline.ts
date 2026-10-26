export type TimelineView = "days" | "weeks" | "months";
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
  if (view === "months") {
    start = Date.UTC(
      anchor.getUTCFullYear(),
      anchor.getUTCMonth() + offset * 3,
      1,
    );
    end = Date.UTC(
      anchor.getUTCFullYear(),
      anchor.getUTCMonth() + (offset + 1) * 3,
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
