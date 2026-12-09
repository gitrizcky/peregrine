# Klip YouTube "PM Bikin Tool PM Sendiri"

Klip B-roll/overlay Remotion untuk video YouTube horizontal. Setiap klip adalah `<Composition>` terpisah berukuran 1920×1080, 30 fps, tanpa audio. Setiap klip punya jeda masuk 1 detik di awal dan 1 detik diam di akhir, supaya mudah dipotong di editor.

Folder ini adalah package npm terpisah: bukan bagian dari workspace `apps/*` dan `packages/*`, dan tidak mengubah kode aplikasi.

## Perintah

Jalankan dari `video/`:

```bash
npm install                 # sekali saja
npm run studio              # Remotion Studio: pratinjau dan edit props
npm run render:all          # render semua klip ke video/out/
npm run render:all -- 05 09 # hanya klip yang id-nya diawali 05 atau 09
npm run stills              # still frame tengah + akhir tiap klip ke video/stills/ (QA)
npm run stills -- 05 --frames=140,300
npm run typecheck
```

Dari root repo: `npm run video:render` (sama dengan `render:all`).

Hasil render:

- 01: ProRes 4444 dengan alpha (`.mov`, `yuva444p10le`)
- 02–11: H.264 MP4 (`yuv420p`)

`build/`, `out/`, dan `stills/` diabaikan oleh git.

## Satu video panjang

Komposisi `00-SemuaKlip` memutar klip-klip berurutan, tanpa transisi. Setiap klip tetap memakai timing-nya sendiri.

```bash
npm run render:gabungan      # → out/00-SemuaKlip.mp4 (H.264)
```

Dari root repo: `npm run video:render:gabungan`.

Urutan diatur lewat prop `urutan`, berupa daftar id klip. Secara default isinya 02–11, total 111 detik. 01-LowerThird tidak dimasukkan karena klip itu overlay untuk rekaman wajah. Kalau dimasukkan, klip 01 akan tampil di atas latar hijau gelap. Contoh:

```bash
npx remotion render 00-SemuaKlip out/rangkuman.mp4 --props='{"urutan":["02-HookBiaya","05-QualityGate","11-EndCard"]}'
```

Durasi tiap klip di video gabungan mengikuti nilai default-nya di file scene.

## Mengubah teks dan durasi

Semua teks dan durasi adalah props. Nilai default ada di bagian atas tiap file scene (`src/scenes/S01…S11`, objek `…Defaults`). Ada dua cara mengubahnya:

- Edit langsung di Remotion Studio (panel props).
- Kirim lewat `--props` saat render, misalnya:
  `npx remotion render build 10-Pelajaran out/10.mp4 --props='{"durationInSeconds":8}'`

`durationInSeconds` menentukan panjang klip. Animasi di dalam klip ikut meregang atau memadat, dengan jeda 1 detik di awal dan akhir tetap dipertahankan.

## Klip 05: komponen aplikasi asli

Klip 05 merender komponen asli dari `apps/web/src`, sehingga tampilannya sama dengan aplikasi:

| Bagian | Sumber |
| --- | --- |
| Papan, kolom, card | `components/board/kanban-board.tsx` (`KanbanBoard`) |
| Dialog gate | `components/workflow/gate-warning-dialog.tsx` (`GateWarningDialog`) |
| Daftar syarat yang kurang | `lib/workflow/gates.ts` (`evaluateEntryRequirements`, `describeRequirement`) |
| "Docs 0/1", bagian Deliverables | `components/workflow/issue-workflow.tsx` |
| Card yang diseret, blok Attachments | Salinan markup dari `kanban-board.tsx` / `issue-detail-panel.tsx` (tidak di-export di sana), memakai komponen `Button`, `Input`, `UserAvatar`, `WorkTypeBadge`, dan `PriorityIcon` asli |

Cara kerjanya diatur di `remotion.config.ts`:

- Alias `@/` diarahkan ke `apps/web/src`.
- `@/stores/workspace-store` diganti dengan `src/app-shim/workspace-store.ts`, yaitu store berisi data demo statis per frame. Akibatnya server action, database, dan API tidak ikut ter-bundle.
- `next/link` diganti dengan anchor biasa.
- Stylesheet aplikasi (`globals.css`, Tailwind v4) dimuat lewat `src/styles.css`. Animasi dan transisi CSS dimatikan.

Gate di aplikasi bersifat lunak: dialog menawarkan **Cancel** atau **Move anyway**, dan pilihan Move anyway tercatat. Klip ini menampilkan jalur Cancel, lalu dokumen dilengkapi, lalu card pindah.

Catatan untuk pratinjau: dialog Radix di-portal ke `<body>`. Karena itu di Remotion Studio posisinya mengikuti jendela browser, bukan kanvas. Di hasil render posisinya benar.

Jika aplikasi berubah (nama prop, struktur store), klip 05 bisa gagal bundle. Jalankan `npm run typecheck` dan `npm run stills -- 05` untuk mengecek.

## Data

Semua data di klip adalah data demo: ENG-42, nama fiktif, dan `contoh.sharepoint.com/…/UT-ENG-42.docx`. Tidak ada nama klien, link asli, atau logo pihak lain. "ClickUp Core" hanya ditulis sebagai teks.

## Struktur

```text
video/
  remotion.config.ts      alias ke kode aplikasi + Tailwind
  src/Root.tsx            daftar 11 komposisi
  src/lib/                token warna, helper animasi, font Geist lokal
  src/components/         Stage, DemoChip, Cursor, ikon, teks kinetik (dari promo vertikal)
  src/app-shim/           store demo + next/link pengganti
  src/scenes/             satu file per klip; gate/ berisi data demo dan bagian aplikasi klip 05
  scripts/                render-all.mjs, stills.mjs
  public/                 file font Geist
```
