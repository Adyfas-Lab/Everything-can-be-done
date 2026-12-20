# AGENT TOOL → UI CONTRACT — Athena (Multi-Frame, Manifest-Driven)

| Field | Isi |
|---|---|
| Status | **Target kontrak** (acuan implementer) |
| Menggantikan | `docs/AGENT-TOOL-UI-CONTRACT.md` lama (template/single canvas) |
| Dokumen terkait | `ARCHITECTURE.md`, `COMPONENT-CATALOG.md`, `DATA-MODEL.md`, `API-CONTRACT.md`, `SECURITY.md` |

Dokumen ini adalah kontrak inti antara **Agent (LLM + tool)**, **backend service**, **database**, dan **UI kanvas**. Implementer wajib mengikuti nama tool, bentuk argumen, guard, event SSE, dan bentuk snapshot di dokumen ini agar backend dan frontend tidak saling menebak.

---

## 1. Prinsip & Invarian

1. **AI tidak menulis UI dan tidak menulis angka bisnis.** AI hanya memanggil tool dengan argumen terstruktur. Renderer React hanya datang dari registry yang terdaftar di manifest.
2. **Manifest adalah sumber kebenaran.** `COMPONENT_CATALOG` (`main/lib/ai-ui/catalog.ts`) menentukan tipe komponen yang sah, deskripsi/kegunaan, bentuk data, sumber yang diterima, skema props, port, `requiresApproval`, ukuran/layout default, dan nama renderer. Menambah komponen berarti memperbarui manifest, skema, resolver, registry, renderer, test, dan dokumen.
3. **Tidak ada template di jalur aktif.** Kanvas dimulai kosong; AI membuat frame (`buat_kanvas`) dan komponen (`tambah_komponen`). Tidak ada `TEMPLATE_KEYS`, `apply_template`, tab template, atau template React yang dipanggil UI.
4. **Angka berasal dari data deterministik.** Sumber angka adalah dataset engine (`lib/analysis/engine.ts`, `decimal.js`) atau `input_value` yang diisi pengguna. Tidak ada angka yang diambil dari teks model.
5. **Satu workspace = satu container multi-frame.** Tabel `canvases` menyimpan banyak frame per workspace. `canvas_components` menyimpan komponen; `canvas_links` menyimpan koneksi nilai.
6. **Koneksi satu arah membentuk DAG.** Hanya port output → port input; tidak boleh siklus; maksimal satu link masuk per port target; shape harus cocok.
7. **Nilai input adalah milik pengguna.** `input_value` hanya diubah lewat `set_input_value` oleh pengguna; tool AI tidak menerima/menulis angka bisnis ke `input_value`. AI hanya membuat `input_field` kosong beserta konfigurasinya.
8. **HITL tidak bisa dilewati.** Perubahan data bisnis hanya lewat `usulkan_tindakan` → `terapkan_perubahan` (interrupt) atau keputusan `/api/workspace`. Tool kanvas tidak mengubah tarif/harga/komponen bisnis apa pun.
9. **Semua mutasi ter-scope workspace dan terautentikasi.** Guard memeriksa kepemilikan sebelum menyentuh data; RLS Supabase adalah lapisan tambahan.
10. **Semua output model divalidasi.** Skema Zod per tool + allowlist tool + guard semantik + validasi manifest/port/link + batas ukuran.
11. **Kontrak snapshot tunggal.** UI menerima `{ canvases, components, links }` baik dari `GET /api/workspace`, respons POST, maupun SSE `canvas_updated`.

---

## 2. Manifest & Registry

### 2.1 Manifest Komponen (target shape)

```ts
type ComponentManifest = {
  type: string; // salah satu dari 10 tipe
  label: string;
  description: string;
  expectedShape:
    | "scalar" | "array" | "series" | "pair"
    | "findings" | "narrative" | "pending_action"
    | "provenance" | "input";
  goodFor: string[];
  avoidWhen: string[];
  acceptedSources: string[]; // [] untuk input_field
  requiresApproval: boolean;
  priority: "P0" | "P1";
  defaultSize: "penuh" | "setengah" | "sepertiga";
  configProps: Record<string, PropSpec>; // props yang boleh dikirim AI (tipe/wajib/default/validasi Zod); lihat COMPONENT-CATALOG.md §1
  resolvedDataShape: string; // deskripsi props/data hasil resolver untuk renderer
  inputs: PortManifest[];
  outputs: PortManifest[];
  renderer: string; // mis. "components/ai/widgets/MetricCard.tsx"
};
```

- `COMPONENT_CATALOG: Record<WidgetComponentType, ComponentManifest>` harus memuat seluruh 10 tipe.
- `WIDGET_REGISTRY` (registry React) harus memetakan seluruh tipe ke renderer; tidak boleh ada key katalog tanpa renderer atau sebaliknya.
- Manifest sumber data (`SOURCE_CATALOG`) mendaftarkan `sourceKey`, dataset asal, bentuk data, dan komponen yang kompatibel (lihat `COMPONENT-CATALOG.md`).
- `input_field` adalah satu-satunya tipe P0 baru; 9 tipe widget lama dipertahankan.

