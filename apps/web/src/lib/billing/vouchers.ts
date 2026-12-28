import { rupiah } from "./plans";

/** Vouchers never make an order free: the discount stops at this price, which every Midtrans payment method accepts. */
export const minimumCharge = 10_000;

export type VoucherDiscount = { percentOff: number | null; amountOff: number | null };

/** Codes are case-insensitive and stored in capitals. Null when the text cannot be a voucher code. */
export function normalizeVoucherCode(input: unknown) {
  const code = typeof input === "string" ? input.trim().toUpperCase() : "";
  return /^[A-Z0-9-]{3,32}$/.test(code) ? code : null;
}

/** The price after a voucher, rounded up to Rp 100 like upgrade prices. */
export function applyVoucher(price: number, voucher: VoucherDiscount) {
  const reduced = voucher.percentOff !== null ? (price * (100 - voucher.percentOff)) / 100 : price - (voucher.amountOff ?? 0);
  const amount = Math.min(price, Math.max(minimumCharge, Math.ceil(reduced / 100) * 100));
  return { amount, discount: price - amount };
}

/** Error codes the checkout page turns into messages; codes keep free text out of URLs. */
export const voucherErrors = {
  "voucher-invalid": "Kode voucher tidak ditemukan atau tidak aktif.",
  "voucher-expired": "Masa berlaku voucher ini sudah berakhir.",
  "voucher-used-up": "Kuota voucher ini sudah habis.",
  "voucher-used": "Voucher ini sudah pernah digunakan untuk akun billing Anda.",
  "voucher-not-applicable": "Voucher ini tidak berlaku untuk paket atau periode yang dipilih.",
  "voucher-upgrade": "Voucher tidak berlaku untuk upgrade.",
  "voucher-busy": "Pesanan Anda sebelumnya dengan voucher ini masih diproses. Coba lagi beberapa saat lagi.",
} as const;
export type VoucherError = keyof typeof voucherErrors;

export const discountLabel = (voucher: VoucherDiscount) => voucher.percentOff !== null ? `${voucher.percentOff}%` : rupiah(voucher.amountOff ?? 0);
