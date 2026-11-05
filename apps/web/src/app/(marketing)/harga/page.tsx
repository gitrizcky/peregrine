import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { JsonLd, contact, origin, pageMetadata, softwareApplication } from "@/lib/marketing/site";
export const metadata = pageMetadata("Harga aplikasi project management", "Harga KanbanKita untuk tim kecil: gratis sampai 8 orang, lalu bayar per ukuran tim mulai Rp 299.000 per bulan. Cloud storage untuk lampiran segera hadir di semua paket.", "/harga");

const rupiah = (value: number) => `Rp ${value.toLocaleString("id-ID")}`;
// Paid plans are activated by hand for now, so their call to action is an email to support.
const plans = [
  { name: "Gratis", members: "1–8 anggota", monthly: 0, upTo: 8, storageGb: 1 },
  { name: "Tim", members: "9–15 anggota", monthly: 299_000, upTo: 15, storageGb: 25 },
  { name: "Tumbuh", members: "16–30 anggota", monthly: 549_000, upTo: 30, storageGb: 50 },
  { name: "Skala", members: "31–50 anggota", monthly: 849_000, upTo: 50, storageGb: 100 },
  { name: "50+", members: "51–100 anggota", monthly: 1_499_000, upTo: 100, storageGb: 200 },
];
const included = ["Tasks dengan prioritas, label, assignee, sub-task, checklist, dan komentar", "Board Kanban dengan status yang bisa diatur", "Sprints dan kapasitas tim", "Projects dan Timeline", "Reports flow time", "Undangan anggota lewat email", "Import task dari ClickUp", "Upload file dan gambar ke cloud storage (segera hadir) dan tautan SharePoint", "Bisa dibuka di browser HP"];
// Vendor prices checked on their official pricing pages on 31 October 2026, annual billing.
const usdRate = 18_067;
const comparison = [
  { tool: "Trello Standard", price: "$5 per orang", total: 15 * 5 * usdRate },
  { tool: "ClickUp Core", price: "$9 per orang", total: 15 * 9 * usdRate },
];
const faq = [
  ["Siapa yang dihitung sebagai anggota?", "Semua orang yang tergabung di workspace, termasuk admin. Anggota yang dikeluarkan dari workspace melalui Settings → Members tidak dihitung lagi."],
  ["Apa yang terjadi jika tim lebih dari 8 orang?", `Admin workspace menghubungi kami di ${contact} untuk memilih paket yang sesuai dengan jumlah anggota. Kami akan mengirimkan detail pembayarannya.`],
  ["Bagaimana cara membayar?", "Saat ini pembayaran dilakukan melalui transfer bank atau QRIS. Paket diaktifkan untuk workspace Anda setelah pembayaran kami terima. Pembayaran otomatis di dalam aplikasi belum tersedia."],
  ["Bulanan atau tahunan?", "Keduanya bisa. Pembayaran tahunan seharga 10 bulan, jadi Anda mendapat 2 bulan gratis."],
  ["Bagaimana jika jumlah anggota berkurang?", "Paket mengikuti jumlah anggota. Jika tim kembali ke 8 orang atau kurang, workspace bisa kembali ke paket Gratis. Perubahan paket tidak menghapus data workspace."],
  ["Apakah harga berlaku per workspace?", "Ya. Setiap workspace punya paketnya sendiri. Satu akun bisa tergabung di beberapa workspace."],
  ["Berapa kapasitas penyimpanan cloud?", "Kapasitas cloud storage dipakai bersama dalam satu workspace, bukan per anggota atau per bulan. Tautan SharePoint tidak memakai kuota ini. Upload ke cloud storage dan penambahan kapasitas akan segera hadir."],
];