### 2.2 Registry & Resolver Pipeline

```
DB snapshot (canvases, canvas_components, canvas_links, datasets, files, actions, selfCheck)
  → validasi manifest tiap komponen
  → resolve source_key → data mentah dataset/source (deterministik)
  → susun graf link (DAG), hitung urutan topologis
  → salin port_values dari sumber ke target (mirror / override)
  → hitung layout responsif dari urutan + ukuran
  → ResolvedCanvasComponent[] + CanvasFrame[] + CanvasLink[]
```

- Validasi manifest/port/link dilakukan juga saat mutasi (write path), bukan hanya saat render.
- Komponen dengan sumber tidak valid atau data belum tersedia harus berstatus `empty`/`error`, bukan menampilkan angka 0 karangan.

---

## 3. Katalog Tool Agent

### 3.1 Daftar Tool Final

| # | Nama tool | Kategori | Mengubah data? | HITL? |
|---|---|---|---|---|
| 1 | `perbarui_rencana` | Perencanaan | State rencana | Tidak |
| 2 | `tanya_pengguna` | Klarifikasi | `user_answers` setelah jawaban | `interrupt` question |
| 3 | `muat_data_demo` | Data/demo | Seed dataset demo bila workspace kosong | Tidak |
| 4 | `baca_file` | File | Tidak | Tidak |
| 5 | `petakan_kolom` | File | Mapping + normalisasi baris | Tidak (kecuali konfirmasi) |
| 6 | `simpan_hpp` | Data | HPP produk | Tidak |
| 7 | `hitung_estimasi_laba` | Analisis | Dataset estimasi | Tidak |
| 8 | `cocokkan_income` | Analisis | Dataset rekonsiliasi | Tidak |
| 9 | `jalankan_analisis` | Analisis | Dataset sesuai jenis | Tidak |
| 10 | `verifikasi_hasil` | Analisis | Tidak | Tidak |
| 11 | `usulkan_tindakan` | Bisnis | `pending_actions` (status diusulkan) | Tidak (belum diterapkan) |
| 12 | `terapkan_perubahan` | Bisnis | Data bisnis setelah keputusan | **Ya — `interrupt` approval** |
| 13 | `daftar_komponen` | Kanvas | Tidak | Tidak |
| 14 | `buat_kanvas` | Kanvas | Frame baru | Tidak |
| 15 | `daftar_kanvas` | Kanvas | Tidak | Tidak |
| 16 | `tambah_komponen` | Kanvas | Komponen baru | Tidak |
| 17 | `ubah_komponen` | Kanvas | Ubah metadata/props komponen | Tidak |
| 18 | `hapus_komponen` | Kanvas | Hapus komponen + link | Tidak |
| 19 | `pindah_komponen` | Kanvas | Ubah urutan komponen | Tidak |
| 20 | `hubungkan_kanvas` | Kanvas | Link nilai antar-komponen | Tidak |
| 21 | `putus_hubungan` | Kanvas | Hapus link | Tidak |

**Dihapus / diganti dari kontrak lama:**

| Lama | Perubahan |
|---|---|
| `buat_kanvas({template_id})` | `template_id` dihapus; `buat_kanvas` sekarang membuat **satu frame** bernama |
| `ubah_widget` | Diganti `ubah_komponen` (dan `hapus_komponen`, `pindah_komponen`) |
| `analisis_bisnis` | Diganti `jalankan_analisis`; **tidak** menerapkan template/kanvas |
| `apply_template` di `/api/workspace` | Dihapus dari daftar aksi |

### 3.2 Tool Lama yang Dipertahankan

#### `perbarui_rencana`
```json
{ "tugas": [{ "id": "t1", "judul": "Baca file", "status": "in_progress" }] }
```
Status: `pending | in_progress | done | blocked`. Mengembalikan `{ ok: true, tugas }`; node tools memancarkan `plan_updated`.

#### `tanya_pengguna`
```json
{
  "question_id": "q_hpp_topi",
  "pertanyaan": "Berapa HPP per unit Topi Polos?",
  "pilihan": ["45000", "50000"],
  "field": "hpp_topi",
  "alasan": "HPP belum tersedia"
}
```
Memanggil `interrupt({ type: "question", ... })`. Saat resume, `saveAnswerOnce` menyimpan jawaban idempoten per `(threadId, question_id)` di `user_answers`. Guard: jawaban hanya diproses bila ada interrupt question yang cocok.

#### `muat_data_demo`
Argumen `{}`. Menyeed dataset demo hanya jika workspace kosong; jika sudah berisi data → `{ ok: false, error }` (`WORKSPACE_NOT_EMPTY`). Tidak membuat komponen/template.

