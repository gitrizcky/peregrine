import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { rupiah } from "@/lib/billing/plans";
import { getCurrentUser } from "@/lib/server/auth";
import { getOrderForUser, manualPaymentDetails } from "@/lib/server/orders";
import { workspaceHomePath } from "@/lib/server/workspaces";
import { midtransBrowserConfig } from "@/lib/server/midtrans";
import { SnapPayButton } from "@/components/marketing/snap-pay-button";
import { businessPhone, contact, owner, whatsappUrl } from "@/lib/marketing/site";

export const metadata: Metadata = { title: "Pesanan", robots: { index: false, follow: false } };

const statusLabels = { pending: "Menunggu pembayaran", paid: "Lunas", cancelled: "Dibatalkan", expired: "Kedaluwarsa", refunded: "Dana dikembalikan" } as const;
const dateTime = (value: Date) => value.toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }) + " WIB";

export default async function Page({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/pesan/${orderId}`)}`);
  const order = await getOrderForUser(orderId, user.id);
  if (!order) notFound();
  // The buyer is signed in by now, so send them straight back to where they work.
  const workspacePath = await workspaceHomePath(order.workspaceSlug, user.id);
  const payment = manualPaymentDetails();
  const snap = midtransBrowserConfig();
  const manual = Boolean(payment.bank || payment.qrisImageUrl);
  const confirmText = `Halo KanbanKita, saya sudah membayar pesanan ${order.orderNumber} (paket ${order.plan.name}, ${order.period.label.toLowerCase()}, ${rupiah(order.amount)}) untuk workspace ${order.workspaceName}.`;

  return <section className="mk-wrap mk-checkout">
    <p className="mk-eyebrow"><span className="mk-dot" /> Pesanan {order.orderNumber}</p>
    <h1>{order.status === "pending" ? "Selesaikan pembayaran" : statusLabels[order.status]}</h1>

    <div className="mk-checkout-grid">
      <div>
        {order.status === "pending" && <>
          <p className="mk-lead">Bayar <strong>{rupiah(order.amount)}</strong> sebelum {dateTime(order.expiresAt)}.{!snap && <> Tulis nomor pesanan <strong>{order.orderNumber}</strong> pada berita transfer.</>}</p>
          <h2>Cara membayar</h2>
          {snap && <div className="mk-card">
            <h3>Bayar online</h3>
            <p>Virtual account bank, QRIS, e-wallet, atau kartu kredit/debit. Pembayaran diproses oleh Midtrans di halaman ini, dan status pesanan diperbarui otomatis setelah pembayaran berhasil.</p>
            <SnapPayButton orderId={order.id} amountLabel={rupiah(order.amount)} scriptUrl={snap.scriptUrl} clientKey={snap.clientKey} canChangeMethod={Boolean(order.gatewayOrderId)} />
          </div>}
          {snap && manual && <h3 className="mk-or">Atau transfer manual</h3>}
          {payment.bank && <div className="mk-card">
            <h3>Transfer bank</h3>
            <dl>
              <dt>Bank</dt><dd>{payment.bank.name}</dd>
              <dt>Nomor rekening</dt><dd className="mk-mono">{payment.bank.accountNumber}</dd>
              <dt>Atas nama</dt><dd>{payment.bank.accountName}</dd>
              <dt>Jumlah</dt><dd>{rupiah(order.amount)}</dd>
            </dl>
          </div>}
          {payment.qrisImageUrl && <div className="mk-card">
            <h3>QRIS</h3>
            {/* eslint-disable-next-line @next/next/no-img-element -- deployment-configured image, not a build asset */}
            <img className="mk-qris" src={payment.qrisImageUrl} alt={`Kode QRIS ${owner}`} width={240} height={240} />
            <p>Pindai dengan aplikasi bank atau e-wallet, lalu masukkan {rupiah(order.amount)}.</p>
          </div>}
          {!snap && !manual && <div className="mk-card"><p>Pembayaran online belum tersedia. Minta detail rekening atau kode QRIS melalui WhatsApp atau email yang tercantum di ringkasan pesanan.</p></div>}
          {(manual || !snap) && <>
          <h2>Setelah transfer manual</h2>
          <p>Tulis nomor pesanan <strong>{order.orderNumber}</strong> pada berita transfer, lalu kirim konfirmasi beserta bukti pembayaran. Paket diaktifkan paling lambat 2 × 24 jam setelah pembayaran kami terima.</p>
          <div className="mk-actions">
            <a className="mk-button" href={`${whatsappUrl}?text=${encodeURIComponent(confirmText)}`} target="_blank" rel="noopener noreferrer">Konfirmasi via WhatsApp</a>
            <a className="mk-button secondary" href={`mailto:${contact}?subject=${encodeURIComponent(`Konfirmasi pembayaran ${order.orderNumber}`)}&body=${encodeURIComponent(confirmText)}`}>Konfirmasi via email</a>
          </div>
          </>}
        </>}
        {order.status === "paid" && <>
          <p className="mk-lead">Pembayaran diterima{order.paidAt ? ` pada ${dateTime(order.paidAt)}` : ""}. {order.kind === "upgrade" ? `Workspace ${order.workspaceName} kini memakai paket ${order.plan.name} sampai akhir periode yang sudah dibayar.` : `Paket ${order.plan.name} aktif untuk workspace ${order.workspaceName}.`}</p>
          <div className="mk-actions"><Link className="mk-button" href={workspacePath}>Buka workspace {order.workspaceName} →</Link></div>
        </>}
        {order.status === "refunded" && <>
          <p className="mk-lead">Pembayaran pesanan ini telah dikembalikan{order.refundedAt ? ` pada ${dateTime(order.refundedAt)}` : ""}, sehingga paketnya tidak lagi aktif. Dana masuk ke metode pembayaran asal sesuai waktu proses bank atau e-wallet Anda. Data workspace tidak dihapus.</p>
          <div className="mk-actions"><Link className="mk-button" href={workspacePath}>Kembali ke workspace</Link><Link className="mk-button secondary" href="/harga">Lihat paket</Link></div>
        </>}
        {(order.status === "expired" || order.status === "cancelled") && <>
          <p className="mk-lead">Pesanan ini tidak lagi dapat dibayar. Jika Anda sudah membayar, hubungi kami dengan menyertakan nomor pesanan.</p>
          <div className="mk-actions"><Link className="mk-button" href={`/pesan?paket=${order.plan.id}&periode=${order.billingPeriod}`}>Buat pesanan baru</Link><Link className="mk-button secondary" href={workspacePath}>Kembali ke workspace</Link></div>
        </>}
        {order.status === "pending" && <p className="mk-caption"><Link href={workspacePath}>Kembali ke workspace {order.workspaceName}</Link> — pesanan ini tetap tersimpan dan bisa dibayar nanti dari tautan yang sama.</p>}
        <p className="mk-caption">Dengan membayar, Anda menyetujui <Link href="/ketentuan">syarat dan ketentuan</Link> serta <Link href="/ketentuan#pengembalian-dana">kebijakan pengembalian dana</Link>.</p>
      </div>

      <aside className="mk-card mk-summary" aria-labelledby="ringkasan">
        <h2 id="ringkasan">Ringkasan pesanan</h2>
        <dl>
          <dt>Nomor pesanan</dt><dd className="mk-mono">{order.orderNumber}</dd>
          <dt>Status</dt><dd>{statusLabels[order.status]}</dd>
          <dt>Workspace</dt><dd>{order.workspaceName}</dd>
          <dt>Paket</dt><dd>{order.plan.name} ({order.plan.members})</dd>
          <dt>Jenis</dt><dd>{order.kind === "upgrade" ? "Upgrade (selisih sisa periode)" : "Periode berlangganan"}</dd>
          {order.kind === "period" && <><dt>Periode</dt><dd>{order.period.label} ({order.period.months} bulan)</dd></>}
          <dt>Dibuat</dt><dd>{dateTime(order.createdAt)}</dd>
          {order.discountAmount > 0 && <><dt>Harga</dt><dd>{rupiah(order.amount + order.discountAmount)}</dd><dt>Voucher {order.voucherCode}</dt><dd>−{rupiah(order.discountAmount)}</dd></>}
          <dt className="mk-total">Total</dt><dd className="mk-total">{rupiah(order.amount)}</dd>
        </dl>
        <p className="mk-caption">Penjual: {owner} (KanbanKita). Bantuan: <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp {businessPhone}</a> atau <a href={`mailto:${contact}`}>{contact}</a>.</p>
      </aside>
    </div>
  </section>;
}
