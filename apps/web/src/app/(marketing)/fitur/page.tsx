import Link from "next/link";
import Image from "next/image";
import { pageMetadata } from "@/lib/marketing/site";

export const metadata = pageMetadata(
  "Fitur aplikasi project management",
  "Fitur KanbanKita: tasks, board Kanban, sprint dengan story points, timeline, dan reports untuk tim kecil. Bisa import dari Trello dan ClickUp.",
  "/fitur",
);

export default function Page() {
  return (
    <section className="mk-wrap mk-prose">
      <h1>Fitur project management, dari backlog sampai selesai.</h1>
      <p className="mk-lead">
        KanbanKita menghubungkan task sehari-hari dengan rencana tim. Mulai dari fitur yang paling dibutuhkan, lalu tambahkan struktur ketika tim siap.
      </p>

      <h2>Tasks dengan konteks lengkap</h2>
      <p>
        Atur prioritas, label, assignee, tanggal, dan project. Tulis deskripsi dengan editor teks yang mendukung heading, daftar, tabel, dan checklist (ketik / untuk menyisipkan blok). Gunakan sub-task, relasi blocks dan blocked by, serta komentar untuk menjelaskan hasil yang diharapkan. My Tasks menampilkan semua task yang di-assign kepada Anda, dan menu pencarian membantu berpindah ke task, project, atau tim dengan cepat. Baca <Link href="/panduan/menulis-task-yang-jelas">cara menulis task yang jelas</Link>.
      </p>
      <Image className="mk-image" src="/screenshots/task.png" alt="Detail task KanbanKita dengan data demo" width={1440} height={960} sizes="(max-width: 800px) 92vw, 780px" />

      <h2>Board untuk melihat alur kerja</h2>
      <p>
        Kelompokkan task menurut status dan perbarui status ketika pekerjaan bergerak. Nama dan urutan status dapat disesuaikan melalui Settings, atau dimulai dari template workflow. Lihat <Link href="/panduan/kanban-board-tim-kecil">panduan Kanban board untuk tim kecil</Link>.
      </p>
      <Image className="mk-image" src="/screenshots/board.png" alt="Board task KanbanKita berdasarkan status" width={1440} height={960} sizes="(max-width: 800px) 92vw, 780px" />

      <h2>Sprints untuk iterasi yang fokus</h2>
      <p>
        Buat sprint dengan rentang tanggal dan hubungkan task yang akan dikerjakan. Beri estimasi story points pada task, bagikan poin ke developer, lalu bandingkan dengan kapasitas masing-masing developer pada panel kapasitas sprint. Estimasi dan kapasitas hanya dapat diubah oleh peran Project Manager, Solution Architect, atau Tech Lead. Lihat <Link href="/panduan/sprint-planning-tim-kecil">cara sprint planning untuk tim kecil</Link>.
      </p>
      <Image className="mk-image" src="/screenshots/cycles.png" alt="Tampilan Sprints KanbanKita dengan data demo" width={1440} height={960} sizes="(max-width: 800px) 92vw, 780px" />

      <h2>Projects dan Timeline</h2>
      <p>
        Kelompokkan task ke dalam project dengan tanggal target dan pantau progresnya. Timeline menampilkan project, sprint, dan task dalam satu jadwal, dengan tampilan mingguan, bulanan, atau kuartalan. Item yang belum punya tanggal tampil terpisah sebagai Unscheduled.
      </p>
      <Image className="mk-image" src="/screenshots/projects-light.png" alt="Halaman Projects KanbanKita dengan progres dan tanggal target, data demo" width={1920} height={1080} sizes="(max-width: 800px) 92vw, 780px" />
      <Image className="mk-image" src="/screenshots/timeline-light.png" alt="Timeline KanbanKita yang menampilkan project, sprint, dan task dalam satu jadwal, data demo" width={1920} height={1080} sizes="(max-width: 800px) 92vw, 780px" />

      <h2>Reports</h2>
      <p>
        Lihat lead time, waktu sejak task mulai dikerjakan, pekerjaan yang lama tertahan, beban kerja per anggota, serta komitmen dan carryover setiap sprint. Klik angka atau grafik untuk melihat task di baliknya. Batas hari dan minggu mengikuti zona waktu workspace. Gunakan laporan untuk menemukan hambatan proses, bukan untuk membandingkan anggota tim.
      </p>
      <Image className="mk-image" src="/screenshots/reports-light.png" alt="Halaman Reports KanbanKita dengan ringkasan kondisi delivery, data demo" width={1920} height={1080} sizes="(max-width: 800px) 92vw, 780px" />

      <h2>Kolaborasi dalam workspace</h2>
      <p>
        Administrator dapat mengirim undangan email dan menetapkan peran pekerjaan setiap anggota. Anggota yang menerima undangan dapat bekerja bersama pada task dan komentar. Satu akun dapat berpindah antar workspace. KanbanKita bisa dipasang di perangkat sebagai aplikasi web (PWA), dan menu aplikasi memakai istilah project management standar dalam bahasa Inggris.
      </p>

      <h2>Pindah dari ClickUp</h2>
      <p>
        Administrator dapat mengimpor task dari file export CSV ClickUp melalui Settings → Import. Status dan anggota dipetakan sebelum data disimpan; sub-task, komentar, checklist, label, dan tautan dokumen ikut terbawa. Task yang sudah pernah diimpor dilewati. Satu batch maksimal 500 task.
      </p>

      <h2>Pindah dari Trello</h2>
      <p>
        Administrator dapat mengimpor satu board Trello dari file JSON hasil export melalui Settings → Import. List Trello dipetakan ke status (atau dibuatkan status baru) dan anggota dipetakan ke pengguna tim sebelum data disimpan. Pilih project tujuan dan, jika perlu, sprint. Tombol validasi menampilkan hasilnya lebih dulu, sehingga tidak ada data yang tersimpan sebelum Anda yakin. Baca <Link href="/panduan/alternatif-trello">perbandingan Trello dan KanbanKita beserta cara pindahnya</Link>.
      </p>
      <ul>
        <li>Judul, deskripsi (format Markdown dikonversi ke editor), label, assignee, tanggal mulai, dan tenggat ikut terbawa. Zona waktu tanggal dapat dipilih.</li>
        <li>Checklist, komentar, dan lampiran berupa tautan dibawa sebagai bagian dari task.</li>
        <li>Kartu yang diarsipkan dilewati, kecuali Anda memilih untuk menyertakannya.</li>
        <li>Kartu yang sudah pernah diimpor dilewati dan tidak diubah. Satu file maksimal 2 MB atau 500 kartu, termasuk kartu arsip.</li>
        <li>Custom field Trello tidak diimpor, dan Anda akan diberi peringatan bila board memilikinya.</li>
      </ul>

      <h2>Untuk tim yang lebih besar</h2>
      <p>
        Fitur berikut bersifat opsional. Tim kecil dapat mengabaikannya dan tetap bekerja dengan Tasks, Board, dan Sprints.
      </p>
      <Image className="mk-image" src="/screenshots/workflow-light.png" alt="Halaman Workflow KanbanKita yang menampilkan alur status tim, data demo" width={1920} height={1080} sizes="(max-width: 800px) 92vw, 780px" />
      <ul>
        <li>
          <strong>Jadwal project (WBS).</strong> Susun rincian pekerjaan bertingkat, dependensi antar task (FS, SS, FF, SF dengan lag), milestone, dan kalender hari kerja dengan hari libur. Draf bersifat pribadi sampai Anda menerapkannya, dan jadwal dapat diekspor atau diimpor sebagai JSON.
        </li>
        <li>
          <strong>Epic dan hierarki pekerjaan.</strong> Kelompokkan Story, Task, dan Bug di bawah Epic, dengan Subtask di bawahnya. Administrator mengaktifkannya per workspace setelah meninjau pratinjau migrasi, sehingga workspace yang sudah berjalan tidak berubah tanpa persetujuan.
        </li>
        <li>
          <strong>Template workflow.</strong> Selain template Simple, tersedia template Enterprise Change Request dengan tahapan dari desain sampai release, field yang diharapkan terisi pada tahap tertentu, dan daftar dokumen yang perlu siap. Jika ada yang belum terpenuhi, KanbanKita memberi peringatan sebelum task dipindah, dan pengecualiannya tercatat. Template dipilih saat membuat tim atau melalui halaman Workflow.
        </li>
      </ul>

      <h2>Template sesuai kebutuhan</h2>
      <p>
        Saat mendaftar atau membuat workspace baru, pilih kebutuhan Anda dari 16 pilihan, misalnya Engineering &amp; Product, Content management, Marketing, Sales &amp; CRM, IT, Customer support, HR &amp; recruiting, Finance, Operations, PMO, Creative, Community, Professional services, Agency, Personal use, atau Other. KanbanKita menyiapkan status, label, field, dan beberapa contoh project serta task yang sudah ditandai Example, sehingga Anda tidak mulai dari halaman kosong dan bisa menghapus contohnya kapan saja.
      </p>

      <h2>Akses KanbanKita</h2>
      <p>
        Pendaftaran tersedia melalui halaman Buat akun. KanbanKita gratis untuk tim sampai 8 orang. Tim yang lebih besar membayar sesuai ukuran tim, bukan per orang, dan dapat berlangganan serta menaikkan paket dari Settings. Lihat <Link href="/harga">harga KanbanKita</Link>.
      </p>
      <div className="mk-actions">
        <Link className="mk-button" href="/register">Buat akun</Link>
        <Link className="mk-button secondary" href="/panduan/memulai-project-management-tim-kecil">Panduan memulai</Link>
      </div>
    </section>
  );
}