#### `baca_file`
```json
{ "file_id": "uuid" }
```
Mengembalikan profil kolom, tipe, sampel tersamar, kolom ambigu. Guard: `file_id` harus milik workspace.

#### `petakan_kolom`
```json
{
  "file_id": "uuid",
  "order_id": "Order ID",
  "produk": "Nama Produk",
  "qty": "Qty",
  "harga_satuan": "Harga",
  "tanggal": "Tanggal",
  "status": "Status",
  "jumlah_bersih": "Jumlah Bersih",
  "potongan_total": "Total Potongan",
  "tanggal_cair": "Tanggal Cair",
  "konfirmasi_pengguna": true
}
```
Field mapping wajib mengikuti jenis file (`penjualan`/`income`). Jika ada kolom ambigu, AI wajib bertanya via `tanya_pengguna` sebelum `konfirmasi_pengguna: true`. Normalisasi angka Indonesia, hapus duplikat identik, catat konflik.

#### `simpan_hpp`
```json
{ "items": [{ "produk": "Topi Polos", "hpp": 45000 }] }
```
`hpp >= 0`; menyimpan ke `products`. Produk bisa berasal dari data penjualan; produk baru bisa ditambahkan sesuai service yang ada.

#### `hitung_estimasi_laba`
Argumen `{}`. Guard: semua produk pada baris penjualan aktif harus memiliki HPP; jika `hppKosong` tidak kosong → tolak. Membuat versi dataset `estimasi` baru dan mengaktifkannya.

#### `cocokkan_income`
Argumen `{}`. Guard: harus sudah ada dataset `estimasi`. Membuat dataset `rekonsiliasi` baru.

#### `jalankan_analisis`
```json
{
  "jenis": "estimasi_laba | rekonsiliasi_income | strategi_harga | ringkasan_eksekutif",
  "target_margin_persen": 15
}
```
- `target_margin_persen`: angka 1–70, default 15, hanya dipakai untuk `strategi_harga`/`ringkasan_eksekutif`.
- Menghitung/menyimpan dataset sesuai jenis dan mengembalikan ringkasan deterministik.
- **Tidak** membuat/mengubah frame atau komponen; tidak memanggil template.
- Guard: `rekonsiliasi_income` membutuhkan dataset estimasi; `strategi_harga` membutuhkan produk/HPP yang relevan.

#### `verifikasi_hasil`
```json
{ "jenis": "estimasi | rekonsiliasi" }
```
Menjalankan self-check invarian; hasil `{ jenis, lulus, pemeriksaan[] }`.

#### `usulkan_tindakan`
```json
{
  "jenis": "perbarui_tarif_potongan | usulkan_harga_baru | buat_draf_komplain",
  "target": "Topi Polos",
  "alasan": "Margin negatif setelah potongan",
  "persen_potongan": 10,
  "harga_baru": 89000,
  "ringkasan": "Naikkan harga bertahap",
  "order_id": "INV-2026-014",
  "nominal_bukti_rp": 240000,
  "catatan_bukti": "Potongan aktual lebih besar"
}
```
Membuat `pending_actions` status `diusulkan`. Usulan terbuka yang sama pada `(workspaceId, kind, target)` tidak diduplikasi. **Belum mengubah data bisnis.**

#### `terapkan_perubahan`
```json
{ "action_id": "uuid" }
```
Guard: action harus milik workspace dan masih `diusulkan`. Memanggil `interrupt({ type: "approval", ... })`. Resume berisi `decision: setuju | ubah | tolak`, `parameter_final?`, `catatan?`. Eksekusi diterapkan ke `fee_rules`/`products`/`drafts` + menulis `approval_decisions` dan `audit_logs`. Jika sudah diputuskan, tolak/idempoten sesuai service.

### 3.3 Tool Baru — Kanvas & Komponen

#### `daftar_komponen`
```json
{ "tipe": "metric_card" }
```
`tipe` opsional; jika kosong kembalikan semua 10 tipe. Mengembalikan manifest ringkas untuk agent: `type`, `label`, `description`, `expectedShape`, `goodFor`, `avoidWhen`, `acceptedSources`, `props` (nama, tipe, wajib/opsional), `inputs`, `outputs`, `defaultSize`, `requiresApproval`. Tidak menyentuh data bisnis. AI wajib memanggil ini sebelum menambah komponen jika belum yakin tipe/sumber yang cocok.

#### `buat_kanvas`
```json
{ "nama": "Simulasi Harga", "deskripsi": "Input target margin dan hasil" }
```
Membuat frame baru di workspace (urutan terakhir) tanpa komponen. Mengembalikan `{ ok: true, kanvas: { id, nama, deskripsi, urutan } }`. Nama wajib 1–80 karakter setelah trim. Batas wajar jumlah frame (mis. 12 per workspace) divalidasi service.

