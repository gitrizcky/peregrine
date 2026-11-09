# Langganan multi-workspace (akun billing)

## Konteks

Saat ini langganan berlaku per workspace. Order terikat ke `orders.workspaceId`, dan batas anggota dihitung lewat `workspaceMemberLimit(workspaceId)` di `apps/web/src/lib/server/orders.ts`. Akibatnya, program manager di perusahaan consulting yang memegang beberapa client harus membayar langganan terpisah untuk setiap workspace. Menggabungkan semua client ke satu workspace juga tidak cocok, karena data antar-client harus tetap terpisah.

Tujuannya: satu langganan, yang dimiliki sebuah **akun billing**, mencakup beberapa workspace.

Keputusan yang sudah disetujui:
- **Kuota workspace per paket:** Gratis 1, Tim 2, Tumbuh 5, Skala 10, 50+ 20. Akun gratis tidak bisa punya lebih dari satu workspace.
- **Batas anggota tetap seperti sekarang** (8/15/30/50/100), tapi dihitung **gabungan**: jumlah orang unik di semua workspace dalam akun. Orang yang ada di beberapa workspace dihitung satu kali.
- **Harga tidak berubah.** Kuota workspace masuk ke paket yang sudah ada.
- **Workspace di atas kuota menjadi hanya baca.** Ini berlaku saat langganan habis, saat turun paket, dan untuk akun gratis lama yang sudah punya lebih dari satu workspace. Data tetap bisa dilihat, tapi tidak bisa diubah.

## Model data (migrasi baru di `packages/database/migrations/`, schema di `packages/database/src/schema.ts`)

- **Tabel baru `billing_accounts`** dengan kolom `id`, `owner_id` (users), dan `created_at`.
- **Tabel `workspaces`** mendapat dua kolom:
  - `billing_account_id`: not null, setelah backfill.
  - `billing_rank`: int, nullable. Diisi oleh pemilik akun untuk memilih workspace mana yang tetap aktif.
- **Tabel `orders`** mendapat `billing_account_id` (not null, setelah backfill). `workspace_id` dibuat nullable dan disimpan sebagai riwayat.
- **Backfill.** Workspace dikelompokkan berdasarkan `workspaces.created_by`, satu akun per pembuat. Order ikut akun workspace-nya.
- **Pengecekan sebelum migrasi.** Jalankan query ke data produksi untuk mencari pembuat yang punya lebih dari satu workspace dengan order **paid** yang masih aktif. Kasus seperti ini tidak bisa digabung otomatis, karena dua masa langganan akan bertumpuk. Jumlahnya kemungkinan 0–1, jadi ditangani manual: workspace tersebut dipisah jadi akun sendiri dengan aturan "legacy". Query ini harus dijalankan dan hasilnya diperiksa sebelum migrasi.

## Logika billing

- **`lib/billing/plans.ts`:** tambah field `workspaces` ke setiap paket (1/2/5/10/20). Field ini otomatis dipakai oleh /harga dan /pesan.
- **`lib/server/orders.ts`:** semua fungsi dipindah dari tingkat workspace ke tingkat akun:
  - `workspaceSegments` menjadi `accountSegments(accountId)`.
  - `workspaceMemberLimit` menjadi `accountLimits(workspaceId)`, yang mengembalikan `{ memberLimit, workspaceLimit, planName, accountId }`.
  - Tambah `accountMemberCount(accountId)`, yaitu jumlah `count(distinct user_id)` di semua workspace dalam akun.
  - Fungsi `buildSegments`, `currentSubscription`, dan `upgradeQuote` di `lib/billing/subscription.ts` dipakai ulang tanpa perubahan.
- **`createOrder` dan `priceOrder`:** input tetap `workspaceId` agar /pesan tidak banyak berubah, tapi dipetakan ke akunnya. Pengecekan `too-many-members` memakai jumlah anggota gabungan. Siapa pun yang Admin di salah satu workspace dalam akun boleh membayar.
- **Fungsi baru `workspaceWritable(workspaceId, db)`** di `lib/server/billing-access.ts`:
  - Mengambil kuota workspace dari paket yang berlaku.
  - Mengurutkan workspace dalam akun berdasarkan `billing_rank` (yang diisi lebih dulu), lalu `created_at`.
  - Workspace di urutan ke-N dalam kuota bisa diubah, sisanya hanya baca.
  - Hasilnya di-cache per request dengan `cache()` dari React.
  - Ada juga `assertWorkspaceWritable`, yang melempar error "Workspace ini hanya baca karena melebihi kuota paket. Upgrade di Settings → Plan & billing."
  - Status ini dihitung saat diakses dan tidak disimpan, jadi langganan yang habis langsung berlaku tanpa perlu cron.

