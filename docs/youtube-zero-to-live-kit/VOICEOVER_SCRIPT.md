# YouTube Voice-Over Script — Zero to Live (Bahasa Indonesia)

> **Target Durasi:** ~28–32 menit (kecepatan baca natural Bahasa Indonesia: ~130–140 kata/menit + jeda demo layar & timelapse)  
> **Gaya Bicara:** Santai, praktis, padat daging, *engineering-minded* — seperti ngobrol bareng sesama builder/PM/developer (tanpa hype berlebihan).  
> **Demo Brand:** **OpenKanban** (aplikasi project management ala ClickUp, English UI)  
> **Pasangan File:** Ikuti urutan prompt & checklist di `PLAYBOOK.md`.

---

## Cara Pakai Naskah Ini Saat Rekaman

- **`[VISUAL: ...]`** → Apa yang tampil di layar / kamera saat kalimat tersebut diucapkan.
- **`[NADA: ...]`** → Energi & tempo bicara.
- **`[JEDA]`** → Tarik napas 1 detik; sangat membantu saat potong-edit di timeline.
- Kalimat ditulis pendek-pendek agar enak dibaca langsung dari teleprompter atau layar kedua tanpa terasa seperti membaca esai.

---

## Chapter 0 — Hook & Demo Hasil Akhir (0:00 – 1:30)

`[VISUAL: Montage cepat 20 detik aplikasi OpenKanban yang sudah LIVE di URL Vercel: tampilan 3-panel ala ClickUp (dark/light toggle), drag card di Kanban yang langsung dicegat dialog Workflow Gate, upload file ClickUp CSV & Trello JSON yang langsung berubah jadi task, lalu tekan Cmd+K untuk search instan]`  
`[NADA: Tajam, langsung ke inti, percaya diri]`

Banyak orang masih mengira bikin aplikasi pakai AI itu ujung-ujungnya cuma jadi prototipe CRUD mainan. Begitu fitur mulai kompleks, kodenya berantakan, bug muncul di mana-mana, dan nggak pernah benar-benar siap masuk production.

`[JEDA]`

Hari ini kita mau buktiin sebaliknya.

`[VISUAL: Cut ke talking head + overlay singkat checklist fitur]`

Kita bakal bangun sebuah aplikasi project management ala ClickUp bernama **OpenKanban** — dari **folder kosong**, sampai **LIVE di production** pakai URL publik di Vercel dan PostgreSQL.

Bukan sekadar to-do list biasa. Di dalam satu video ini, kita bakal bangun:
- Workspace tiga panel yang cepat dan *keyboard-first* lengkap dengan Kanban board, Cycles, Projects, dan *full-text search* `Cmd+K`.
- **Workflow Gate** — aturan gerbang kualitas yang ngecek custom field dan deliverable sebelum task boleh lompat status.
- Dan **One-Click Migration Importer** dari **ClickUp CSV** dan **Trello JSON**, lengkap dengan *preview*, *mapping* status, sampai proteksi anti-duplikat.

`[VISUAL: Diagram singkat 2 model: Opus (Arsitek & Orchestrator) → Sonnet (Eksekutor)]`

Rahasianya bukan di satu prompt ajaib. Rahasianya ada di **workflow engineering** dan **pembagian peran dua model**:
Kita pakai model kelas berat **Opus dengan high reasoning** khusus sebagai arsitek, reviewer, dan orchestrator — lalu eksekusi koding hariannya kita serahkan *hands-off* ke model yang lebih cepat dan hemat, yaitu **Sonnet**.

Yuk kita mulai dari nol.

---

## Chapter 1 — Kenapa Vibe Coding Gagal & Arsitektur 2-Model (1:30 – 3:30)

`[VISUAL: Talking head + diagram alur full di layar: Ide → /grill-me → PRD.md → Fresh Review & IMPLEMENTATION_PLAN.md → Opus Orchestrator → Sonnet Subagent → Quality Gates → Live]`  
`[NADA: Mengajar dengan tenang, seperti sesi whiteboard bareng tim]`

