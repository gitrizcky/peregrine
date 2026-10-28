export const defaultBrNumber = "BR0000000149406";

export type CrqRequest = {
  title: string;
  startDate: string;
  endDate: string;
  downtime: string;
  brNumber: string;
  benefit: string;
};

const dateFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// Dates arrive as yyyy-mm-dd from date inputs; anything else is passed through as typed.
export function formatReleaseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.trim();
  return dateFormat.format(new Date(`${value}T00:00:00Z`));
}

export function buildCrqMessage(request: CrqRequest) {
  return [
    `Judul release : ${request.title.trim()}`,
    `Start date : ${formatReleaseDate(request.startDate)}`,
    `End date : ${formatReleaseDate(request.endDate)}`,
    `Downtime : ${request.downtime.trim()}`,
    `BR Number : ${request.brNumber.trim()}`,
    `Benefit release: ${request.benefit.trim()}`,
  ].join("\n");
}

export function whatsappShareUrl(message: string) {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