#### `daftar_kanvas`
Argumen `{}`. Mengembalikan daftar frame + komponen + link (metadata, bukan teks angka):
```json
{
  "ok": true,
  "kanvas": [
    {
      "id": "uuid",
      "nama": "Simulasi Harga",
      "deskripsi": null,
      "urutan": 0,
      "komponen": [
        {
          "id": "uuid",
          "tipe": "input_field",
          "judul": "Target Margin",
          "sumber": null,
          "props": { "input_type": "number", "unit": "persen" },
          "input_value": null,
          "ukuran": "sepertiga",
          "urutan": 0
        }
      ],
      "link": [
        {
          "id": "uuid",
          "sumber_komponen_id": "uuid",
          "sumber_port": "value",
          "target_komponen_id": "uuid",
          "target_port": "value"
        }
      ]
    }
  ]
}
```

#### `tambah_komponen`
```json
{
  "canvas_id": "uuid",
  "tipe": "metric_card",
  "judul": "Estimasi Laba",
  "sumber": "estimasi.total",
  "props": { "unit": "rupiah" },
  "ukuran": "setengah",
  "setelah_id": null
}
```
Aturan:
- `canvas_id` harus frame milik workspace.
- `tipe` wajib ada di `COMPONENT_CATALOG`.
- `sumber` wajib untuk komponen yang tidak bisa hanya menerima link; harus termasuk `acceptedSources` komponen tersebut dan `SUMBER_VALID`. Untuk `input_field`, `sumber` harus tidak ada/`null`.
- `props` divalidasi terhadap `configProps` manifest. **Props bukan tempat angka bisnis**; hanya konfigurasi tampilan/input (mis. `input_type`, `options`, `placeholder`, `unit`). Angka data bisnis tidak diterima.
- `ukuran` ∈ `penuh | setengah | sepertiga`; default `manifest.defaultSize`.
- `setelah_id`: `null`/tidak ada = urutan terakhir; string = sisipkan setelah komponen tersebut **di frame yang sama**; jika id tidak ada/di frame lain → tolak.
- Tidak ada argumen `input_value`. `input_field` selalu dibuat dengan `input_value = null`.
- Mengembalikan `{ ok: true, komponen: { id, canvas_id, tipe, judul, sumber, props, input_value: null, ukuran, urutan } }`.

Aturan kompatibilitas sumber minimal:
- `metric_card`: sumber opsional jika akan mendapat link ke port `value`; tanpa sumber dan tanpa link → state `empty`.
- `comparison`: sumber `rekonsiliasi.perbandingan` atau kedua port terisi; sumber opsional jika kedua port `left_value` dan `right_value` akan dihubungkan.
- komponen lain: sumber wajib sesuai manifest.

#### `ubah_komponen`
```json
{
  "komponen_id": "uuid",
  "judul": "Target Margin Baru",
  "sumber": "estimasi.total",
  "props": { "unit": "rupiah" },
  "ukuran": "penuh",
  "tipe": "metric_card"
}
```
Semua field patch opsional selain `komponen_id`. Aturan:
- Hanya field yang dikirim yang diubah; `props` mengganti props secara tervalidasi (bukan merge bebas tanpa validasi).
- `tipe` boleh diubah hanya jika semua link yang ada tetap kompatibel; jika tidak → tolak `COMPONENT_INCOMPATIBLE` dan sarankan hapus link dulu.
- Mengubah `sumber` harus tetap diterima tipe komponen (atau `null` untuk `input_field`).
- `input_field`: mengubah `input_type` ditolak bila ada link masuk/keluar atau `input_value` tidak kompatibel; AI tidak boleh mengubah `input_value`.
- `input_value` tidak ada dalam skema argumen tool.

#### `hapus_komponen`
```json
{ "komponen_id": "uuid" }
```
Menghapus komponen dan seluruh link yang menyentuhnya (cascade). Mengembalikan `{ ok: true, deleted_id, removed_link_ids: [] }`. Tidak memerlukan approval bisnis; tidak mengubah data bisnis.

#### `pindah_komponen`
```json
{ "komponen_id": "uuid", "setelah_id": "uuid" }
```
atau
```json
{ "komponen_id": "uuid", "ke_urutan": 0 }
```
- `ke_urutan` 0-based dan harus berada dalam rentang `0..(jumlah_komponen-1)`.
- `setelah_id: null` berarti pindah ke urutan pertama; `setelah_id: "<id>"` berarti tepat setelah komponen tersebut (harus satu frame).
- Hanya satu dari `setelah_id` atau `ke_urutan` yang boleh dikirim.
- Service menormalkan ulang `urutan` seluruh komponen dalam frame (0..n-1) dalam satu transaksi.
- AI hanya mengubah urutan; koordinat piksel tetap dihitung layout engine.

