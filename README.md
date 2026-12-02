# StockFlow Lab: JAPFA Developer Workshop

Platform latihan di browser untuk workshop StockFlow. Peserta membuka satu URL dan langsung
coding: Node.js, Express, Vite, dan SQLite berjalan di browser mereka sendiri (WebContainers).
Tidak ada install, tidak ada setup environment.

Materi latihan **mengikuti TODO di repo `japfa-teaching`** (urutan `docs/TODO_SEQUENCE.md`).
Teori disampaikan lewat PPT; platform ini khusus untuk praktik.

## Menjalankan

```bash
npm install
npm run dev          # http://localhost:5180
```

`npm run dev` lebih dulu menjalankan `npm run template`, yang membangun workspace peserta dari repo
`../JAPFA/japfa-teaching` (ubah lewat env `JAPFA_REPO`). Gunakan Chrome atau Edge versi terbaru.

Smoke test end-to-end (dev server harus jalan): `node scripts/e2e.mjs [folder-screenshot]`.

**Password solusi.** Tombol *Solusi* dikunci dengan password trainer dari `.env`
(`SOLUTION_PASSWORD`, lihat `.env.example`). Saat `npm run template` solusi dienkripsi (AES-GCM,
kunci PBKDF2 dari password), jadi bundle browser hanya berisi ciphertext; tanpa password, isinya
tidak bisa dibaca lewat DevTools. Browser yang sudah dibuka trainer tetap terbuka (ikon gembok di
modal untuk mengunci lagi). Ganti password → jalankan ulang `npm run template`.

## Cara kerja

| Bagian | Isi |
| --- | --- |
| `src/course/lessons.data.mjs` | Daftar lesson (1 lesson = 1 TODO): brief, langkah, verifikasi, hint, jenis cek |
| `template/overrides/` | Versi **starter** (belum dikerjakan) dari file-file lesson, plus adapter SQLite |
| `scripts/build-template.mjs` | Repo + patch platform + overrides → `src/generated/workspace.json`; versi working copy repo menjadi **solusi** |
| `src/runtime/container.ts` | Boot WebContainer, `npm install`, `db:setup`, API :3000, Vite :5173, AutoTest (Vitest JSON), API Tester, shell |
| `src/components/` | UI: lesson panel, file tree, Monaco editor, Webview, API Tester, AutoTest, Terminal, diff solusi |
| `src/search.ts` + `SearchPanel.vue` | Search & replace seluruh proyek (Ctrl+Shift+F / Ctrl+Shift+H): match case, whole word, regex (`$1`), include/exclude, replace per hasil / file / semua; bisa di-undo per file dengan Ctrl+Z |
| `src/changes.ts` + `ChangesPanel.vue` | View **Changes**: file yang berbeda dari starter (+/− baris), diff starter ↔ kode peserta di area editor, revert per file / semua. Semua tersimpan otomatis; Ctrl+S hanya menyimpan seketika (tanpa dialog browser) dan menampilkan toast |

Penyesuaian terhadap repo (semuanya file *provided*, bukan bagian TODO):

- `backend/src/config/database.ts`: `node:sqlite` belum berfungsi di WebContainer, jadi diganti
  adapter ber-API sama di atas **sql.js** (SQLite versi WebAssembly). Seluruh 74 workshop test repo
  lolos dengan adapter ini.
- `frontend/.env` + proxy Vite `/api` → `localhost:3000`, supaya preview dan API satu origin.
- `backend/.env`: `JWT_SECRET` tetap, agar token tidak hangus setiap API restart saat file disimpan.

Data peserta (kode, database SQLite, progres) disimpan anonim di IndexedDB browser masing-masing.

## Status prototipe

Lesson aktif: `TODO-D2-BE-01..03` (AutoTest) dan `TODO-D2-FE-00..02` (verifikasi di Webview).
TODO lain tampil sebagai "segera". Sementara ini file-file TODO lain memakai versi terselesaikan
dari working copy repo agar aplikasi berjalan penuh.