Sebelum kita buka VS Code, ada satu alasan besar kenapa kebanyakan *vibe coding* mentok di tengah jalan.

Biasanya orang langsung ngetik satu paragraf panjang ke AI: *"Buatin saya app mirip ClickUp lengkap sama database dan import Trello."* Lalu AI langsung ngebut nulis puluhan file.

Di menit-menit awal memang kelihatan keren. Tapi begitu masuk fitur keempat atau kelima, mulai kejadian **context rot**. AI lupa skema database yang dia bikin sendiri, *edge case* nggak pernah dibahas di awal, dan kalau kamu pakai model paling mahal buat nulis setiap baris CSS atau boilerplate komponen, kuota dan biayamu habis duluan sebelum fitur intinya selesai.

`[JEDA]`

Makanya hari ini kita pakai alur yang jauh lebih terstruktur — di dalam **VS Code dengan Claude Code** plus koleksi **skills dari Matt Pocock**:

1. **Fase Ideasi (`/grill-me`)** — Kita suruh **Opus** mewawancarai kita satu per satu pertanyaan untuk membedah semua celah desain sebelum nulis spesifikasi.
2. **Master `PRD.md`** — Masih pakai **Opus**, kita turunkan hasil wawancara jadi satu dokumen sumber kebenaran: ada High-Level Architecture, Low-Level Design, Data Model, UI/UX plan, sampai diagram alur Mermaid.
3. **Audit PRD & `IMPLEMENTATION_PLAN.md`** — Kita buka sesi **Opus yang fresh** untuk mengkritisi PRD kita sendiri, menutup lubang keamanan atau *race condition*, lalu memecah proyek jadi *vertical slice* kecil.
4. **Orchestration Loop** — Di sini bagian paling serunya. **Opus** tetap pegang kendali di chat utama, tapi setiap kali harus ngoding satu slice, dia mendelegasikannya ke *custom subagent* bernama **`implementer`** yang kita kunci ke model **Sonnet**.
5. **Quality Gates** — Setiap kali Sonnet selesai ngoding, bukan langsung kita percaya. Opus wajib nge-review diff-nya, jalanin TDD unit test buat logika kritis, *typecheck*, *lint*, dan *build*.

`[VISUAL: Zoom ke folder kosong di VS Code]`

Oke, teorinya cukup. Ini folder proyeknya — masih benar-benar kosong. Sekarang kita masuk ke Fase 1.

---

## Chapter 2 — Fase 1: Ideasi Pakai `/grill-me` (3:30 – 7:30)

`[VISUAL: Layar VS Code folder kosong, panel Claude Code terbuka di kanan, pastikan model aktif terlihat: Opus (High)]`  
`[NADA: Fokus, interaktif, seperti sedang brainstorming sungguhan]`

Di tahap pertama ini, aku nggak langsung minta Claude bikin PRD, apalagi bikin kode.

Aku panggil skill **`/grill-me`** dari Matt Pocock, lalu aku masukkan **Prompt 1** yang berisi garis besar ide **OpenKanban**: Core MVP ala ClickUp, ditambah dua fitur pembeda kita — **ClickUp & Trello Importer** serta **Workflow Gate** — plus batasan arsitekturnya: single Next.js App Router repo, Drizzle ORM, PostgreSQL, dan target deploy ke Vercel tanpa ketergantungan OAuth atau SMTP dulu supaya bisa langsung live bersih.

`[VISUAL: Paste Prompt 1 & tekan Enter. Tunggu Opus mulai bertanya satu per satu]`

Lihat cara kerja `/grill-me`. Dia nggak langsung *iya-iya aja* lalu nebak sendiri. Dia langsung masuk ke cabang keputusan paling penting dan nanya satu per satu.

`[VISUAL: Highlight 3–4 pertanyaan paling tajam dari Opus di layar, potong bagian tunggu yang lama]`