#### `hubungkan_kanvas`
```json
{
  "sumber_komponen_id": "uuid",
  "sumber_port": "value",
  "target_komponen_id": "uuid",
  "target_port": "value"
}
```
Aturan validasi (semua wajib):
1. Sumber dan target ada di workspace yang sama; boleh beda frame atau satu frame.
2. `sumber_komponen_id !== target_komponen_id`.
3. Port sumber terdaftar di manifest komponen sumber; port target terdaftar di manifest komponen target.
4. Shape port sumber cocok dengan shape port target (`number` vs `number`, `text` vs `text`; `input_field.input_type === "number"` menghasilkan shape `number`, `text`/`select` menghasilkan `text`).
5. Port target belum memiliki link masuk (maksimal satu incoming per `(target_component_id, target_port)`); jika sudah → `VALIDATION_ERROR`/`LINK_TARGET_OCCUPIED` (pilih kode di `API-CONTRACT.md`, konsisten).
6. Link baru tidak membentuk siklus: jika ada path dari target ke sumber di graf saat ini, tolak `LINK_CYCLE`.
7. Duplikat link identik ditolak (unique constraint).
8. V1 hanya mengizinkan sumber dari port output `input_field.value`. Port output komponen lain belum ada; upaya menghubungkan dari komponen tanpa port output ditolak `INVALID_PORT`.

Mengembalikan `{ ok: true, link: { id, sumber_komponen_id, sumber_port, target_komponen_id, target_port } }`.

#### `putus_hubungan`
```json
{ "link_id": "uuid" }
```
Menghapus link milik workspace. Mengembalikan `{ ok: true, deleted_link_id }`. Input sumber tetap menyimpan nilainya; target kembali ke sumber data sendiri atau state empty.

### 3.4 Port v1 (Ringkas)

| Komponen | Port input | Port output | Perilaku bila menerima link |
|---|---|---|---|
| `input_field` | `value` (shape sesuai `input_type`) | `value` | Menjadi **read-only mirror**; nilai diambil dari sumber; `input_value` asli diabaikan selama link ada |
| `metric_card` | `value` (`number`) | — | Nilai utama (`data.value`) di-override deterministik dari sumber; submetrik tetap dari `source_key` bila ada |
| `comparison` | `left_value` (`number`), `right_value` (`number`) | — | Sisi kiri/kanan di-override; jika sumber data ada, label/unit tetap dari sumber |
| Komponen lain | — | — | Tidak menerima/mengeluarkan link pada v1 |

Di luar v1: link ke parameter engine (mis. target margin → hitung ulang harga) belum diizinkan. Implementer tidak boleh menambah perilaku ini tanpa memperbarui kontrak, manifest, dan test.

---

## 4. Guard & Validasi

Setiap pemanggilan tool melewati lapisan berikut (urutan):

1. **Allowlist registry** — tool harus ada di `TOOLS_BY_NAME`/`TOOL_ALLOWLIST`; tool tak dikenal ditolak.
2. **Skema argumen Zod** — tipe, format, enum, batas panjang/angka. Validasi ini juga menjadi schema yang di-bind ke model.
3. **Guard semantik `periksaTool`** — minimal:
   - `baca_file`/`petakan_kolom`: `file_id` milik workspace.
   - `hitung_estimasi_laba`: tidak ada `hppKosong`.
   - `cocokkan_income`: `adaEstimasi`.
   - `terapkan_perubahan`: action ada dan status masih `diusulkan`; ada interrupt tertunda.
   - Tool kanvas: `canvas_id`/`komponen_id`/`link_id` ada di workspace; validasi manifest/sumber/props/ukuran/port/shape/DAG (boleh di service, tetapi guard harus menolak sebelum efek samping).
4. **Service domain** — transaksi DB, cek kepemilikan ulang, unique constraint, lock, cascade.
5. **Tombol HITL** — hanya `terapkan_perubahan` (dan `tanya_pengguna`) yang boleh `interrupt`; perubahan bisnis tidak boleh terjadi di luar alur approval.

Aturan khusus:
- **Tidak ada angka bisnis di `props`.** Skema props per komponen hanya memuat field konfigurasi yang diizinkan. Field yang dapat memengaruhi nilai bisnis hanya `source_key` (ke dataset) dan `input_value` (user).
- **Tool call maksimum / looping**: graph harus dibatasi (recursion limit/default LangGraph) dan service memvalidasi ukuran daftar (mis. maksimum frame/komponen/link per workspace) untuk mencegah penyalahgunaan.
- **Tool result gagal** harus dikembalikan sebagai `{ ok: false, error: "<pesan>" }`; node tools mencatat status `error`/`rejected` pada trace, tidak melanjutkan efek samping.

---

## 5. HITL (Human-in-the-Loop)

