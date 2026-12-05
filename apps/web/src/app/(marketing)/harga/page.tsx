import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { plans, rupiah } from "@/lib/billing/plans";
import { JsonLd, businessPhone, contact, origin, owner, pageMetadata, softwareApplication, whatsappUrl } from "@/lib/marketing/site";
export const metadata = pageMetadata("Harga aplikasi project management", "Harga KanbanKita untuk tim kecil: gratis sampai 8 orang, lalu bayar per ukuran tim mulai Rp 299.000 per bulan. Cloud storage untuk lampiran sudah termasuk di semua paket.", "/harga");

const included = ["Tasks dengan prioritas, label, assignee, sub-task, checklist, dan komentar", "Board Kanban dengan status yang bisa diatur", "Sprints dan kapasitas tim", "Projects dan Timeline", "Reports flow time", "Undangan anggota lewat email", "Import task dari ClickUp", "Upload file dan gambar ke cloud storage dan tautan SharePoint", "Bisa dibuka di browser HP"];
// Vendor prices checked on their official pricing pages on 31 October 2026, annual billing.
const usdRate = 18_067;
const comparison = [
  { tool: "Trello Standard", perPerson: 5 * usdRate },
  { tool: "ClickUp Core", perPerson: 9 * usdRate },
];
const faq = [
  ["Siapa yang dihitung sebagai anggota?", "Semua orang di workspace yang tercakup paket, termasuk admin. Orang yang tergabung di beberapa workspace dalam satu paket dihitung satu kali. Anggota yang dikeluarkan melalui Settings → Members tidak dihitung lagi."],
  ["Apa yang terjadi jika tim lebih dari 8 orang?", `Admin workspace memilih paket yang sesuai dengan jumlah anggota, lalu klik “Pesan paket” untuk membuat pesanan dan melihat instruksi pembayaran. Pertanyaan bisa dikirim ke ${contact} atau WhatsApp ${businessPhone}.`],
  ["Bagaimana cara membayar?", "Pilih paket dan periode di halaman pesanan, lalu bayar melalui virtual account bank, QRIS, e-wallet, atau kartu kredit/debit sesuai instruksi pada halaman tersebut. Transfer bank manual juga dapat tersedia. Semua harga dalam Rupiah. Paket diaktifkan paling lambat 2 × 24 jam setelah pembayaran kami terima."],
  ["Bulanan atau tahunan?", "Keduanya bisa. Pembayaran tahunan seharga 10 bulan, jadi Anda mendapat 2 bulan gratis."],
  ["Bagaimana jika jumlah anggota berkurang?", "Paket mengikuti jumlah anggota. Jika tim kembali ke 8 orang atau kurang, Anda bisa kembali ke paket Gratis. Perubahan paket tidak menghapus data. Workspace yang melebihi kuota paket menjadi hanya baca sampai paket dinaikkan."],
  ["Apakah satu paket bisa dipakai untuk beberapa workspace?", `Bisa, untuk paket berbayar: ${plans.filter((plan) => plan.monthly).map((plan) => `${plan.name} ${plan.workspaces} workspace`).join(", ")}. Cocok untuk konsultan atau agensi yang memisahkan workspace per client. Batas anggota dihitung dari orang unik di semua workspace tersebut. Paket Gratis berlaku untuk 1 workspace.`],
  ["Berapa kapasitas penyimpanan cloud?", "Kapasitas cloud storage dipakai bersama dalam satu workspace, bukan per anggota atau per bulan. Tautan SharePoint tidak memakai kuota ini. Ukuran satu file maksimal 25 MB. Jika kapasitas penuh, hapus file lama atau naikkan paket. Penambahan kapasitas tanpa ganti paket akan segera hadir."],
];

export default function Page() {
  return <>
    <JsonLd value={softwareApplication(plans.map((plan) => ({
      "@type": "Offer", name: `Paket ${plan.name} (${plan.members})`, price: plan.monthly, priceCurrency: "IDR", url: origin + "/harga",
      ...(plan.monthly && { priceSpecification: { "@type": "UnitPriceSpecification", price: plan.monthly, priceCurrency: "IDR", billingDuration: "P1M", unitText: "paket per bulan" } }),
    })))} />
    <JsonLd value={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([question, answer]) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })) }} />
    <section className="mk-wrap">
      <p className="mk-eyebrow"><span className="mk-dot" /> Harga KanbanKita</p>
      <h1>Semua fitur, <em>gratis sampai 8 orang.</em></h1>
      <p className="mk-lead">Bayar sesuai ukuran tim, bukan per orang. Satu paket berbayar bisa mencakup beberapa workspace, misalnya satu workspace per client. Ketika tim bertambah, admin cukup memilih paket berikutnya.</p>
      <h2 className="sr-only">Pilihan paket</h2>
      <div className="mk-grid mk-plans">
        {plans.map((plan) => <article className="mk-card" key={plan.name} aria-labelledby={`paket-${plan.upTo}`}>
          <span className="mk-number">{plan.members.toUpperCase()}</span>
          <h3 id={`paket-${plan.upTo}`} className="mk-plan-name">{plan.name}</h3>
          <p className="mk-price"><strong>{rupiah(plan.monthly)}</strong>per bulan</p>
          {plan.monthly ? <p>{rupiah(plan.monthly * 10)} / tahun<br />≈ {rupiah(Math.round(plan.monthly / plan.upTo / 100) * 100)} per orang per bulan untuk {plan.upTo} orang</p> : <p>Untuk tim kecil yang baru mulai.<br />Tanpa kartu kredit.</p>}
          <p>{plan.workspaces} workspace{plan.monthly ? ", anggota dihitung gabungan" : ""}</p>
          <p>{plan.storageGb} GB cloud storage per workspace</p>
          {plan.monthly
            ? <Link className="mk-button secondary" href={`/pesan?paket=${plan.id}`}>Pesan paket</Link>
            : <Link className="mk-button" href="/register">Buat akun ↗</Link>}
        </article>)}
      </div>
      <p className="mk-caption">Penjual: {owner} (KanbanKita). Kontak bisnis: <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp {businessPhone}</a> · Email dukungan: <a href={`mailto:${contact}`}>{contact}</a>. Dengan melakukan pembayaran, Anda menyetujui <Link href="/ketentuan#pembayaran">ketentuan pembayaran dan pengembalian dana</Link>.</p>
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
          {comparison.map((row) => <tr key={row.tool}><td>{row.tool}</td><td>≈ {rupiah(row.perPerson)} per orang</td><td>≈ {rupiah(15 * row.perPerson)}</td></tr>)}
          <tr><td><strong>KanbanKita Tim</strong></td><td>Per ukuran tim</td><td><strong>{rupiah(plans[1].monthly)}</strong></td></tr>
        </tbody>
      </table></div>
      <p className="mk-caption">Tarif Trello dan ClickUp per orang per bulan diambil dari halaman harga resmi masing-masing pada 31 Oktober 2026 untuk tagihan tahunan, lalu dikonversi ke Rupiah dengan kurs {rupiah(usdRate)} per dolar AS. Semua transaksi KanbanKita menggunakan Rupiah. Harga KanbanKita Tim adalah harga bulanan per paket, mencakup hingga 2 workspace. Trello gratis untuk hingga 10 kolaborator per workspace, dan ClickUp punya paket gratis dengan batasan fitur. Harga dapat berubah, jadi periksa situs resminya.</p>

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
