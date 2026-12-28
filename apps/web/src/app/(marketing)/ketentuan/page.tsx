import Link from "next/link";
import { businessAddressText, businessPhone, contact, owner, pageMetadata, whatsappUrl } from "@/lib/marketing/site";

export const metadata = pageMetadata("Syarat dan ketentuan", "Syarat dan ketentuan KanbanKita: penggunaan akun dan workspace, lisensi, paket dan pembayaran, pengembalian dana, penghentian layanan, serta kontak bisnis pengelola.", "/ketentuan");

// Structure follows the Midtrans terms-and-conditions template for digital goods (13 Jan 2017).
export default function Page() {
  const email = <a href={`mailto:${contact}`}>{contact}</a>;
  const whatsapp = <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">{businessPhone}</a>;
  return <section className="mk-wrap mk-prose">
    <h1>Syarat dan ketentuan</h1>
    <p>Diperbarui 28 Desember 2026. KanbanKita adalah aplikasi project management berbasis web yang dimiliki dan dikelola oleh {owner}, perorangan, pemilik KanbanKita (&ldquo;kami&rdquo;). Hubungi {email} atau WhatsApp {whatsapp} untuk pertanyaan tentang ketentuan ini.</p>

    <h2>1. Syarat penggunaan</h2>
    <p>KanbanKita disediakan untuk Anda dengan syarat Anda menerima syarat, ketentuan, dan pemberitahuan di halaman ini, termasuk ketentuan tambahan yang berlaku pada halaman atau bagian tertentu situs, seperti halaman <Link href="/harga">Harga</Link> dan <Link href="/privasi">Privasi</Link>.</p>

    <h2>2. Ringkasan</h2>
    <p>Dengan membuat akun, menggunakan aplikasi, atau melakukan pembayaran, Anda menyetujui syarat dan ketentuan ini. Bacalah dengan saksama. Jika Anda tidak setuju, hentikan penggunaan situs dan aplikasi KanbanKita.</p>

    <h2>3. Perubahan layanan dan ketentuan</h2>
    <p>Kami dapat mengubah, menambah, atau menghentikan fitur, harga, konten, dan ketentuan ini dari waktu ke waktu. Perubahan penting akan diumumkan melalui situs atau email akun. Perubahan harga tidak berlaku untuk periode yang sudah Anda bayar. Jika terjadi kesalahan pencantuman harga, kami berhak menolak atau membatalkan pesanan dan akan mengembalikan pembayaran yang sudah diterima. Dengan terus menggunakan layanan setelah perubahan berlaku, Anda dianggap menyetujui perubahan tersebut.</p>

    <h2>4. Lisensi penggunaan</h2>
    <p>Kami memberikan hak yang tidak eksklusif dan tidak dapat dialihkan untuk mengakses dan menggunakan KanbanKita bagi keperluan tim Anda selama akun atau paket Anda aktif. Anda tidak diperbolehkan: (a) mengubah, membongkar, atau melakukan rekayasa balik atas aplikasi; (b) membuat karya turunan dari aplikasi; (c) menjual kembali atau memberikan akses aplikasi kepada pihak lain di luar anggota workspace; atau (d) mengganggu, membebani secara berlebihan, atau mencoba mengakses workspace tanpa izin.</p>

    <h2>5. Hak kekayaan intelektual</h2>
    <p>Aplikasi, nama, logo, desain, panduan, dan materi situs KanbanKita adalah milik {owner} selaku pemilik KanbanKita dan dilindungi hukum hak cipta Indonesia serta hukum yang berlaku. Template unduhan boleh digunakan dan disesuaikan untuk kebutuhan internal tim. Materi lain tidak boleh disalin, diterbitkan ulang, atau didistribusikan tanpa izin tertulis. Konten yang Anda masukkan ke workspace tetap menjadi milik Anda atau tim Anda.</p>

    <h2>6. Akun dan workspace</h2>
    <p>Anda perlu mendaftar dengan alamat email yang Anda kuasai dan memberikan informasi yang benar. Anda bertanggung jawab menjaga kerahasiaan password serta seluruh aktivitas yang terjadi pada akun Anda. Jangan membagikan akun, menyamar sebagai orang atau organisasi lain, atau mengundang orang yang tidak berhak mengakses pekerjaan tim. Admin workspace bertanggung jawab atas anggota yang diundang ke workspace tersebut.</p>

    <h2>7. Komunikasi elektronik</h2>
    <p>Anda setuju menerima email terkait akun, undangan, tagihan, perubahan layanan, dan ketentuan ini. Kami tidak mengirim email promosi tanpa persetujuan Anda.</p>

    <h2>8. Deskripsi layanan</h2>
    <p>Fitur yang tersedia dijelaskan di halaman <Link href="/fitur">Fitur</Link> dan <Link href="/harga">Harga</Link>. Fitur yang ditandai &ldquo;segera hadir&rdquo; belum tersedia dan bukan bagian dari layanan yang Anda bayar sampai fitur tersebut dirilis. Panduan di situs menjelaskan contoh proses, bukan jaminan hasil bisnis.</p>

    <h2 id="pembayaran">9. Paket, harga, dan pembayaran</h2>
    <ul>
      <li>Paket dimiliki oleh akun billing dan berlaku untuk workspace dalam akun tersebut. Paket Gratis berlaku untuk 1 workspace dengan 1–8 anggota. Paket berbayar ditentukan berdasarkan jumlah anggota, yaitu orang unik di semua workspace yang tercakup, dan mencakup sejumlah workspace sesuai daftar di halaman <Link href="/harga">Harga</Link>.</li>
      <li>Harga dicantumkan dalam Rupiah (IDR) per paket. Pajak yang berlaku, jika ada, akan dicantumkan pada tagihan.</li>
      <li>Pembayaran dilakukan di muka untuk periode bulanan atau tahunan. Paket tahunan dibayar seharga 10 bulan untuk 12 bulan layanan.</li>
      <li>Pesanan dibuat oleh admin workspace melalui halaman <Link href="/pesan">Pesan paket</Link>. Setelah pesanan dibuat, nomor pesanan, total tagihan, batas waktu pembayaran, dan instruksi pembayaran ditampilkan di halaman pesanan di situs KanbanKita. Pesanan yang tidak dibayar dalam 3 hari otomatis kedaluwarsa.</li>
      <li>Pembayaran online (virtual account bank, QRIS, e-wallet, dan kartu kredit/debit) diproses oleh payment gateway Midtrans (PT Midtrans) melalui jendela pembayaran di halaman pesanan KanbanKita. Transfer bank manual juga dapat tersedia. Rincian kartu atau rekening Anda diproses oleh penyedia pembayaran dan tidak disimpan oleh KanbanKita.</li>
      <li>Paket diaktifkan untuk akun billing Anda paling lambat 2 × 24 jam setelah pembayaran kami terima. Admin workspace dapat melihat nomor pesanan, total tagihan, status, dan tanggal pembayaran di halaman pesanan, yang dapat dibuka dari Settings → Plan &amp; billing.</li>
      <li>Paket tidak diperpanjang otomatis, dan aplikasi tidak mengirim pengingat perpanjangan. Tanggal berakhirnya periode dapat dilihat di Settings → Plan &amp; billing. Jika tidak diperpanjang, berlaku batas paket Gratis: workspace yang melebihi kuota menjadi hanya baca, dan jika jumlah anggota melebihi 8 orang kami dapat membatasi penambahan anggota sampai paket diperpanjang atau jumlah anggota disesuaikan. Pemilik akun billing dapat memilih workspace mana yang tetap aktif. Data workspace tidak dihapus karena perubahan paket.</li>
      <li>Admin workspace dapat upgrade ke paket yang lebih besar kapan saja melalui halaman Settings → Plan &amp; billing atau halaman <Link href="/pesan">Pesan paket</Link>. Upgrade berlaku sejak pembayaran diterima sampai akhir periode yang sudah dibayar, dan biayanya adalah selisih harga kedua paket untuk sisa periode tersebut, yang ditampilkan sebelum pembayaran. Perpanjangan dimulai saat periode berjalan berakhir. Selama paket masih aktif, perpanjangan atau perpindahan ke paket yang sama atau lebih kecil baru dapat dipesan mulai 30 hari sebelum periode berakhir, dan berlaku setelah periode tersebut berakhir.</li>
      <li>Kode voucher, jika tersedia, dimasukkan di halaman <Link href="/pesan">Pesan paket</Link> sebelum pesanan dibuat. Setiap voucher hanya dapat digunakan satu kali per akun billing, dalam masa berlaku dan kuotanya, serta untuk paket dan periode yang ditentukan. Voucher tidak berlaku untuk upgrade, tidak dapat digabung atau diuangkan, dan total pembayaran setelah voucher paling sedikit Rp 10.000. Voucher pada pesanan yang tidak dibayar dapat digunakan kembali selama masih berlaku. Jika pesanan dikembalikan dananya, jumlah yang dikembalikan adalah jumlah yang benar-benar dibayar dan voucher tidak dapat digunakan lagi.</li>
    </ul>

    <h2 id="pengembalian-dana">10. Pembatalan dan pengembalian dana</h2>
    <ul>
      <li>Anda dapat berhenti berlangganan kapan saja dengan tidak memperpanjang paket. Layanan tetap berjalan sampai akhir periode yang sudah dibayar.</li>
      <li>Pengembalian dana penuh diberikan jika: terjadi pembayaran ganda atau kelebihan bayar; paket tidak kami aktifkan dalam 2 × 24 jam setelah pembayaran diterima; atau permintaan diajukan dalam 7 hari sejak pembayaran pertama untuk sebuah workspace.</li>
      <li>Di luar kondisi tersebut, pembayaran untuk periode yang sedang berjalan tidak dapat dikembalikan.</li>
      <li>Jika kami menghentikan layanan atau mengakhiri akun Anda bukan karena pelanggaran ketentuan ini, kami mengembalikan dana secara proporsional untuk sisa periode yang belum digunakan.</li>
      <li>Ajukan permintaan ke {email} atau WhatsApp {whatsapp} dengan menyebutkan nama workspace dan bukti pembayaran. Dana yang disetujui dikembalikan ke metode atau rekening pembayaran asal paling lambat 14 hari kerja.</li>
    </ul>

    <h2>11. Dukungan</h2>
    <p>Dukungan tersedia melalui email {email} dan WhatsApp {whatsapp} pada hari kerja. Paket berbayar tidak termasuk jaminan ketersediaan atau perjanjian tingkat layanan (SLA) komersial. Hubungi kami sebelum menjadikan KanbanKita bagian dari proses yang membutuhkan komitmen layanan khusus.</p>

    <h2>12. Penangguhan dan penghentian</h2>
    <p>Kami dapat menangguhkan atau menghentikan akses akun atau workspace jika:</p>
    <ul>
      <li>terdapat dugaan penggunaan yang membahayakan keamanan atau stabilitas aplikasi;</li>
      <li>Anda melanggar ketentuan ini secara material; atau</li>
      <li>diwajibkan oleh hukum atau permintaan otoritas yang berwenang.</li>
    </ul>
    <p>Jika memungkinkan, kami memberi tahu Anda terlebih dahulu dan memberi kesempatan mengunduh data workspace.</p>

    <h2>13. Konten dan kewajiban pengguna</h2>
    <p>Anda menjamin bahwa Anda berhak menggunakan dan membagikan tugas, komentar, file, dan materi yang Anda masukkan ke workspace, dan bahwa konten tersebut:</p>
    <ul>
      <li>tidak mengandung virus, malware, atau kode berbahaya lainnya;</li>
      <li>tidak melanggar hak kekayaan intelektual atau privasi pihak lain; dan</li>
      <li>tidak melanggar hukum, mengancam, melecehkan, memfitnah, cabul, atau mengandung pornografi.</li>
    </ul>
    <p>Simpan salinan materi penting sesuai kebutuhan tim. Laporkan dugaan akses yang tidak semestinya melalui {email}.</p>

    <h2>14. Kerahasiaan dan keamanan</h2>
    <p>Kami menjaga kerahasiaan konten workspace dan hanya mengaksesnya bila diperlukan untuk dukungan yang Anda minta, keamanan, atau kewajiban hukum. Kami mengambil langkah yang wajar untuk mencegah akses tanpa izin ke server dan data aplikasi, termasuk penyimpanan password dalam bentuk hash.</p>

    <h2>15. Jaminan dan batasan tanggung jawab</h2>
    <p>Kami berupaya secara wajar menyediakan layanan dengan cermat sesuai ketentuan ini. Di luar itu, layanan disediakan &ldquo;sebagaimana adanya&rdquo;. Kami tidak menjamin layanan selalu bebas gangguan atau kesalahan, dan tidak bertanggung jawab atas keakuratan materi situs yang sudah tidak diperbarui atau sudah dihapus. Sejauh diizinkan hukum, tanggung jawab kami atas kerugian yang timbul dari penggunaan layanan dibatasi pada jumlah yang Anda bayarkan untuk workspace terkait dalam 3 bulan terakhir.</p>

    <h2>16. Ganti rugi</h2>
    <p>Anda setuju membebaskan {owner} (pemilik KanbanKita) dari klaim, kerugian, dan biaya pihak ketiga (termasuk biaya hukum yang wajar) yang timbul dari pelanggaran Anda terhadap ketentuan ini atau dari konten yang Anda masukkan ke workspace.</p>

    <h2>17. Privasi</h2>
    <p>Kami tidak menjual data pribadi Anda. Baca <Link href="/privasi">informasi privasi</Link> untuk memahami data yang kami simpan, layanan pendukung yang memprosesnya, dan pilihan analitik.</p>

    <h2>18. Hukum yang berlaku</h2>
    <p>Syarat dan ketentuan ini diatur oleh hukum yang berlaku di Republik Indonesia. Perselisihan akan diupayakan diselesaikan secara musyawarah terlebih dahulu.</p>

    <h2>19. Pertanyaan dan kontak</h2>
    <p>Kami menerima pertanyaan, masukan, dan keluhan tentang layanan, pembayaran, atau privasi.</p>
    <ul>
      <li>Email dukungan: {email}</li>
      <li>Kontak bisnis (telepon dan WhatsApp): {whatsapp}</li>
      <li>Nama merchant: {owner} (perorangan), pemilik KanbanKita</li>
      <li>Alamat bisnis: {businessAddressText}</li>
    </ul>
    <p className="mk-caption">KanbanKita (sebelumnya Moovit dan PMFlow). © 2026 {owner}. Seluruh hak dilindungi.</p>
  </section>;
}