### 5.1 Pertanyaan (Question)
1. AI memanggil `tanya_pengguna(args)` → `interrupt({ type: "question", question_id, pertanyaan, pilihan?, field, alasan })`.
2. Stream mengirim `input_required` dengan payload interrupt; graph berhenti (`run_completed.status = "interrupted"`).
3. Pengguna mengirim jawaban lewat `POST /api/agent/stream` (atau `/api/agent`) dengan:
```json
{
  "threadId": "uuid",
  "workspaceId": "uuid",
  "resume": { "kind": "question", "question_id": "q_id", "answer": "..." }
}
```
4. `normalizeResumePayload` mencocokkan `question_id` dengan interrupt tertunda; jika tidak ada → `THREAD_NOT_INTERRUPTED` / `VALIDATION_ERROR`.
5. Tool melanjutkan dan menyimpan jawaban idempoten di `user_answers`.

### 5.2 Approval Perubahan Bisnis
1. AI memanggil `usulkan_tindakan` → membuat `pending_actions` status `diusulkan` + preview.
2. AI memanggil `terapkan_perubahan({ action_id })` → `interrupt({ type: "approval", action_id, jenis, target, preview, parameter, alasan })`.
3. UI menampilkan `approval_required`; pengguna memilih `setuju`, `ubah` (dengan `parameter_final`), atau `tolak`.
4. Dua jalur yang sah:
   - **Resume agen**: `POST /api/agent/stream` dengan `resume: { kind: "approval", action_id, decision, parameter_final?, catatan? }`.
   - **HTTP langsung**: `POST /api/workspace` `{ action: "decide_action", actionId, decision, parameterFinal?, catatan? }` (`mode: "http"`).
5. Service approval menyimpan `approval_decisions`, menerapkan perubahan bila `setuju`/`ubah`, menulis `audit_logs` (`undoSnapshot` untuk perubahan yang dapat di-undo), dan memperbarui status `pending_actions`.
6. `undo_audit` di `/api/workspace` dapat membatalkan audit yang `undoSnapshot`-nya tersedia; tidak boleh membatalkan dua kali (`AUDIT_ALREADY_UNDONE`).

Tidak boleh ada jalur lain yang mengubah `fee_rules`, `products.salePrice`, atau `drafts` atas nama AI.

---

## 6. Model Domain Kanvas & State Machine

### 6.1 Entitas
- **Frame (`canvases`)**: `id`, `workspace_id`, `nama`, `deskripsi`, `urutan`, `created_at`, `updated_at`.
- **Komponen (`canvas_components`)**: `id`, `canvas_id`, `workspace_id`, `component_type`, `title`, `source_key`, `props`, `input_value`, `urutan`, `ukuran`, `created_at`, `updated_at`.
- **Link (`canvas_links`)**: `id`, `workspace_id`, `source_component_id`, `source_port`, `target_component_id`, `target_port`, `created_at`.

### 6.2 Aturan State
- Frame baru kosong (`0` komponen).
- Komponen baru selalu ditempatkan di akhir atau setelah `setelah_id`; `urutan` dinormalisasi 0..n-1 per frame.
- Hapus komponen → semua link yang menyentuh komponen ikut terhapus; port target yang dibebaskan dapat dihubungkan lagi.
- Ubah komponen:
  - perubahan `props`/`judul`/`ukuran` tidak mengubah urutan;
  - perubahan `source_key` harus kompatibel dengan tipe;
  - perubahan `tipe` hanya jika seluruh link tetap valid; jika tidak, tolak dan minta hapus link dulu.
- Link:
  - satu output boleh bercabang ke banyak target (fan-out);
  - satu port target hanya boleh punya satu link masuk (fan-in = 1);
  - tidak boleh siklus (DAG); validasi dengan DFS dari target mencari sumber atau Kahn topological sort;
  - menghapus link tidak menghapus nilai `input_value` sumber.
- Mirror `input_field`:
  - bila memiliki link masuk ke port `value`, `read_only = true`; `set_input_value` ditolak `COMPONENT_READONLY`;
  - nilai mirror mengikuti sumber secara transitif (jika sumber adalah input_field mirror lain) sampai root input_field;
  - bila root `input_value = null`, mirror juga `null` dan UI menampilkan state kosong.

### 6.3 Urutan & Layout
- `ukuran`: `penuh` = desktop 12/tablet 8/mobile 1; `setengah` = desktop 6/tablet 4/mobile 1; `sepertiga` = desktop 4/tablet 4/mobile 1 (rowSpan 1).
- Layout dihitung deterministik dari urutan komponen per frame (kiri→kanan, baris baru bila kolom penuh).
- AI hanya boleh mengirim `ukuran` dan `setelah_id`/`ke_urutan`; tidak ada koordinat piksel bebas.
- Pengguna dapat mengubah urutan lewat UI (`save_layout`) atau tombol naik/turun. Undo/redo dilakukan di klien; stack direset ketika `canvas_updated`/snapshot baru dari agen datang.

---

## 7. SSE Events