Nah, perhatikan pertanyaan-pertanyaan yang muncul ini — ini contoh kenapa fase wawancara itu mahal nilainya:

- **Pertama soal Workflow Gate:** Kalau sebuah task melompati dua status sekaligus — misalnya dari *Backlog* langsung diseret ke *Done* — apakah gate di status tengah seperti *QA Review* ikut dicek? Jawabannya **iya**, harus kumulatif berdasarkan urutan posisi status, kalau nggak orang bisa curang lompat kolom.
- **Kedua soal Importer:** Kalau admin nggak sengaja meng-upload file CSV ClickUp atau JSON Trello yang sama dua kali, apa yang terjadi? Jangan sampai muncul task dobel. Jadi kita kunci: harus **idempotent** per tim menggunakan tabel pemetaan external ID, dan re-import nggak boleh menghidupkan lagi task yang sengaja sudah dihapus.
- **Ketiga soal Deploy ke Vercel:** Karena kita targetin Vercel + Neon atau Supabase, kita putusin untuk pakai satu repo Next.js yang modular, bukan monorepo berat, dan pastikan *database client*-nya diinisialisasi secara *lazy* supaya proses `next build` nggak meledak.

`[JEDA]`

Bayangkan kalau tiga hal tadi nggak kita kunci di awal. Kita pasti baru sadar pas aplikasi sudah setengah jadi — dan bongkar skema database di tengah jalan itu selalu bikin pusing.

Setelah sekitar 6 sampai 8 putaran tanya-jawab, Opus menyatakan semua keputusan sudah jelas dan nggak ada lagi ambiguitas. Sekarang kita siap masuk ke Fase 2.

---

## Chapter 3 — Fase 2: Generate Master `PRD.md` + Diagram Mermaid (7:30 – 11:30)

`[VISUAL: Masih di sesi Opus yang sama, paste Prompt 2 (`/write-a-prd`) dan jalankan]`  
`[NADA: Antusias tapi tetap terukur]`

Sekarang seluruh konteks diskusi kita ada di kepala Opus. Di **Prompt 2**, kita minta dia menuangkan semuanya ke satu file master **`PRD.md`** di root proyek.

Perhatikan struktur yang kita wajibkan di dalam `PRD.md`:
1. Visi produk, goals, dan non-goals supaya scope nggak melebar.
2. Functional requirements yang detail termasuk *edge case*.
3. Tech stack & struktur folder modular.
4. **High-Level Architecture** lengkap dengan diagram Mermaid.
5. **Low-Level Design** — termasuk alur hashing password `scrypt`, cara bikin nomor task berurutan yang aman dari *race condition*, algoritma `evaluateEntryRequirements` untuk Workflow Gate, pipeline import ClickUp dan Trello, sampai strategi index `tsvector` di PostgreSQL.
6. **Data Models & ERD** lengkap dalam bentuk tabel sekaligus Mermaid `erDiagram`.
7. **UI/UX Plan**, **Sequence Diagrams**, dan **Roadmap** berbasis *vertical slice*.

`[VISUAL: Timelapse singkat saat PRD.md selesai ditulis, lalu buka PRD.md side-by-side dengan VS Code Markdown Preview (Ctrl+Shift+V)]`

Ini bagian yang paling enak dilihat. Karena kita sudah pasang ekstensi Mermaid Preview di VS Code, kita bisa langsung cek arsitekturnya secara visual.

`[VISUAL: Scroll pelan menampilkan Diagram HLA → ERD Database → Sequence Diagram Workflow Gate & Importer]`

Lihat di sini:
- Ini diagram **High-Level Architecture**-nya: jelas batas antara komponen klien, Server Actions, domain murni untuk Workflow Gate & Importer, sampai ke PostgreSQL.
- Turun ke bawah, ini **ERD**-nya: relasi `workspaces`, `teams`, `workflow_statuses`, `issues`, tabel `team_fields` dan `team_deliverables` untuk Workflow Gate, serta tabel mapping khusus untuk ClickUp dan Trello.
- Dan ini **Sequence Diagram**-nya: kelihatan banget alur *upload → preview di browser → validasi ulang di server → transaksi database tunggal*.

