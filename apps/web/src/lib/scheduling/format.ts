// Schedule dates are naive wall-clock strings ("2026-11-23T08:00"); format them as UTC so
// the viewer's timezone never shifts the day.
const parse = (iso: string) =>
  Date.parse(iso.length > 10 ? iso.slice(0, 16) + ":00Z" : iso + "T00:00:00Z");

let dateTime: Intl.DateTimeFormat | null = null;
/** Matches the browser's own `datetime-local` rendering so auto and manual cells read alike. */
export function formatScheduleDateTime(iso: string) {
  dateTime ??= new Intl.DateTimeFormat(undefined, {
    dateStyle: "short",
    timeStyle: "short",
    hourCycle: "h23",
    timeZone: "UTC",
  });
  return dateTime.format(parse(iso));
}

const longDate = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
});
/** "23 Nov 2026" */
export const formatScheduleDate = (iso: string) => longDate.format(parse(iso));
/** "23 Nov" */
export const formatScheduleDay = (iso: string) => shortDate.format(parse(iso));
