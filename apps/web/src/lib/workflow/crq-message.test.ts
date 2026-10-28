import { describe, expect, it } from "vitest";
import { buildCrqMessage, defaultBrNumber, formatReleaseDate, whatsappShareUrl } from "./crq-message";

describe("CRQ request message", () => {
  it("follows the customer admin template line by line", () => {
    const message = buildCrqMessage({
      title: " HK pro_order_tm partition ",
      startDate: "2026-11-05",
      endDate: "2026-11-06",
      downtime: "No Downtime",
      brNumber: defaultBrNumber,
      benefit: "Smaller order table",
    });
    expect(message).toBe(
      [
        "Judul release : HK pro_order_tm partition",
        "Start date : 5 November 2026",
        "End date : 6 November 2026",
        "Downtime : No Downtime",
        "BR Number : BR0000000149406",
        "Benefit release: Smaller order table",
      ].join("\n"),
    );
  });

  it("keeps empty or free-text dates as typed", () => {
    expect(formatReleaseDate("")).toBe("");
    expect(formatReleaseDate("TBD")).toBe("TBD");
  });

  it("encodes the message for a WhatsApp share link", () => {
    expect(whatsappShareUrl("a b\nc")).toBe("https://wa.me/?text=a%20b%0Ac");
  });
});