Dengan dokumen sejelas ini, siapa pun — baik developer manusia maupun AI subagent — nggak perlu menebak-nebak lagi.

---

## Chapter 4 — Fase 3: Audit PRD & `IMPLEMENTATION_PLAN.md` (11:30 – 15:00)

`[VISUAL: Buka chat Claude Code BARU (fresh context), tetap di model Opus (High), lalu paste Prompt 3]`  
`[NADA: Kritis, seperti senior/staff engineer sedang review dokumen]`

Sekarang ada satu trik penting yang sering dilewatkan orang: **jangan pernah minta AI mengaudit PRD-nya sendiri di chat yang sama.**

Kalau di chat yang sama, dia cenderung bias dan bilang *"dokumen kita sudah bagus kok."*

Jadi di sini aku buka **sesi chat baru yang bersih**, tetap pakai **Opus High**, dan aku kasih peran sebagai *Principal Staff Engineer* lewat **Prompt 3**. Tugasnya ada dua:
- Pertama, cari lubang keamanan, *race condition*, atau jebakan deployment di `PRD.md` lalu perbaiki langsung.
- Kedua, turunkan `PRD.md` menjadi file **`IMPLEMENTATION_PLAN.md`** yang ramping dan terpecah per *vertical slice* dari Phase 0 sampai Phase 9.

`[VISUAL: Highlight temuan audit Opus di layar]`

Nah, lihat hasil auditnya! Ini bukan basa-basi — Opus beneran nemu hal-hal krusial sebelum satu baris kode pun ditulis:
- Misalnya batas ukuran payload *Server Action* Next.js secara default cuma 1 MB, padahal export JSON Trello bisa sampai 2 MB — jadi `bodySizeLimit` di `next.config.ts` harus dinaikkan ke 4 MB.
- Sanitasi HTML dari deskripsi ClickUp dan Trello wajib dilakukan di sisi server sebelum disimpan ke database supaya aman dari XSS.
- Dan pembangkitan nomor task seperti `ENG-1`, `ENG-2` harus memakai *row lock* di dalam transaksi supaya dua request bersamaan nggak tabrakan.

`[VISUAL: Tampilkan IMPLEMENTATION_PLAN.md, lalu buka CLAUDE.md dan .claude/agents/implementer.md]`

Sekarang kita cek dua file paling penting sebelum mulai ngoding:
1. **`CLAUDE.md`** — ini buku aturan main di repo kita: batas folder, aturan keamanan, kapan TDD wajib dijalankan, dan perintah verifikasi.
2. **`.claude/agents/implementer.md`** — lihat bagian *frontmatter* paling atas ini: **`model: sonnet`**.

`[VISUAL: Zoom ke baris `model: sonnet` di .claude/agents/implementer.md]`

Artinya, begitu kita masuk ke mode orchestrator, Opus di chat utama tinggal memanggil subagent `implementer`, dan otomatis semua pekerjaan koding beratnya dikerjakan oleh **Sonnet** dengan instruksi yang super fokus — tanpa membebani jendela konteks utama kita.

---

## Chapter 5 — Fase 4: Opus Orchestrator × Sonnet Execution (Core MVP) (15:00 – 20:00)

`[VISUAL: Di chat Opus utama, paste Prompt 4 (Orchestrator Mode) untuk mulai dari Phase 0 & Phase 1]`  
`[NADA: Energik, seperti sedang memandu penonton melihat ruang kontrol]`

Sekarang kita nyalakan mesinnya. Aku masukkan **Prompt 4** untuk mengaktifkan **Orchestrator Mode**.