Event dikirim sebagai frame SSE `event: <nama>\ndata: <json>\n\n`. Semua event lama dipertahankan kecuali perubahan `canvas_updated` dan `run_completed`.

| Event | Data | Kapan |
|---|---|---|
| `run_started` | `{ run_id, thread_id, mode: "llm"\|"mock", model? }` | Awal run |
| `plan_updated` | `{ steps: PlanTask[] }` | Setelah `perbarui_rencana` |
| `tool_started` | `{ trace_id, tool, args_ringkas, started_at }` | Sebelum tool dijalankan |
| `tool_finished` | `{ trace_id, tool, status: "ok"\|"rejected"\|"error", durasi_ms, ringkasan }` | Setelah tool selesai/ditolak |
| `canvas_updated` | `{ canvases: CanvasFrame[], components: ResolvedCanvasComponent[], links: CanvasLink[] }` | Setelah tool pengubah kanvas sukses (atau perubahan kanvas lain yang disetujui) |
| `usage_updated` | `{ run_id, call: UsageTokens, run_total: UsageTokens, quota: QuotaSnapshot\|null }` | Setelah pemakaian token berubah |
| `message_delta` | `{ teks: string }` | Saat jawaban agen dikirim (boleh bertahap; akumulasi teks) |
| `input_required` | payload interrupt question `{ type:"question", question_id, pertanyaan, pilihan?, field, alasan }` | Run berhenti menunggu jawaban |
| `approval_required` | payload interrupt approval `{ type:"approval", action_id, jenis, target, preview, parameter, alasan }` | Run berhenti menunggu persetujuan |
| `run_completed` | `{ run_id, status: "completed"\|"interrupted"\|"failed", mode, thread_id, traces: ToolTraceEntry[], usage: UsageTokens, error_code? }` | Akhir stream (target: tanpa `active_template_id`) |
| `error` | `{ kode, pesan }` | Error tak terduga di stream |

Catatan:
- `canvas_updated.data` adalah **snapshot kanvas ter-resolve** (`components[].data`, `layout`, `port_values`, `read_only`, dll.).
- Stream juga bisa gagal sebelum dimulai; respons HTTP error memakai envelope `{ error, code, details? }` (lihat `API-CONTRACT.md`).
- Klien harus mengabaikan event yang belum dikenal tanpa crash.

---

## 8. Snapshot Contract

### 8.1 `GET /api/workspace` (target)

```json
{
  "workspaceId": "uuid",
  "canvases": [
    {
      "id": "uuid",
      "nama": "Simulasi Harga",
      "deskripsi": "Input dan hasil",
      "urutan": 0,
      "created_at": "iso",
      "updated_at": "iso"
    }
  ],
  "components": [
    {
      "id": "uuid",
      "canvas_id": "uuid",
      "workspace_id": "uuid",
      "component_type": "metric_card",
      "title": "Estimasi Laba",
      "source_key": "estimasi.total",
      "props": { "unit": "rupiah" },
      "input_value": null,
      "urutan": 0,
      "ukuran": "setengah",
      "layout": {
        "desktop": { "columnSpan": 6, "rowSpan": 1 },
        "tablet": { "columnSpan": 4, "rowSpan": 1 },
        "mobile": { "columnSpan": 1, "rowSpan": 1 }
      },
      "data": { "nilai": 123, "label": "Estimasi Laba Bersih", "satuan": "rupiah" },
      "port_values": {},
      "read_only": false,
      "linked_from": null,
      "status": "ready",
      "error": null,
      "created_at": "iso",
      "updated_at": "iso"
    }
  ],
  "links": [
    {
      "id": "uuid",
      "source_component_id": "uuid",
      "source_port": "value",
      "target_component_id": "uuid",
      "target_port": "value",
      "source_canvas_id": "uuid",
      "target_canvas_id": "uuid",
      "created_at": "iso"
    }
  ],
  "feeRule": { "kanal": "...", "persenPotongan": 8, "biayaTetap": 0, "updatedAt": "iso" },
  "files": [],
  "pendingActions": [],
  "auditLogs": [],
  "selfCheck": null
}
```

Field yang dihapus dari snapshot lama: `activeTemplateId`, `templates`, `canvas` (single array). Field baru: `canvases`, `components`, `links`. `feeRule`, `files`, `pendingActions`, `auditLogs`, `selfCheck` dipertahankan.

### 8.2 ResolvedCanvasComponent

- `props`: konfigurasi komponen (bukan angka bisnis).
- `data`: hasil resolver sesuai `component_type` (lihat `COMPONENT-CATALOG.md`).
- `port_values`: nilai port output/input yang relevan; untuk `input_field` berisi `{ "value": number|string|null }`.
- `read_only`: `true` untuk `input_field` yang menerima link masuk.
- `linked_from`: `{ link_id, component_id, port } | null`.
- `status`: `"ready" | "empty" | "error"`; `error` berisi pesan bila resolusi gagal.
- `layout`: spans responsif hasil layout engine; `urutan`: indeks 0-based dalam frame.

