import Link from "next/link";
import { createOrderAction } from "@/actions/order-actions";
import { billingPeriods, findPaidPlan, isBillingPeriod, orderAmount, paidPlans, rupiah, type BillingPeriod } from "@/lib/billing/plans";
import { getCurrentUser } from "@/lib/server/auth";
import { orderableWorkspaces } from "@/lib/server/orders";
import { businessPhone, companyName, contact, pageMetadata, whatsappUrl } from "@/lib/marketing/site";

export const metadata = pageMetadata("Pesan paket", "Pesan paket berbayar KanbanKita untuk workspace Anda. Harga dalam Rupiah, bayar melalui transfer bank atau QRIS.", "/pesan");

const errors: Record<string, string> = {
  terms: "Setujui syarat dan ketentuan untuk melanjutkan.",
  invalid: "Pilih workspace, paket, dan periode yang valid.",
  "not-admin": "Hanya admin workspace yang dapat memesan paket.",
  "too-many-members": "Jumlah anggota workspace melebihi batas paket ini. Pilih paket yang lebih besar.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const query = await searchParams;
  const plan = findPaidPlan(query.paket) ?? paidPlans[0];
  const period: BillingPeriod = isBillingPeriod(query.periode) ? query.periode : "bulanan";
  const error = typeof query.error === "string" ? errors[query.error] : undefined;
  const total = orderAmount(plan, period);
  const user = await getCurrentUser();
  const workspaces = user ? await orderableWorkspaces(user.id) : [];
  const fitting = workspaces.filter((workspace) => workspace.members <= plan.upTo);
  const here = `/pesan?paket=${plan.id}&periode=${period}`;

  return <section className="mk-wrap mk-checkout">
    <p className="mk-eyebrow"><span className="mk-dot" /> Pesan paket</p>
    <h1>Pesan paket KanbanKita</h1>
    <p className="mk-lead">Pilih paket sesuai jumlah anggota workspace, lalu buat pesanan. Instruksi pembayaran langsung ditampilkan di halaman pesanan Anda di KanbanKita.</p>

    <div className="mk-checkout-grid">
      <div>
        <h2>1. Pilih paket</h2>
        <ul className="mk-choice-list" aria-label="Paket">
          {paidPlans.map((item) => <li key={item.id}>
            <Link className="mk-choice" aria-current={item.id === plan.id ? "true" : undefined} href={`/pesan?paket=${item.id}&periode=${period}`} scroll={false}>
              <strong>{item.name}</strong><span>{item.members}</span><span>{rupiah(item.monthly)} / bulan</span>
            </Link>
          </li>)}
        </ul>

        <h2>2. Pilih periode</h2>
        <ul className="mk-choice-list mk-choice-row" aria-label="Periode">
          {(Object.keys(billingPeriods) as BillingPeriod[]).map((key) => <li key={key}>
            <Link className="mk-choice" aria-current={key === period ? "true" : undefined} href={`/pesan?paket=${plan.id}&periode=${key}`} scroll={false}>
              <strong>{billingPeriods[key].label}</strong><span>{rupiah(orderAmount(plan, key))}</span>{key === "tahunan" && <span>12 bulan, bayar 10 bulan</span>}
            </Link>
          </li>)}
        </ul>

        <h2>3. Buat pesanan</h2>
        {error && <p className="mk-alert" role="alert">{error}</p>}
        {!user ? <div className="mk-card">
          <p>Masuk dengan akun admin workspace untuk memesan. Belum punya akun? Buat akun gratis, verifikasi email, lalu kembali ke halaman ini.</p>
          <div className="mk-actions"><Link className="mk-button" href={`/login?next=${encodeURIComponent(here)}`}>Masuk untuk memesan</Link><Link className="mk-button secondary" href="/register">Buat akun</Link></div>
        </div> : !workspaces.length ? <div className="mk-card">
          <p>Akun Anda belum menjadi admin di workspace mana pun. Minta admin workspace Anda untuk memesan, atau <Link href="/workspaces/new">buat workspace baru</Link>.</p>
        </div> : <form action={createOrderAction} className="mk-card mk-order-form">
          <input type="hidden" name="plan" value={plan.id} />
          <input type="hidden" name="period" value={period} />
          <label htmlFor="order-workspace">Workspace</label>
          <select id="order-workspace" name="workspaceId" required defaultValue={fitting[0]?.id}>
            {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id} disabled={workspace.members > plan.upTo}>
              {workspace.name} ({workspace.members} anggota{workspace.members > plan.upTo ? " — terlalu banyak untuk paket ini" : ""})
            </option>)}
          </select>
          <label className="mk-check"><input type="checkbox" name="terms" required /> <span>Saya menyetujui <Link href="/ketentuan" target="_blank">syarat dan ketentuan</Link> serta <Link href="/ketentuan#pengembalian-dana" target="_blank">kebijakan pengembalian dana</Link>.</span></label>
          <button className="mk-button" type="submit" disabled={!fitting.length}>Buat pesanan · {rupiah(total)}</button>
          {!fitting.length && <p className="mk-caption">Semua workspace Anda memiliki lebih dari {plan.upTo} anggota. Pilih paket yang lebih besar.</p>}
        </form>}
      </div>

      <aside className="mk-card mk-summary" aria-labelledby="ringkasan">
        <h2 id="ringkasan">Ringkasan pesanan</h2>
        <dl>
          <dt>Paket</dt><dd>{plan.name}</dd>
          <dt>Anggota</dt><dd>{plan.members}</dd>
          <dt>Periode</dt><dd>{billingPeriods[period].label} ({billingPeriods[period].months} bulan)</dd>
          <dt>Penyimpanan</dt><dd>{plan.storageGb} GB (segera hadir)</dd>
          <dt className="mk-total">Total</dt><dd className="mk-total">{rupiah(total)}</dd>
        </dl>
        <p className="mk-caption">Harga dalam Rupiah (IDR). Pembayaran melalui transfer bank atau QRIS. Paket aktif paling lambat 2 × 24 jam setelah pembayaran diterima dan tidak diperpanjang otomatis.</p>
        <p className="mk-caption">Penjual: {companyName}. Pertanyaan? <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp {businessPhone}</a> atau <a href={`mailto:${contact}`}>{contact}</a>.</p>
      </aside>
    </div>
  </section>;
}