Aturannya tegas: **Opus dilarang menulis kode fitur secara langsung**, kecuali kalau Sonnet mentok dua kali di masalah arsitektur yang sama. Tugas Opus cuma empat hal:
1. Bikin *Slice Brief* yang sempit dan presisi.
2. Delegasikan ke subagent `implementer` (Sonnet).
3. Review hasil `git diff` dan pastikan quality gate (`typecheck`, `lint`, `test`) hijau.
4. Commit dan pasang `git tag` checkpoint setelah setiap milestone lolos.

`[VISUAL: Tunjukkan di UI Claude Code saat Opus memanggil subagent implementer (Sonnet) → masuk timelapse 4x dengan overlay label fase: Phase 0 Scaffold → Phase 1 Drizzle Schema & Migrations → Phase 2 Auth & Workspace Bootstrap]`

Lihat pola kerjanya. Opus baca `IMPLEMENTATION_PLAN.md`, meramu brief kecil khusus Phase 0 dan Phase 1, lalu menyerahkannya ke Sonnet. Sonnet langsung jalan: bikin struktur Next.js, konfigurasi Tailwind v4 + shadcn, skema Drizzle, sampai migrasi PostgreSQL lokal.

`[VISUAL: Pause timelapse di momen Opus melakukan review / menemukan satu isu kecil dan mengembalikannya ke Sonnet]`

Nah, stop sebentar di momen ini — ini contoh nyata kenapa arsitektur dua model ini bekerja dengan baik.

`[JEDA]`

Di sini Sonnet sempat lupa mengecek keanggotaan workspace di salah satu Server Action (atau ada type mismatch kecil saat build). Bukannya langsung lanjut, Opus nangkep di tahap review, kirim catatan revisi singkat balik ke Sonnet, Sonnet perbaiki, `typecheck` dan `build` langsung hijau, lalu kita pasang `git tag` checkpoint.

`[VISUAL: Timelapse lanjut ke Phase 3 (3-Panel Shell & Tasks CRUD) dan Phase 4 (Kanban Board, Cycles, Projects, Filters, Search/Cmd+K), lalu switch ke Chrome localhost:3000]`

Oke, blok Core MVP sudah selesai! Mari kita uji langsung di browser.

`[VISUAL: Live browser walkthrough di localhost:3000: daftar akun baru → otomatis masuk workspace dengan tim Engineering & status default → buat task baru → buka detail panel Tiptap → pindah ke Kanban board dan drag card antar kolom → ganti dark/light theme → tekan Cmd+K untuk cari task]`

Cepat banget kan? Kita daftar akun baru, workspace langsung ke-bootstrap otomatis tanpa setup manual. Tampilan tiga panelnya rapi, drag-and-drop di Kanban langsung tersimpan ke PostgreSQL, dan tekan `Cmd+K` langsung menembak PostgreSQL `tsvector` full-text search.

Sekarang kita masuk ke bagian yang paling membedakan aplikasi ini dari demo AI biasa: **dua fitur signature kita dengan TDD.**

---

## Chapter 6 — Fase 5: Fitur Signature dengan TDD — Workflow Gate & Importers (20:00 – 25:30)

`[VISUAL: Kembali ke VS Code Claude Code, jalankan Phase 5 (Workflow Gates), Phase 6 (ClickUp CSV Importer), dan Phase 7 (Trello JSON Importer)]`  
`[NADA: Antusias, menekankan disiplin software engineering]`

Kalau bikin tampilan UI mungkin masih bisa kita cek pakai mata. Tapi dua fitur berikutnya punya logika bisnis yang licin banget:
- **Workflow Gate** — aturan syarat masuk status dengan kondisi bersyarat dan lompatan fase.
- **ClickUp CSV & Trello JSON Importer** — parsing format tanggal, karakter escape, hierarki subtask bertingkat, sampai idempotency.