## Tempat batas ditegakkan

- **Seat gabungan.** Lock advisory `members:<workspaceId>` diganti `members:<accountId>`, dengan pembuatan lock dipusatkan di satu helper. Yang terdampak: `inviteToTeam` dan `acceptInvitation` (`lib/server/invitations.ts`), penghapusan anggota, dan `transferTeamTx` (`lib/server/team-transfer.ts`). Hitungan undangan terbuka juga digabung per akun, dengan email yang sudah jadi anggota di workspace mana pun dalam akun tidak dihitung.
- **Pembuatan workspace.** `createWorkspaceAction` (`actions/workspace-actions.ts`) memasukkan workspace baru ke akun milik user. Kalau kuota penuh, pembuatan ditolak dengan ajakan upgrade. Registrasi dan OAuth (`lib/server/registration.ts`, `oauth.ts`) yang memanggil `createStarterWorkspace` membuat akun baru kalau user belum punya.
- **Hanya baca.** Fungsi helper akses (`workspaceAccess`, `teamAccess`, `taskAccess` di `lib/server/tasks.ts`, serta `requireTeamAccess` dan `requireWorkspaceAdminForTeam` di `lib/server/planning-access.ts`) dipakai untuk baca dan tulis sekaligus. Karena itu:
  - Tambah parameter `mode: "read" | "write"`, dengan default `"write"` supaya aman. Pemanggil yang hanya membaca ditandai `"read"`.
  - Audit setiap server action di `apps/web/src/actions/*.ts` (17 file). Tidak ada API route yang menulis data selain notifikasi Midtrans.
  - Billing, ekspor, dan pengaturan akun tetap boleh di workspace hanya baca. Kalau tidak, pemilik tidak bisa memperbaikinya.
- **Pindah team** hanya ke workspace yang bisa diubah. Pindah team antar workspace dalam akun yang sama tidak mengubah seat.

## UI

- **Layout workspace:** banner "Hanya baca" berisi alasan dan tautan ke billing. Tombol utama untuk membuat dan mengubah dinonaktifkan lewat flag di store (`writable`). Server tetap jadi penjaga utama.
- **Settings → Plan & billing (`components/settings/workspace-billing.tsx`):**
  - Seat dipakai / batas (gabungan) dan workspace dipakai / kuota.
  - Daftar workspace dalam akun dengan status Aktif atau Hanya baca.
  - Kalau jumlah workspace melebihi kuota, pemilik bisa memilih workspace mana yang aktif. Pilihan ini disimpan di `billing_rank`.
- **/workspaces/new:** tampilkan sisa kuota. Kalau kuota penuh, ganti formulir dengan ajakan upgrade.
- **/harga, /pesan, ketentuan:** tambah baris "N workspace", dan "1 workspace" untuk Gratis. /pesan menampilkan workspace yang akan ikut ditanggung langganan. Bahasa tetap Indonesia sesuai positioning.

## Urutan pengerjaan

1. Migrasi, schema, dan backfill, termasuk query pengecekan data paid ganda.
2. Fungsi billing per akun dan `workspaceWritable`, beserta unit test.
3. Seat gabungan (undangan, penerimaan, pindah team) dan kuota saat membuat workspace.
4. Mode baca/tulis di helper akses dan audit semua server action.
5. UI (banner, billing, /workspaces/new) serta halaman marketing.

## Verifikasi

- **Unit test** di `lib/billing/*.test.ts`: kuota per paket, urutan aktif (`billing_rank`, lalu `created_at`), dan langganan habis yang membuat akun kembali ke 1 workspace.
- **Integration test** (pola `team-transfer.integration.test.ts`, butuh `*_TEST_DATABASE_URL`):
  - Backfill mengelompokkan workspace per pembuat.
  - Seat gabungan menghitung orang unik, dan undangan ditolak saat seat penuh.
  - Workspace kedua ditolak untuk akun gratis.
  - Membuat task di workspace hanya baca ditolak, tapi membacanya tetap bisa.
  - Setelah order upgrade dibayar, workspace kembali bisa diubah.
- **Uji manual:**
  - Akun gratis tidak bisa membuat workspace kedua.
  - Bayar Tim secara manual (tandai order paid), lalu buat workspace kedua dan undang orang yang sama ke kedua workspace. Seat harus tetap dihitung 1.
  - Majukan `paid_at` supaya langganan habis. Workspace kedua harus menampilkan banner dan tidak bisa diubah.
- `npx tsc --noEmit`, `eslint`, dan `vitest run`.
