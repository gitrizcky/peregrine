"use client";

import Script from "next/script";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { refreshOrderPaymentAction, snapTokenAction } from "@/actions/order-actions";

type SnapCallbacks = { onSuccess?: () => void; onPending?: () => void; onError?: () => void; onClose?: () => void };
declare global { interface Window { snap?: { pay: (token: string, callbacks: SnapCallbacks) => void } } }

const errors = {
  unavailable: "Pembayaran online sedang tidak tersedia. Gunakan transfer manual atau hubungi kami.",
  "not-payable": "Pesanan ini tidak lagi dapat dibayar. Muat ulang halaman.",
  gateway: "Gagal menghubungi Midtrans. Coba lagi beberapa saat lagi.",
  script: "Halaman pembayaran belum termuat. Periksa koneksi lalu coba lagi.",
} as const;

/** snap.js loads after hydration, so a quick click can arrive first; wait for it briefly. */
async function loadedSnap(timeoutMs = 10_000) {
  for (const start = Date.now(); !window.snap && Date.now() - start < timeoutMs;) await new Promise((resolve) => setTimeout(resolve, 100));
  return window.snap ?? null;
}

/** Opens the Midtrans Snap popup on this page, so buyers never leave kanbankita.my.id to pay. */
export function SnapPayButton({ orderId, amountLabel, scriptUrl, clientKey }: { orderId: string; amountLabel: string; scriptUrl: string; clientKey: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<keyof typeof errors | null>(null);

  // The popup reports what the buyer did; the server re-reads Midtrans before trusting it.
  async function settle() {
    await refreshOrderPaymentAction(orderId);
    router.refresh();
    setPending(false);
  }

  async function pay() {
    setPending(true);
    setError(null);
    const result = await snapTokenAction(orderId);
    if ("paid" in result) return settle();
    if ("error" in result) { setError(result.error); setPending(false); return; }
    const snap = await loadedSnap();
    if (!snap) { setError("script"); setPending(false); return; }
    snap.pay(result.token, { onSuccess: settle, onPending: settle, onError: settle, onClose: () => setPending(false) });
  }

  return <div className="mk-pay">
    <Script src={scriptUrl} data-client-key={clientKey} strategy="afterInteractive" />
    <button type="button" className="mk-button" onClick={pay} disabled={pending}>{pending ? "Membuka pembayaran…" : `Bayar sekarang · ${amountLabel}`}</button>
    {error && <p className="mk-alert" role="alert">{errors[error]}</p>}
  </div>;
}