Kalau dua modul ini kita suruh AI nebak tanpa test, hampir pasti banyak bug tersembunyi. Makanya di `CLAUDE.md`, kita wajibkan **strict TDD** buat `src/lib/workflow/` dan `src/lib/importers/`: **tulis Vitest unit test yang merah dulu, baru tulis implementasinya sampai hijau.**

`[VISUAL: Split screen / zoom terminal saat Vitest jalan — tunjukkan test case merah → lalu hijau semua untuk gates.test.ts, clickup.test.ts, dan trello.test.ts]`

Lihat daftar test-nya di Vitest:
- Untuk **Workflow Gate**: ngetes kondisi pindah ke *Backlog* atau *Cancelled* nggak boleh diblokir, ngetes lompat dua status tetap memunculkan syarat fase tengah, sampai ngetes deliverable bersyarat.
- Untuk **ClickUp & Trello**: ngetes parsing tanggal GMT+7, perataan cucu subtask (*ancestor flattening*), parent yang hilang, sanitasi link berbahaya, sampai kartu arsip di Trello.

Semuanya hijau! Sekarang yuk kita coba langsung di browser pakai dua file fixture demo yang sudah kita siapkan.

### Demo Live 1 — Workflow Gate
`[VISUAL: Di browser, buka Settings → Workflow Gates, tunjukkan konfigurasi custom field & deliverable yang wajib sebelum masuk status QA Review / Done]`

Di tim Engineering ini, kita pasang aturan Workflow Gate: sebelum sebuah task boleh masuk ke tahap rilis atau *Done*, field wajib harus terisi dan deliverable misalnya **QA Sign-off** harus berstatus *Ready* atau *Signed*.

`[VISUAL: Buka Kanban Board → drag sebuah task langsung ke kolom Done → dialog Workflow Gate langsung muncul menampilkan daftar syarat yang belum terpenuhi]`

Coba kita seret task ini langsung ke *Done*. **Boom!** Langsung dicegat. Sistem memberi tahu dengan jelas apa saja syarat yang kurang.

`[VISUAL: Klik Cancel → buka detail task → isi field wajib & ubah deliverable jadi Ready/Signed → drag ulang ke Done → berhasil mulus!]`

Sekarang kita lengkapi syaratnya di panel detail, ubah deliverable-nya jadi *Signed*, lalu kita seret lagi ke *Done*… langsung lolos mulus.

### Demo Live 2 — One-Click ClickUp CSV & Trello JSON Import
`[VISUAL: Buka Settings → Import → upload sample-clickup.csv]`

Lanjut ke migrasi ClickUp. Aku upload file `sample-clickup.csv`.

Perhatikan: file langsung di-preview di browser **sebelum menyentuh database**. Di sini kelihatan:
- 6 task terbaca lengkap dengan checklist, komentar, dan link Google Docs.
- Task `cu-103` yang merupakan cucu subtask otomatis diratakan ke induk tertingginya dengan peringatan yang transparan.
- Task `cu-105` yang induknya nggak ikut ter-export juga ditangani rapi sebagai top-level task.
- Status `preprod` dari ClickUp bisa kita petakan eksplisit ke status tim kita, bukan asal ditebak.

`[VISUAL: Klik Validate Preview → Import 6 tasks → buka daftar task → lalu upload ulang sample-clickup.csv yang sama untuk membuktikan semua 6 task di-skip (idempotent)]`

Kita klik **Validate**, lalu **Import** — semua masuk dalam satu transaksi database. Dan coba kalau kita upload file yang sama persis untuk kedua kalinya… nol duplikat! Semua langsung terdeteksi sudah pernah di-import dan di-skip dengan aman.

`[VISUAL: Lanjut upload sample-trello.json → tunjukkan toggle "Include archived cards", mapping list, lalu Validate → Import → cek task hasil import lengkap dengan checklist & komentar]`

Hal yang sama untuk **Trello JSON**: begitu `sample-trello.json` di-upload, kita bisa lihat kartu aktif dan kartu arsipnya, petakan tiap list Trello ke status di **OpenKanban**, validasi di server, lalu import sekali klik. Deskripsi markdown, checklist yang sudah tercentang, sampai komentar asli langsung rapi masuk ke workspace kita.

