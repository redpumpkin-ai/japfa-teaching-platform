// Course content. Each lesson is one TODO from the japfa-teaching repo, in TODO_SEQUENCE order.
// `files`   : files the participant edits (their starter lives in template/overrides).
// `check`   : 'test'   -> run the repo's workshop tests for this TODO (AutoTest panel)
//             'verify' -> observable result in the running app (Webview + checklist)
// The prototype ships Day 2 BE-01..03 and FE-00..02; the remaining TODOs are listed as upcoming.

export const lessons = [
  {
    id: 'TODO-D2-BE-01',
    day: 2,
    track: 'backend',
    concept: 'Express Router',
    title: 'Daftarkan route /api/items',
    files: ['backend/src/routes/items.routes.ts'],
    check: { type: 'test', workspace: 'backend', pattern: 'items-routes' },
    panel: 'tests',
    brief: `
StockFlow sudah punya Express app (\`app.ts\`) yang meneruskan semua request \`/api/items\` ke
\`itemsRouter\`. Saat ini router itu hanya berisi **placeholder** yang menjawab \`501\`.

Tugas Anda: daftarkan **lima route REST** untuk resource *items* dan arahkan masing-masing ke
controller yang sudah diekspor dari \`controllers/items.controller.ts\`.

| Method | Path | Controller |
| --- | --- | --- |
| GET | \`/\` | \`listItemsController\` |
| GET | \`/:id\` | \`getItemController\` |
| POST | \`/\` | \`createItemController\` |
| PATCH | \`/:id\` | \`updateItemController\` |
| DELETE | \`/:id\` | \`deleteItemController\` |
`,
    steps: [
      'Import kelima controller dari `../controllers/items.controller.js`.',
      'Daftarkan `GET /` dan `GET /:id`.',
      'Daftarkan `POST /`, `PATCH /:id`, dan `DELETE /:id`.',
      'Hapus baris placeholder `itemsRouter.use(... notImplemented ...)`.',
    ],
    verify: [
      'Klik **Run Tests**: kelima route lolos "reaches a controller".',
      'Di **API Tester**, kirim `GET /api/items`. Jawabannya masih `501`, tetapi pesannya sekarang dari **TODO-D2-BE-02**, artinya request sudah sampai ke controller.',
    ],
    hint: 'Gunakan `itemsRouter.get(path, handler)`, `.post`, `.patch`, `.delete`. Path relatif terhadap `/api/items`, jadi cukup `/` dan `/:id`.',
  },
  {
    id: 'TODO-D2-BE-02',
    day: 2,
    track: 'backend',
    concept: 'Controller',
    title: 'Controller: dari request ke response',
    files: ['backend/src/controllers/items.controller.ts'],
    check: { type: 'test', workspace: 'backend', pattern: 'items-controller' },
    panel: 'tests',
    brief: `
Controller adalah lapisan yang **membaca request** (\`req.query\`, \`req.params\`, \`req.body\`),
**memanggil service**, lalu **membentuk response** \`{ data, message }\` dengan status code yang tepat.

Kelima controller saat ini hanya meneruskan error \`notImplemented\`. Isi setiap controller sesuai
pseudocode di file. Service (\`items.service.ts\`) dikerjakan di TODO berikutnya, jadi tes di sini
memakai service tiruan (mock). Fokus Anda hanya pada alur controller.

| Controller | Sukses | Gagal |
| --- | --- | --- |
| list | \`200\` | \`next(error)\` |
| get | \`200\` | id bukan bilangan bulat positif → \`400\` |
| create | \`201\` | body tidak valid → \`400\` |
| update | \`200\` | id / body tidak valid → \`400\` |
| delete | \`204\` tanpa body | id tidak valid → \`400\` |
`,
    steps: [
      'Import fungsi service (`listItems`, `findItemById`, `createItem`, `updateItem`, `deactivateItem`) dan validator (`validateItemInput`, `validatePartialItemInput`).',
      'Bungkus isi setiap controller dengan `try { ... } catch (error) { next(error) }`.',
      'Untuk `:id`: ubah ke `Number`, lalu lempar `new HttpError(400, ...)` jika bukan bilangan bulat positif.',
      'Kembalikan `res.status(...).json({ data, message })`; untuk delete gunakan `res.status(204).send()`.',
    ],
    verify: [
      'Klik **Run Tests**: semua grup controller hijau.',
      'Di **API Tester**, `GET /api/items/abc` menjawab `400 INVALID_ID`.',
    ],
    hint: 'Ubah handler menjadi `async (req, res, next) => { ... }` agar bisa `await` service. Ganti nama parameter `_req`, `_res` menjadi `req`, `res` saat mulai dipakai.',
  },
  {
    id: 'TODO-D2-BE-03',
    day: 2,
    track: 'backend',
    concept: 'SQLite Service',
    title: 'Service: CRUD ke SQLite',
    files: ['backend/src/services/items.service.ts'],
    check: { type: 'test', workspace: 'backend', pattern: 'items-service' },
    panel: 'api',
    brief: `
Service berisi **aturan bisnis**. Query SQL sudah tersedia di \`queries/items.queries.ts\`;
tugas Anda memakainya, memetakan baris database menjadi \`InventoryItem\`, dan menerapkan aturan:

- **Status stok**: \`out\` jika stok ≤ 0, \`low\` jika stok ≤ minimum, selain itu \`healthy\`.
- **Not found** → \`HttpError 404 ITEM_NOT_FOUND\`.
- **SKU duplikat** → \`HttpError 409 SKU_CONFLICT\`.
- **Hapus**: item yang punya riwayat movement di-*soft delete* (nonaktif); yang belum punya dihapus permanen.

Setelah TODO ini selesai, **API items Anda utuh**: router → controller → service → SQLite.
Database SQLite ini milik Anda sendiri dan berjalan di browser Anda.
`,
    steps: [
      '`mapItemRow`: tentukan status, ubah `isActive` dari 0/1 menjadi boolean.',
      '`listItems` dan `findItemById`: ambil baris lewat query helper lalu map.',
      '`createItem` dan `updateItem`: tulis ke database, lalu kembalikan item terbaru; tangani 409.',
      '`deactivateItem`: hitung movement, lalu pilih soft delete atau hard delete.',
    ],
    verify: [
      'Klik **Run Tests**: semua grup service hijau.',
      'Di **API Tester**: `GET /api/items` mengembalikan 8 item seed, `POST /api/items` membuat item baru (201), lalu kirim POST yang sama lagi → `409 SKU_CONFLICT`.',
    ],
    hint: 'Pesan error SQLite untuk SKU duplikat mengandung teks `UNIQUE constraint failed: items.sku`.',
  },
  { id: 'TODO-D2-BE-04', day: 2, track: 'backend', concept: 'Request Validation', title: 'Validasi request', upcoming: true },
  { id: 'TODO-D2-BE-05', day: 2, track: 'backend', concept: 'Stock Movement Transaction', title: 'Transaksi stock movement', upcoming: true },
  { id: 'TODO-D2-BE-06', day: 2, track: 'backend', concept: 'Authentication Middleware', title: 'Middleware autentikasi', upcoming: true },
  {
    id: 'TODO-D2-FE-00',
    day: 2,
    track: 'frontend',
    concept: 'First API Call',
    title: 'Ambil data dari API Anda sendiri',
    files: ['frontend/src/views/InventoryView.vue'],
    check: { type: 'verify', path: '/inventory' },
    panel: 'preview',
    brief: `
Sekarang kita pindah ke **frontend Vue**. Halaman *Inventory* sudah punya state \`items\`
(provided), tetapi masih kosong karena belum ada yang memanggil API.

Fungsi \`getItems()\` sudah tersedia di \`services/items.api.ts\`: ia mengirim \`GET /api/items\` ke
**backend yang Anda bangun tadi**, lengkap dengan token login. Tugas Anda: panggil fungsi itu saat
halaman pertama kali tampil (\`onMounted\`), lalu simpan hasilnya ke \`items.value\`.
`,
    steps: [
      'Tambahkan `onMounted` ke import dari `vue`.',
      'Daftarkan `onMounted(async () => { ... })`.',
      'Di dalam `try`: `items.value = await getItems()`.',
      'Di dalam `catch`: `console.error(...)`.',
    ],
    verify: [
      'Login di Webview dengan `demo@stockflow.local` / `stockflow123`, lalu buka **Inventory**.',
      'Teks jumlah berubah menjadi **"Showing 8 of 8 items"**.',
      'Baris tabel belum muncul; itu tugas TODO berikutnya.',
    ],
    hint: 'Jika muncul error 501, cek kembali TODO backend: frontend ini memanggil API buatan Anda sendiri.',
  },
  {
    id: 'TODO-D2-FE-01',
    day: 2,
    track: 'frontend',
    concept: 'Template Rendering',
    title: 'Render tabel dengan v-if, v-for, dan binding',
    files: ['frontend/src/components/inventory/InventoryTable.vue'],
    check: { type: 'verify', path: '/inventory' },
    panel: 'preview',
    brief: `
\`InventoryTable.vue\` menerima prop \`items\`, tetapi template-nya masih menampilkan **satu baris
contoh statis** (*Packaging Bag 25 kg*) dan selalu menampilkan pesan kosong.

Ubah template agar memakai data asli: tampilkan tabel hanya jika ada item (\`v-if\` / \`v-else\`),
ulangi baris dengan \`v-for\`, ganti setiap teks statis dengan interpolasi \`{{ }}\`, dan pasang
binding atribut serta event klik. Markup dan class Tailwind sudah lengkap, jadi Anda hanya
menambahkan sintaks Vue.
`,
    steps: [
      '`.1` `v-if="items.length"` pada wrapper tabel, `.9` `v-else` pada empty state.',
      '`.2` `v-for="item in items"` + `:key="item.id"` pada `<tr>`.',
      '`.3`–`.5` dan `.7` interpolasi: name, sku, category, stok, unit, minimum, `formatDate(item.updatedAt)`.',
      '`.6` `:status="item.status"` pada `<StatusBadge>`.',
      '`.8` `:aria-label` dan `@click="$emit(\'select\', item)"` pada tombol ↗.',
    ],
    verify: [
      'Baris contoh *Packaging Bag 25 kg* hilang, diganti 5 baris dari API (paginasi 5 per halaman).',
      'Pesan "No inventory matches your filters." tidak lagi muncul bersamaan dengan tabel.',
      'Klik ↗ pada sebuah baris: drawer detail item terbuka (event `select` sampai ke induknya).',
    ],
    hint: 'Ikuti penanda bernomor `TODO-D2-FE-01.1` s/d `.9` di file, dari atas ke bawah.',
  },
  {
    id: 'TODO-D2-FE-02',
    day: 2,
    track: 'frontend',
    concept: 'Event Handling',
    title: 'Event input dan tombol clear',
    files: ['frontend/src/components/inventory/InventorySearch.vue'],
    check: { type: 'verify', path: '/inventory' },
    panel: 'preview',
    brief: `
Komponen pencarian sudah terpasang dengan \`@input="onInput"\` dan \`@click="clear"\`, tetapi kedua
fungsi itu masih kosong. Komponen ini memakai pola **\`v-model\` pada komponen**: induknya
mengirim \`modelValue\`, dan komponen ini mengabarkan perubahan lewat event \`update:modelValue\`.
`,
    steps: [
      '`.1` `onInput`: ambil `event.target` sebagai `HTMLInputElement`, baca `value`, lalu `emit(\'update:modelValue\', value)`.',
      '`.2` `clear`: `emit(\'update:modelValue\', \'\')`.',
    ],
    verify: [
      'Ketik sesuatu di kotak pencarian Inventory: tombol × muncul.',
      'Klik ×: kotak pencarian kosong kembali dan tombol × hilang.',
      'Ketik "pkg": tabel ikut tersaring (filter `computed` dari TODO-D2-FE-04 sudah terpasang di prototipe ini).',
    ],
    hint: 'Ganti nama parameter `_event` menjadi `event` saat mulai dipakai.',
  },
  { id: 'TODO-D2-FE-03', day: 2, track: 'frontend', concept: 'ref dan reactive', title: 'State reaktif', upcoming: true },
  { id: 'TODO-D2-FE-04', day: 2, track: 'frontend', concept: 'computed', title: 'Derived state', upcoming: true },
  { id: 'TODO-D2-FE-05', day: 2, track: 'frontend', concept: 'watch dan watchEffect', title: 'Watchers', upcoming: true },
  { id: 'TODO-D2-FE-06', day: 2, track: 'frontend', concept: 'Props dan Class Binding', title: 'StatusBadge', upcoming: true },
  { id: 'TODO-D3-FE-01', day: 3, track: 'frontend', concept: 'Lifecycle Hooks', title: 'Dashboard', upcoming: true },
  { id: 'TODO-D3-FE-02', day: 3, track: 'frontend', concept: 'Vue Router', title: 'Router', upcoming: true },
  { id: 'TODO-D3-FE-03', day: 3, track: 'frontend', concept: 'Route Params dan Query', title: 'Detail item', upcoming: true },
  { id: 'TODO-D3-FE-04', day: 3, track: 'frontend', concept: 'Pinia Store', title: 'Store inventory', upcoming: true },
  { id: 'TODO-D3-FE-05', day: 3, track: 'frontend', concept: 'Axios Item Service', title: 'Service layer', upcoming: true },
  { id: 'TODO-D3-FE-06', day: 3, track: 'frontend', concept: 'Stock Movement API', title: 'POST movement', upcoming: true },
  { id: 'TODO-D3-FE-07', day: 3, track: 'frontend', concept: 'Composable', title: 'useInventory', upcoming: true },
  { id: 'TODO-D3-FE-08', day: 3, track: 'frontend', concept: 'v-model dan Form Validation', title: 'Movement form', upcoming: true },
  { id: 'TODO-D3-FE-09', day: 3, track: 'frontend', concept: 'Full-stack Integration', title: 'Integrasi penuh', upcoming: true },
  { id: 'TODO-D3-FE-10', day: 3, track: 'frontend', concept: 'Fetch vs Axios', title: 'Fetch vs Axios', upcoming: true },
].map((l) => ({ files: [], ...l }))