### 8.3 Aturan Resolver Link

1. Validasi graf link: setiap link harus menunjuk komponen yang ada dan port yang sah; jika tidak, link diabaikan dan dicatat pada status error komponen target (jangan crash seluruh snapshot).
2. Hitung urutan topologis (sumber sebelum target). Jika terdeteksi siklus (seharusnya dicegah saat write), komponen yang terlibat berstatus `error` `"Siklus koneksi terdeteksi"`.
3. Resolve data dasar setiap komponen dari `source_key` (atau `input_value` untuk input_field).
4. Untuk setiap target link:
   - **`input_field.value`**: `read_only=true`, `port_values.value = sourcePortValue`, `data = { input_type, value: sourcePortValue, read_only: true, linked_from }`; jika `sourcePortValue == null` → `status="empty"`, nilai tetap `null` (bukan `0`).
   - **`metric_card.value`**: `data.nilai = sourcePortValue` (number), tambahkan penanda sumber link (`data.nilaiDariLink = true`); bila `sourcePortValue == null` → `status="empty"`, nilai tidak dikarang; submetrik/label tetap dari sumber dasar.
   - **`comparison.left_value` / `comparison.right_value`**: override `data.leftValue`/`data.rightValue` (number); `difference`/status dihitung ulang deterministik dari selisih bila kedua sisi tersedia; bila null → `status="empty"` untuk sisi tersebut.
5. Nilai teks/select tidak boleh masuk ke port `number` (ditolak saat write; jika data lama tidak konsisten, target berstatus error).
6. `input_value` sumber tetap disimpan meskipun link aktif; menghapus link mengembalikan input ke nilai semula (atau `null`).
7. Link tidak mengubah dataset, tidak memicu engine ulang, dan tidak menulis ke `datasets`.

---

## 9. Perubahan Tool & Prompt yang Wajib

- Update `AGENT_TOOLS` dan `TOOLS_BY_NAME` dengan seluruh tool di bagian 3.1; hapus `ubah_widget`; ganti `analisis_bisnis` dengan `jalankan_analisis`; definisikan ulang `buat_kanvas`.
- Update `TOOL_ALLOWLIST`/`periksaTool` dengan guard baru.
- Update `SYSTEM_PROMPT`:
  - Hapus instruksi template/`analisis_bisnis`;
  - Tambahkan alur: panggil `daftar_komponen` bila perlu → `buat_kanvas` → `tambah_komponen` → atur urutan/ukuran → `hubungkan_kanvas` bila perlu;
  - Tegaskan AI tidak boleh mengisi `input_value`, tidak boleh mengarang angka, tidak boleh menulis props data bisnis;
  - Tegaskan HITL tetap wajib untuk `terapkan_perubahan`.
- Update `CANVAS_MUTATING_TOOLS` di `graph.ts` agar mencakup tool kanvas baru (dan `jalankan_analisis` tidak memicu `canvas_updated` karena tidak mengubah kanvas).
- Update `AgentSseEvent` di `lib/agent/trace.ts` dan parser `lib/sse.ts`.
- Update `main/lib/ai-ui/registry.ts` agar memuat `input_field` dan tidak lagi mengekspor template lama sebagai jalur aktif.

---

## 10. Contoh Alur Tool (Multi-Frame)

```
User: "Buat dua frame: Simulasi Margin dan Hasil. Di Simulasi ada input target margin,
       hasilnya tampil di kartu metrik di frame Hasil."

Agent:
1. daftar_komponen({ tipe: "input_field" })
2. buat_kanvas({ nama: "Simulasi Margin" })
3. buat_kanvas({ nama: "Hasil" })
4. tambah_komponen({
     canvas_id: frameSimulasi.id,
     tipe: "input_field",
     judul: "Target Margin",
     props: { input_type: "number", unit: "persen", min: 0, max: 100 }
   })
5. tambah_komponen({
     canvas_id: frameHasil.id,
     tipe: "metric_card",
     judul: "Target Margin Terpilih",
     props: { unit: "persen" }
   })
6. hubungkan_kanvas({
     sumber_komponen_id: input.id,
     sumber_port: "value",
     target_komponen_id: kartu.id,
     target_port: "value"
   })
→ graph mengirim canvas_updated (2 frame, 2 komponen, 1 link)
User mengisi input 25 → POST /api/workspace set_input_value → snapshot baru
→ kartu di frame Hasil menampilkan 25% dengan penanda dari input.
```

Jika pengguna meminta angka bisnis (mis. "hitung laba dari target margin 25%"), v1 **tidak** menjalankan engine dari link. AI harus memakai tool analisis deterministik yang ada (dengan data yang valid) dan tidak boleh mengarang hasil. Kemampuan mengikat link ke parameter engine dicatat sebagai roadmap P1.