---

## Chapter 7 — Fase 6: Playwright Smoke Test & Deploy Live (25:30 – 29:00)

`[VISUAL: Kembali ke VS Code, paste Prompt 5 ke Opus untuk Playwright smoke test + audit pre-deploy]`  
`[NADA: Mantap, masuk ke fase puncak menuju Go-Live]`

Fitur sudah lengkap di lokal, tapi belum sah dibilang selesai sebelum teruji end-to-end dan beneran **LIVE** di internet.

Lewat **Prompt 5**, aku minta Opus mendelegasikan pembuatan **Playwright smoke test** ke Sonnet untuk menguji seluruh jalur kritis otomatis di browser beneran: mulai dari signup, Workflow Gate blocked sampai unlocked, import ClickUp dan Trello, re-import anti-duplikat, sampai pencarian `Cmd+K`.

`[VISUAL: Tunjukkan terminal menjalankan npm run typecheck && npm run lint && npm test && npm run build && npm run e2e — semua PASS]`

Typecheck hijau. Lint hijau. Vitest hijau. Production `next build` hijau. Dan Playwright smoke test hijau semua!

Sekarang waktunya **Go-Live**.

`[VISUAL: Terminal menjalankan Drizzle migrate ke Neon/Supabase DATABASE_URL (sensor/blur connection string), lalu git push ke GitHub, lalu layar Vercel dashboard sedang building → berubah jadi Ready dengan confetti/preview]`

Langkahnya cuma tiga dan super bersih karena kita nggak ketergantungan kunci OAuth atau SMTP:
1. Kita jalankan `drizzle-kit migrate` mengarah ke database PostgreSQL kita di Neon/Supabase.
2. Kita push kode ke repository GitHub yang sudah tersambung dengan Vercel, lalu pastikan `DATABASE_URL` dan `NEXT_PUBLIC_APP_URL` terpasang di Environment Variables Vercel.
3. Tunggu build Vercel selesai… dan **Ready!**

`[VISUAL: Buka URL HTTPS publik Vercel di jendela Chrome Incognito baru → Signup akun fresh → buat task → uji Workflow Gate → upload sample-trello.json → buka Cmd+K]`

Aku buka URL publiknya di jendela Incognito yang benar-benar bersih. Daftar akun baru, masuk ke workspace, tes Workflow Gate, upload file Trello… semuanya jalan cepat langsung di production!

Dari folder kosong, sampai aplikasi SaaS yang beneran bisa dipakai tim hari ini.

---

## Chapter 8 — Breakdown Biaya, Lessons Learned & Penutup (29:00 – 32:00)

`[VISUAL: Talking head + kartu ringkasan perbandingan peran Opus vs Sonnet + estimasi penggunaan token/biaya aktual dari sesi rekamanmu]`  
`[NADA: Reflektif, jujur, memberi takeaway yang bisa langsung dipraktikkan penonton]`

Sebelum kita tutup, ini bagian yang paling sering ditanyakan: **berapa biaya dan pemakaian tokennya, dan apa pelajaran terpentingnya?**

`[VISUAL: Tampilkan angka real dari `/cost` atau dashboard Claude milikmu]`

Dengan memisahkan **Opus** sebagai arsitek/orchestrator dan **Sonnet** sebagai eksekutor *slice-by-slice*:
- Bagian yang butuh penalaran dalam — `/grill-me`, `PRD.md`, audit keamanan, dan review diff — dapat kualitas terbaik dari Opus.
- Bagian yang repetitif dan butuh banyak penulisan kode — ratusan baris komponen UI, Server Actions, dan test — ditangani jauh lebih cepat dan hemat oleh Sonnet.

Kalau aku boleh rangkum **tiga pelajaran paling penting** buat kalian yang mau meniru workflow ini:

1. **Investasi 15 menit di `/grill-me` dan audit PRD menghemat berjam-jam debugging.** Masalah terbesar AI coding hampir selalu berasal dari spesifikasi yang kabur, bukan modelnya yang bodoh.
2. **Jangan pernah kasih seluruh proyek ke satu prompt.** Pecah jadi *vertical slice* kecil, simpan konteks tetap bersih, dan pasang `git tag` di setiap milestone.
3. **TDD + Quality Gates adalah sabuk pengamanmu.** Terutama saat mendelegasikan koding ke model yang lebih ringan, unit test dan *typecheck* yang ketat bikin kamu nggak perlu menebak-nebak apakah kode AI-nya beneran jalan.

`[VISUAL: End card dengan link repo GitHub, Prompt Pack, dan live demo]`

Semua yang kita pakai hari ini — mulai dari **Prompt Pack lengkap**, template **`CLAUDE.md`**, file subagent **`implementer.md`**, sampel **ClickUp CSV & Trello JSON**, sampai link **live demo**-nya — sudah aku taruh lengkap di deskripsi di bawah supaya kalian bisa langsung coba sendiri.

Kalau kalian pengin aku bedah lebih dalam salah satu bagiannya — misalnya detail optimasi database atau cara nambahin fitur lanjutan seperti Gantt timeline dan payment gateway — tulis aja di kolom komentar.

Terima kasih sudah nonton sampai habis, jangan lupa like dan subscribe, dan sampai ketemu di video berikutnya!

---

## Bonus — Metadata YouTube Siap Pakai

### Opsi Judul Video (Bahasa Indonesia)
1. **Bangun App SaaS ala ClickUp (OpenKanban) dari NOL sampai LIVE pakai AI (Opus + Sonnet Workflow)**
2. **Stop Vibe Coding! Cara Bikin App Full-Stack + Workflow Gate dari 0 ke Production pakai Claude Code**
3. **1 Video Zero to Live: Arsitektur AI 2-Model (Opus Arsitek × Sonnet Eksekutor) di VS Code**

### Opsi Teks Thumbnail (Maks 3–4 Kata)
- `OPUS + SONNET` / `0 → LIVE`
- `BUKAN VIBE CODING` / `ZERO TO LIVE`
- `ARSITEK AI` / `1 VIDEO LIVE`

### Deskripsi & Timestamps Siap Tempel
```text
Di video ini kita membangun OpenKanban — aplikasi project management ala ClickUp — dari folder kosong sampai LIVE di Vercel + PostgreSQL, lengkap dengan Workflow Gate dan One-Click Import dari ClickUp (CSV) & Trello (JSON), menggunakan Claude Code di VS Code, Matt Pocock skills, dan arsitektur multi-model (Opus sebagai Architect/Orchestrator + Sonnet sebagai Subagent Executor).

🔗 Resources & Links:
- Live Demo: [URL_VERCEL]
- GitHub Repo (PRD, CLAUDE.md, Subagent, Fixtures): [URL_GITHUB]
- Matt Pocock Skills: [URL_SKILLS]

⏱️ Timestamps:
00:00 Hook & Demo Hasil Akhir (Live di Vercel)
01:30 Kenapa Vibe Coding Gagal & Arsitektur 2-Model
03:30 Fase 1: Ideasi & Bedah Edge Case pakai /grill-me (Opus)
07:30 Fase 2: Generate Master PRD.md + Diagram Mermaid
11:30 Fase 3: Audit PRD & Buat IMPLEMENTATION_PLAN.md (Fresh Opus)
15:00 Fase 4: Opus Orchestrator × Sonnet Subagent (Core MVP)
20:00 Fase 5: TDD untuk Workflow Gate & Importer ClickUp/Trello
25:30 Fase 6: Playwright Smoke Test & Deploy Live (Vercel + Postgres)
29:00 Breakdown Biaya, Lessons Learned & Repo Link
```