export default function Page() {
  return <>
    <JsonLd value={softwareApplication(plans.map((plan) => ({
      "@type": "Offer", name: `Paket ${plan.name} (${plan.members})`, price: plan.monthly, priceCurrency: "IDR", url: origin + "/harga",
      ...(plan.monthly && { priceSpecification: { "@type": "UnitPriceSpecification", price: plan.monthly, priceCurrency: "IDR", billingDuration: "P1M", unitText: "workspace per bulan" } }),
    })))} />
    <JsonLd value={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([question, answer]) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })) }} />
    <section className="mk-wrap">
      <p className="mk-eyebrow"><span className="mk-dot" /> Harga KanbanKita</p>
      <h1>Semua fitur, <em>gratis sampai 8 orang.</em></h1>
      <p className="mk-lead">Bayar sesuai ukuran tim, bukan per orang. Ketika tim bertambah, admin workspace cukup memilih paket untuk jumlah anggota berikutnya.</p>
      <h2 className="sr-only">Pilihan paket</h2>
      <div className="mk-grid mk-plans">
        {plans.map((plan) => <article className="mk-card" key={plan.name} aria-labelledby={`paket-${plan.upTo}`}>
          <span className="mk-number">{plan.members.toUpperCase()}</span>
          <h3 id={`paket-${plan.upTo}`} className="mk-plan-name">{plan.name}</h3>
          <p className="mk-price"><strong>{rupiah(plan.monthly)}</strong>per bulan</p>
          {plan.monthly ? <p>{rupiah(plan.monthly * 10)} / tahun<br />≈ {rupiah(Math.round(plan.monthly / plan.upTo / 100) * 100)} per orang per bulan untuk {plan.upTo} orang</p> : <p>Untuk tim kecil yang baru mulai.<br />Tanpa kartu kredit.</p>}
          <p>{plan.storageGb} GB cloud storage per workspace (segera hadir)</p>
          {plan.monthly
            ? <a className="mk-button secondary" href={`mailto:${contact}?subject=${encodeURIComponent(`Upgrade KanbanKita - paket ${plan.name}`)}`}>Hubungi kami</a>
            : <Link className="mk-button" href="/register">Buat akun ↗</Link>}
        </article>)}
      </div>
      <p className="mk-caption">Lebih dari 100 anggota? Hubungi <a href={`mailto:${contact}`}>{contact}</a>.</p>
      <p className="mk-caption">Saat upload cloud tersedia, kapasitas tambahan bisa dibeli per workspace: +10 GB seharga Rp 29.000/bulan atau +50 GB seharga Rp 99.000/bulan. Tautan SharePoint tidak memakai kuota cloud storage.</p>
    </section>

    <section className="mk-wrap mk-prose mk-after-plans">
      <h2>Semua paket termasuk</h2>
      <ul className="mk-checks mk-included">{included.map((item) => <li key={item}><CircleCheck aria-hidden />{item}</li>)}</ul>
      <p>Lihat penjelasan lengkapnya di halaman <Link href="/fitur">fitur</Link>.</p>

      <h2>Dibandingkan aplikasi yang menghitung per orang</h2>
      <p>Banyak aplikasi project management menagih untuk setiap anggota. Berikut perkiraan biaya untuk tim 15 orang per bulan.</p>
      <div className="mk-table"><table>
        <thead><tr><th scope="col">Aplikasi</th><th scope="col">Harga</th><th scope="col">Tim 15 orang per bulan</th></tr></thead>
        <tbody>
          {comparison.map((row) => <tr key={row.tool}><td>{row.tool}</td><td>{row.price}</td><td>≈ {rupiah(row.total)}</td></tr>)}
          <tr><td><strong>KanbanKita Tim</strong></td><td>Per ukuran tim</td><td><strong>{rupiah(plans[1].monthly)}</strong></td></tr>
        </tbody>
      </table></div>
      <p className="mk-caption">Tarif Trello dan ClickUp per orang per bulan diambil dari halaman harga resmi masing-masing pada 31 Oktober 2026 untuk tagihan tahunan, lalu dikonversi dengan kurs {rupiah(usdRate)} per USD. Harga KanbanKita Tim adalah harga bulanan per workspace. Trello gratis untuk hingga 10 kolaborator per workspace, dan ClickUp punya paket gratis dengan batasan fitur. Harga dapat berubah, jadi periksa situs resminya.</p>

      <h2>Pertanyaan umum</h2>
      {faq.map(([question, answer]) => <div key={question}><h3>{question}</h3><p>{answer}</p></div>)}
    </section>

    <section className="mk-dark"><div className="mk-wrap">
      <p className="mk-eyebrow">Mulai tanpa biaya</p>
      <h2>Gratis untuk tim sampai 8 orang.</h2>
      <p className="mk-lead">Buat workspace, undang tim Anda, dan kelola task, board, dan sprint di satu tempat.</p>
      <div className="mk-actions"><Link href="/register" className="mk-button">Mulai gratis →</Link></div>
    </div></section>
  </>;
}
