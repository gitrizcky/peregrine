import { describe, expect, it } from "vitest";
import { applyVoucher, minimumCharge, normalizeVoucherCode } from "./vouchers";

const percent = (percentOff: number) => ({ percentOff, amountOff: null });
const fixed = (amountOff: number) => ({ percentOff: null, amountOff });

describe("vouchers", () => {
  it("accepts codes in any case and rejects everything else", () => {
    expect(normalizeVoucherCode("  hemat-20 ")).toBe("HEMAT-20");
    for (const input of ["", "ab", "A".repeat(33), "HEMAT 20", "HEMAT%20", undefined, ["HEMAT"]]) expect(normalizeVoucherCode(input)).toBeNull();
  });

  it("takes off a percentage or a fixed amount, rounding the price up to Rp 100", () => {
    expect(applyVoucher(299_000, percent(20))).toEqual({ amount: 239_200, discount: 59_800 });
    expect(applyVoucher(299_000, percent(33))).toEqual({ amount: 200_400, discount: 98_600 });
    expect(applyVoucher(299_000, fixed(50_000))).toEqual({ amount: 249_000, discount: 50_000 });
  });

  it("never makes an order free", () => {
    expect(applyVoucher(299_000, percent(99)).amount).toBe(minimumCharge);
    expect(applyVoucher(299_000, fixed(500_000))).toEqual({ amount: minimumCharge, discount: 289_000 });
  });
});
