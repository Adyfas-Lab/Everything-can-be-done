# COMPONENT & DATASET CATALOG — Athena

| Field | Isi |
|---|---|
| Status | **Target manifest + katalog sumber data**; 9 widget sudah ada di renderer, `input_field` baru |
| Sumber kebenaran kode | `main/lib/ai-ui/catalog.ts` (`COMPONENT_CATALOG`), `main/lib/ai-ui/schemas.ts`, `main/lib/ai-ui/registry.ts` |
| Definisi sumber target | `main/lib/analysis/` + resolver `main/lib/ai-ui/resolver.ts` |
| Dokumen terkait | `AGENT-TOOL-UI-CONTRACT.md`, `DATA-MODEL.md`, `ROADMAP.md` |

> **Wajib dibaca implementer:** dokumen ini adalah "dataset komponen" yang diminta: daftar lengkap komponen yang boleh dibuat AI, kegunaannya, props, bentuk data, sumber data yang diterima, port koneksi, ukuran/layout default, contoh argumen tool, dan contoh data ter-resolve.
>
> **Sekarang vs Target:** 9 tipe widget (`metric_card`, `table`, `bar_chart`, `line_chart`, `comparison`, `finding_list`, `insight`, `action_proposal`, `source_detail`) sudah ada di renderer dan sebagian besar belum terhubung ke manifest/sumber baru. `input_field` dan 4 kunci sumber bertanda **[target]** belum ada dan harus dibangun.

---

## 1. Konvensi Manifest

Setiap entri `COMPONENT_CATALOG` target minimal memiliki:

```ts
type ComponentManifest = {
  type: WidgetComponentType;
  label: string;                 // nama Indonesia untuk UI/agent
  description: string;           // penjelasan singkat
  expectedShape:                  // bentuk data yang diharapkan
    | "scalar" | "array" | "series" | "pair"
    | "findings" | "narrative" | "pending_action"
    | "provenance" | "input";
  goodFor: string[];             // kapan dipakai
  avoidWhen: string[];           // kapan dihindari
  acceptedSources: string[];     // source_key yang sah (kosong untuk input_field)
  requiresApproval: boolean;     // apakah interaksi komponen butuh keputusan HITL
  priority: "P0" | "P1";
  defaultSize: "penuh" | "setengah" | "sepertiga";
  configProps: Record<string, PropSpec>; // props yang boleh dikirim AI lewat tool
  resolvedDataShape: string;     // deskripsi props/data hasil resolver untuk renderer
  inputs: PortManifest[];        // port masuk (link)
  outputs: PortManifest[];       // port keluar (link)
  renderer: string;              // lokasi komponen React
};
```

**Pemisahan penting:**

| Lapisan | Isi | Siapa yang mengisi |
|---|---|---|
| `props` (DB `canvas_components.props`) | Konfigurasi non-data yang diizinkan manifest (`configProps`) | AI lewat tool / default manifest |
| `input_value` (DB) | Nilai yang diketik pengguna untuk `input_field` | Pengguna lewat `set_input_value` |
| `source_key` (DB) | Referensi ke sumber data deterministik | AI lewat tool, divalidasi manifest |
| `data` (snapshot) | Hasil resolve sumber/link/layout | Resolver backend deterministik |
| `layout` (snapshot) | Span responsif hasil layout engine | Layout engine |

AI **tidak boleh** mengirim `data`/angka bisnis melalui `props`. Props data (seperti `value`, `rows`, `series`) adalah props renderer yang dihasilkan resolver, bukan input tool.

### 1.1 Ukuran & Layout Responsif

| `ukuran` / `defaultSize` | Desktop (12 kolom) | Tablet (8 kolom) | Mobile (1 kolom) | rowSpan |
|---|---|---|---|---|
| `penuh` | 12 | 8 | 1 | 1 |
| `setengah` | 6 | 4 | 1 | 1 |
| `sepertiga` | 4 | 4 | 1 | 1 |

Layout engine menempatkan komponen sesuai `urutan` dan `ukuran` per frame; tidak ada koordinat piksel yang dikirim AI. Snapshot selalu mengembalikan `layout` dalam bentuk `ResponsiveLayout` (`desktop/tablet/mobile: { columnSpan, rowSpan }`).

---

## 2. Ringkasan 10 Komponen

| # | `component_type` | Label | Shape | Sumber diterima | Default size | Priority | Approval? |
|---|---|---|---|---|---|---|---|
| 1 | `metric_card` | Kartu Metrik | scalar | 4 sumber | sepertiga | P0 | tidak |
| 2 | `table` | Tabel Data | array | 7 sumber | penuh | P0 | tidak |
| 3 | `bar_chart` | Grafik Batang | series | 2 sumber | setengah | P0 | tidak |
| 4 | `line_chart` | Grafik Garis | series | `penjualan.tren_harian` **[target]** | setengah | P1 | tidak |
| 5 | `comparison` | Perbandingan | pair | `rekonsiliasi.perbandingan` **[target]** | setengah | P0 | tidak |
| 6 | `finding_list` | Daftar Temuan | findings | 3 sumber (adaptasi baris) | setengah | P0 | tidak |
| 7 | `insight` | Kartu Insight | narrative | `eksekutif.narasi` **[target]** | setengah | P1 | tidak |
| 8 | `action_proposal` | Usulan Tindakan | pending_action | `usulan.daftar` | setengah | P0 | **ya** (keputusan) |
| 9 | `source_detail` | Detail Sumber | provenance | `provenance.workspace` **[target]** | penuh | P0 | tidak |
| 10 | `input_field` | Kolom Input | input | — (input pengguna) | sepertiga | P0 | tidak |

Penanda **[target]** berarti sumber/komponen belum ada di kode sekarang dan harus ditambahkan sesuai roadmap.

---

## 3. Detail per Komponen

Untuk tiap komponen: tujuan, props konfigurasi tool, props/data renderer, sumber, port, layout, contoh tool, contoh resolved data, state, aksesibilitas.

### 3.1 `metric_card` — Kartu Metrik

- **Kegunaan:** menonjolkan satu KPI utama beserta sub-metrik dan status (omzet, laba, margin, dana tertahan).
- **Jangan dipakai untuk:** data banyak baris, tren waktu, atau perbandingan dua nilai (gunakan `table`, `line_chart`, `comparison`).
- **`expectedShape`:** `scalar`; `priority`: P0; `requiresApproval`: false; `defaultSize`: `sepertiga`.
- **Sumber diterima:** `estimasi.total`, `rekonsiliasi.selisih_total`, `strategi_harga.ringkasan`, `eksekutif.kpi`.
  - `source_key` **opsional** bila komponen akan menerima link pada port `value`; tanpa sumber dan tanpa link → status `empty`.
- **Props tool (`configProps`):** `{ unit?: "rupiah" \| "persen" \| "angka" }` — hanya fallback tampilan bila tidak ada sumber/link.
- **Props/data renderer (`MetricCardProps`):**
  - Wajib: `title: string`, `value: number`, `unit: MetricUnit`.
  - Opsional: `subtitle?: string`, `status?: "positif"|"waspada"|"bahaya"|"netral"`, `statusLabel?: string`, `subMetrics?: Array<{ label: string; value: number; unit: MetricUnit }>`, `loading?: boolean`, `error?: string|null`.
- **Data resolver (`KartuData`):**
  ```json
  {
    "nilai": 2650000,
    "label": "Estimasi Laba Bersih",
    "satuan": "rupiah",
    "status": { "label": "Margin 21,4%", "tone": "positif" },
    "subMetrics": [
      { "label": "Total Omzet", "nilai": 12400000, "satuan": "rupiah" },
      { "label": "Total HPP", "nilai": 7950000, "satuan": "rupiah" }
    ]
  }
  ```
- **Port:** input `value` (`number`), perilaku `override_primary_value`; output `—`.
- **Contoh tool:**
  ```json
  {
    "canvas_id": "uuid-frame-1",
    "tipe": "metric_card",
    "judul": "Total Estimasi Laba",
    "sumber": "estimasi.total",
    "props": {},
    "ukuran": "sepertiga"
  }
  ```
  Contoh kartu yang mengandalkan link (tanpa sumber):
  ```json
  {
    "canvas_id": "uuid-frame-2",
    "tipe": "metric_card",
    "judul": "Target Margin",
    "props": { "unit": "persen" },
    "ukuran": "sepertiga"
  }
  ```
- **Bila menerima link `value`:** `data.nilai` dioverride nilai port; tambahkan penanda `nilaiDariLink: true`; bila nilai `null` → `status: "empty"` (tampilkan "Belum ada nilai"), bukan `0`.
- **Empty/error:** belum ada dataset/sumber → `nilai` tidak dikarang; tampilkan state kosong dengan label sumber. Error sumber → state error komponen.
- **Aksesibilitas:** `aria-label` pada kartu; nilai dan satuan dibacakan berurutan; status tidak hanya disampaikan lewat warna (sertakan label teks).

---

### 3.2 `table` — Tabel Data

- **Kegunaan:** detail baris/kolom (margin per produk, rekonsiliasi per pesanan, temuan, prioritas).
- **Jangan dipakai untuk:** satu angka KPI atau tren kontinu.
- **`expectedShape`:** `array`; `priority`: P0; `requiresApproval`: false; `defaultSize`: `penuh`.
- **Sumber diterima:** `estimasi.per_produk`, `produk.rugi`, `estimasi.per_pesanan`, `rekonsiliasi.per_pesanan`, `rekonsiliasi.temuan`, `strategi_harga.per_produk`, `eksekutif.prioritas`.
- **Props tool (`configProps`):** `{ maxRows?: number }` (integer 1–50; default 8).
- **Props/data renderer (`DataTableProps`):**
  - Wajib: `title`, `columns: Array<{ key, label, format: "text"|"rupiah"|"persen"|"angka"|"badge" }>`, `rows: Array<Record<string, string|number>>`.
  - Opsional: `subtitle`, `maxRows`, `loading`, `error`.
- **Data resolver (`TabelData`):** `{ kolom: [...], baris: [...] }`; contoh:
  ```json
  {
    "kolom": [
      { "key": "produk", "label": "Produk", "format": "text" },
      { "key": "labaEstimasi", "label": "Laba", "format": "rupiah" },
      { "key": "marginPersen", "label": "Margin", "format": "persen" },
      { "key": "statusMargin", "label": "Status", "format": "badge" }
    ],
    "baris": [
      { "produk": "Kemeja Linen", "labaEstimasi": 1420000, "marginPersen": 26.3, "statusMargin": "sehat" }
    ]
  }
  ```
- **Port:** tidak ada input/output pada v1.
- **Contoh tool:**
  ```json
  {
    "canvas_id": "uuid-frame-1",
    "tipe": "table",
    "judul": "Rincian Margin per Produk",
    "sumber": "estimasi.per_produk",
    "props": { "maxRows": 8 },
    "ukuran": "penuh"
  }
  ```
- **Empty/error:** dataset belum ada → header kolom kosong/state "Belum ada data"; jangan membuat baris dummy.
- **Aksesibilitas:** gunakan `<table>` semantik dengan `<th scope="col">`; format angka memakai `tabular-nums`; overflow horizontal dapat di-scroll dengan fokus keyboard.

---

### 3.3 `bar_chart` — Grafik Batang

- **Kegunaan:** membandingkan nilai antar-kategori (laba per produk; harga sekarang vs rekomendasi).
- **Jangan dipakai untuk:** data waktu kontinu tanpa kategori atau tabel detail.
- **`expectedShape`:** `series`; `priority`: P0; `requiresApproval`: false; `defaultSize`: `setengah`.
- **Sumber diterima:** `estimasi.per_produk`, `strategi_harga.per_produk`.
- **Props tool (`configProps`):** `{}` (tidak ada; satuan mengikuti sumber).
- **Props/data renderer (`BarChartWidgetProps`):**
  - Wajib: `title`, `categories: string[]`, `series: Array<{ name: string; values: number[] }>`, `unit: MetricUnit`.
  - Opsional: `subtitle`, `loading`, `error`.
- **Data resolver (`GrafikBatangData`):**
  ```json
  {
    "kategori": ["Topi Polos", "Tas Selempang"],
    "seri": [
      { "nama": "Harga Sekarang", "nilai": [75000, 133000] },
      { "nama": "Harga Rekomendasi", "nilai": [89000, 138000] }
    ],
    "satuan": "rupiah"
  }
  ```
- **Port:** tidak ada pada v1.
- **Contoh tool:**
  ```json
  {
    "canvas_id": "uuid-frame-1",
    "tipe": "bar_chart",
    "judul": "Harga Jual Sekarang vs Rekomendasi",
    "sumber": "strategi_harga.per_produk",
    "props": {},
    "ukuran": "setengah"
  }
  ```
- **Empty/error:** kategori/seri kosong → state kosong; panjang `values` harus sama dengan `categories`, jika tidak → status error.
- **Aksesibilitas:** sediakan ringkasan teks/`aria-label` per batang; jangan hanya mengandalkan warna; nilai negatif ditandai jelas.

---

### 3.4 `line_chart` — Grafik Garis

- **Kegunaan:** perubahan metrik dari waktu ke waktu (omzet harian, tren penjualan).
- **Jangan dipakai untuk:** kategori nominal tanpa urutan waktu.
- **`expectedShape`:** `series`; `priority`: P1; `requiresApproval`: false; `defaultSize`: `setengah`.
- **Sumber diterima:** `penjualan.tren_harian` **[target baru]**.
- **Props tool (`configProps`):** `{}`.
- **Props/data renderer (`LineChartWidgetProps`):**
  - Wajib: `title`, `labels: string[]`, `series: Array<{ name: string; values: number[] }>`, `unit: MetricUnit`.
  - Opsional: `subtitle`, `loading`, `error`.
- **Data resolver target:**
  ```json
  {
    "labels": ["2026-12-14", "2026-12-15", "2026-12-16"],
    "series": [{ "name": "Omzet", "values": [1750000, 1920000, 1680000] }],
    "unit": "rupiah"
  }
  ```
- **Port:** tidak ada pada v1.
- **Contoh tool:**
  ```json
  {
    "canvas_id": "uuid-frame-1",
    "tipe": "line_chart",
    "judul": "Tren Omzet Harian",
    "sumber": "penjualan.tren_harian",
    "props": {},
    "ukuran": "setengah"
  }
  ```
- **Empty/error:** tidak ada baris penjualan valid → state kosong (bukan garis nol).
- **Aksesibilitas:** label sumbu cukup kontras; sediakan tabel/teks alternatif ringkas; navigasi keyboard tidak menjebak fokus.

---

### 3.5 `comparison` — Perbandingan

- **Kegunaan:** membandingkan dua nilai secara langsung (estimasi net vs aktual cair, budget vs realisasi, harga lama vs baru).
- **Jangan dipakai untuk:** banyak kategori/seri sekaligus.
- **`expectedShape`:** `pair`; `priority`: P0; `requiresApproval`: false; `defaultSize`: `setengah`.
- **Sumber diterima:** `rekonsiliasi.perbandingan` **[target baru]**.
  - `source_key` opsional bila kedua port `left_value` dan `right_value` akan diisi link.
- **Props tool (`configProps`):** `{ unit?: "rupiah" | "persen" | "angka" }`.
- **Props/data renderer (`ComparisonWidgetProps`):**
  - Wajib: `title`, `leftLabel`, `leftValue: number`, `rightLabel`, `rightValue: number`, `unit`.
  - Opsional: `subtitle`, `differenceLabel`, `status`, `loading`, `error`.
- **Data resolver target:**
  ```json
  {
    "leftLabel": "Estimasi Net",
    "leftValue": 8120000,
    "rightLabel": "Aktual Cair",
    "rightValue": 7700000,
    "unit": "rupiah",
    "differenceLabel": "Selisih -Rp420.000",
    "status": "bahaya"
  }
  ```
- **Port:** input `left_value` (`number`), `right_value` (`number`); output `—`.
- **Contoh tool:**
  ```json
  {
    "canvas_id": "uuid-frame-1",
    "tipe": "comparison",
    "judul": "Estimasi Net vs Aktual Cair",
    "sumber": "rekonsiliasi.perbandingan",
    "props": {},
    "ukuran": "setengah"
  }
  ```
- **Bila menerima link:** `left_value`/`right_value` meng-override sisi terkait; `differenceLabel` dihitung ulang deterministik (mis. `rightValue - leftValue` + status sesuai negatif/positif); bila salah satu sisi `null` → state `empty` untuk perbandingan.
- **Empty/error:** belum ada dataset rekonsiliasi dan tidak ada link lengkap → state kosong.
- **Aksesibilitas:** kedua label dan nilai dibacakan; status selisih disertai teks (bukan warna saja).

---

### 3.6 `finding_list` — Daftar Temuan

- **Kegunaan:** menampilkan daftar temuan/anomali/prioritas (produk rugi, potongan lebih besar, dana belum cair).
- **Jangan dipakai untuk:** tabel angka lengkap atau KPI tunggal.
- **`expectedShape`:** `findings`; `priority`: P0; `requiresApproval`: false; `defaultSize`: `setengah`.
- **Sumber diterima:** `produk.rugi`, `rekonsiliasi.temuan`, `eksekutif.prioritas` (resolver mengadaptasi baris tabel menjadi item temuan; logika adaptasi mengikuti konversi UI lama di `resolver.ts`/`resolveSnapshotToCanvasTree`: severity dari status/klasifikasi/prioritas).
- **Props tool (`configProps`):** `{}`.
- **Props/data renderer (`FindingListWidgetProps`):**
  - Wajib: `title`, `items: Array<{ id, label, category?, severity: "tinggi"|"sedang"|"rendah"|"info", detail, amount?, unit? }>`.
  - Opsional: `subtitle`, `loading`, `error`.
- **Data resolver target:**
  ```json
  {
    "items": [
      {
        "id": "finding_1",
        "label": "INV-2026-014 · Topi Polos",
        "category": "potongan lebih besar",
        "severity": "tinggi",
        "detail": "Biaya layanan kampanye melebihi estimasi tarif 10%.",
        "amount": -240000,
        "unit": "rupiah"
      }
    ]
  }
  ```
- **Port:** tidak ada pada v1.
- **Contoh tool:**
  ```json
  {
    "canvas_id": "uuid-frame-1",
    "tipe": "finding_list",
    "judul": "Temuan Selisih & Bukti",
    "sumber": "rekonsiliasi.temuan",
    "props": {},
    "ukuran": "setengah"
  }
  ```
- **Empty/error:** sumber kosong → state "Tidak ada temuan" (bukan error); sumber tidak dikenal → state error.
- **Aksesibilitas:** severity ditulis sebagai teks badge; daftar memakai `<ul>`/`<li>`; nominal diformat dengan satuan.

---

### 3.7 `insight` — Kartu Insight

- **Kegunaan:** ringkasan naratif berbasis bukti hasil engine (ringkasan temuan, penjelasan harga, pola penjualan).
- **Jangan dipakai untuk:** opini tanpa sumber data; jangan mengisi `summary` dari teks model.
- **`expectedShape`:** `narrative`; `priority`: P1; `requiresApproval`: false; `defaultSize`: `setengah`.
- **Sumber diterima:** `eksekutif.narasi` **[target baru]** (narasi deterministik berbasis aturan dari KPI + prioritas; lihat bagian 4).
- **Props tool (`configProps`):** `{}`.
- **Props/data renderer (`InsightCardProps`):**
  - Wajib: `title`, `summary: string`.
  - Opsional: `tone`, `evidenceRef`, `highlights?: string[]`, `loading`, `error`.
- **Data resolver target:**
  ```json
  {
    "summary": "Margin bersih estimasi 21,4% dengan kondisi waspada; 1 produk rugi dan dana tertahan Rp620.000 perlu ditindaklanjuti.",
    "tone": "waspada",
    "evidenceRef": "Dataset estimasi v2 · 24 baris dianalisis",
    "highlights": [
      "Produk rugi: Topi Polos",
      "Dana belum cair: Rp620.000"
    ]
  }
  ```
- **Port:** tidak ada pada v1.
- **Contoh tool:**
  ```json
  {
    "canvas_id": "uuid-frame-1",
    "tipe": "insight",
    "judul": "Ringkasan Kondisi Bisnis",
    "sumber": "eksekutif.narasi",
    "props": {},
    "ukuran": "setengah"
  }
  ```
- **Empty/error:** dataset ringkasan eksekutif belum ada → state kosong. Tidak boleh fallback ke teks LLM.
- **Aksesibilitas:** `evidenceRef` terlihat/terbaca sebagai teks; heading semantik; kontras teks cukup.

---

### 3.8 `action_proposal` — Usulan Tindakan

- **Kegunaan:** menampilkan usulan tindakan bisnis (`pending_actions`) yang memerlukan keputusan pengguna (ubah tarif, usulkan harga, draf komplain).
- **Jangan dipakai untuk:** informasi netral tanpa keputusan.
- **`expectedShape`:** `pending_action`; `priority`: P0; `requiresApproval`: **true**; `defaultSize`: `setengah`.
- **Sumber diterima:** `usulan.daftar` (semua `pending_actions` workspace).
- **Props tool (`configProps`):** `{}`.
- **Props/data renderer (`ActionProposalWidgetProps`):**
  - Wajib: `title`, `items: PendingAction[]`.
  - Opsional: `subtitle`, `onDecide?: (actionId, decision, parameterFinal?, catatan?) => void`, `busyActionId?`, `loading`, `error`.
- **Data resolver (`UsulanData`):** `{ items: PendingAction[] }` dengan field `id, jenis, target, parameter, alasan, bukti, preview, status, createdAt, ...`.
- **Port:** tidak ada pada v1.
- **Contoh tool:**
  ```json
  {
    "canvas_id": "uuid-frame-1",
    "tipe": "action_proposal",
    "judul": "Usulan Penyesuaian Harga",
    "sumber": "usulan.daftar",
    "props": {},
    "ukuran": "setengah"
  }
  ```
- **Interaksi HITL:** tombol Setuju/Ubah/Tolak memanggil keputusan (`POST /api/workspace` `decide_action` atau resume agen); tidak pernah mengeksekusi langsung di client. `requiresApproval` menandai komponen ini bukan alat untuk melewati HITL.
- **Empty/error:** tidak ada usulan → state kosong; error keputusan ditampilkan dan status usulan tidak berubah.
- **Aksesibilitas:** tombol memiliki label jelas; `busyActionId` menonaktifkan tombol terkait dan mengumumkan status.

---

### 3.9 `source_detail` — Detail Sumber & Verifikasi

- **Kegunaan:** menunjukkan provenance data: file sumber, versi dataset, ringkasan rumus, status self-check.
- **Jangan dipakai untuk:** KPI utama atau data analitis detail.
- **`expectedShape`:** `provenance`; `priority`: P0; `requiresApproval`: false; `defaultSize`: `penuh`.
- **Sumber diterima:** `provenance.workspace` **[target baru]** (dibangun resolver dari `files`, `feeRule`, `selfCheck`, versi dataset).
- **Props tool (`configProps`):** `{}`.
- **Props/data renderer (`SourceDetailWidgetProps`):**
  - Wajib: `title`, `files: Array<{ name, jenis, rowCount, status }>`.
  - Opsional: `subtitle`, `period?`, `datasetVersion?`, `formulaSummary?`, `selfCheck?: SelfCheckResult|null`, `loading`, `error`.
- **Data resolver target:**
  ```json
  {
    "files": [
      { "name": "penjualan-desember.csv", "jenis": "penjualan", "rowCount": 24, "status": "terpetakan" }
    ],
    "period": "Desember 2026",
    "datasetVersion": "estimasi v2 · rekonsiliasi v1",
    "formulaSummary": "Potongan referensi 8% + biaya tetap Rp0",
    "selfCheck": {
      "jenis": "rekonsiliasi",
      "lulus": true,
      "pemeriksaan": [{ "kode": "SC_REK_01", "nama": "Konservasi selisih", "lulus": true, "detail": "Total sesuai" }]
    }
  }
  ```
- **Port:** tidak ada pada v1.
- **Contoh tool:**
  ```json
  {
    "canvas_id": "uuid-frame-1",
    "tipe": "source_detail",
    "judul": "Sumber Data & Verifikasi",
    "sumber": "provenance.workspace",
    "props": {},
    "ukuran": "penuh"
  }
  ```
- **Empty/error:** belum ada file → tetap render daftar kosong + info belum ada file; jangan gagal.
- **Aksesibilitas:** status self-check lulus/gagal ditulis teks; daftar file memakai list semantik.

---

### 3.10 `input_field` — Kolom Input Pengguna **[BARU]**

- **Kegunaan:** menerima satu nilai dari pengguna (angka, teks, atau pilihan) sebagai asumsi/parameter yang dapat dialirkan ke komponen lain melalui link.
- **Jangan dipakai untuk:** menggantikan data bisnis yang seharusnya dihitung engine; input tidak otomatis memicu perhitungan engine pada v1.
- **`expectedShape`:** `input`; `priority`: P0; `requiresApproval`: false; `defaultSize`: `sepertiga`.
- **Sumber diterima:** `[]` (tidak boleh punya `source_key`).
- **Props tool (`configProps` / `input_field` schema):**
  - Wajib: `input_type: "number" | "text" | "select"`.
  - Opsional: `unit?: "rupiah" | "persen" | "angka"` (hanya number), `placeholder?: string` (maks 120), `min?: number`, `max?: number`, `step?: number` (number > 0).
  - Wajib bila `input_type = "select"`: `options: string[]` (2–20 opsi unik, tiap opsi 1–80 karakter).
  - Dilarang: field lain yang membawa angka bisnis; `options` diabaikan/ditolak untuk non-select.
- **Data pengguna:** `input_value` (kolom DB terpisah) bernilai `null` saat dibuat; diisi pengguna lewat `set_input_value`. Tipe nilai:
  - `number`: angka finite (JSON number); jika `unit` rupiah/persen tetap disimpan sebagai number; validasi `min`/`max`.
  - `text`: string (trim, 1–500 karakter; boleh kosong? target: string 0–500, `null` untuk kosong).
  - `select`: string yang harus salah satu dari `options`.
- **Data resolver (`InputFieldData`):**
  ```json
  {
    "inputType": "number",
    "value": 25,
    "unit": "persen",
    "placeholder": "Contoh: 25",
    "min": 0,
    "max": 100,
    "options": null,
    "readOnly": false,
    "linkedFrom": null
  }
  ```
  Jika menerima link:
  ```json
  {
    "inputType": "number",
    "value": 25,
    "unit": "persen",
    "readOnly": true,
    "linkedFrom": { "linkId": "uuid", "componentId": "uuid-source", "port": "value" }
  }
  ```
- **Port:**
  - Output `value`: shape `number` bila `input_type = "number"`, selain itu `text`.
  - Input `value`: shape sama dengan output; perilaku `mirror_read_only`.
- **Contoh tool:**
  ```json
  {
    "canvas_id": "uuid-frame-simulasi",
    "tipe": "input_field",
    "judul": "Target Margin",
    "props": {
      "input_type": "number",
      "unit": "persen",
      "min": 0,
      "max": 100,
      "placeholder": "Masukkan target margin"
    },
    "ukuran": "sepertiga"
  }
  ```
  Contoh select:
  ```json
  {
    "canvas_id": "uuid-frame-simulasi",
    "tipe": "input_field",
    "judul": "Skenario",
    "props": {
      "input_type": "select",
      "options": ["Konservatif", "Normal", "Agresif"]
    }
  }
  ```
- **Aturan mirror:** bila port `value` menerima link, komponen menjadi `readOnly: true`; pengguna tidak bisa mengubah nilainya; `set_input_value` ditolak `COMPONENT_READONLY`. Nilai asli `input_value` tetap disimpan dan kembali aktif bila link dihapus.
- **Empty/error:** `value = null` adalah state valid ("Belum diisi"); jangan menampilkan 0. Nilai tidak valid ditolak sebelum disimpan (400).
- **Aksesibilitas:** `<label for>` terhubung ke input; `aria-describedby` untuk unit/placeholder; input read-only tetap terbaca; pesan error terkait field.

---

## 4. Katalog Sumber Data Lengkap

### 4.1 Sumber Data Eksisting (12 kunci)

| `source_key` | Dataset asal | Bentuk | Field utama | Komponen yang menerima |
|---|---|---|---|---|
| `estimasi.total` | `datasets.payload.total` (kind `estimasi`) | scalar object | `omzet`, `hppTotal`, `potonganEstimasi`, `estimasiNet`, `labaEstimasi`, `marginPersen`; params `persenPotongan`, `biayaTetap`; `barisDiAnalisis`, `barisDuplikat` | `metric_card` |
| `estimasi.per_produk` | `estimasi.perProduk` | array | `produk`, `qtyTerjual`, `omzet`, `hppTotal`, `potonganEstimasi`, `labaEstimasi`, `marginPersen`, `statusMargin` (`rugi`/`tipis`/`sehat`) | `table`, `bar_chart` |
| `estimasi.per_pesanan` | `estimasi.perPesanan` | array | `orderId`, `produkRingkas`, `omzet`, `hppTotal`, `potonganEstimasi`, `estimasiNet`, `labaEstimasi`, `statusPesanan` | `table` |
| `produk.rugi` | `estimasi.produkRugi` | array (subset `perProduk`) | Sama dengan `estimasi.per_produk` (baris `statusMargin = rugi`) | `table`, `finding_list` |
| `rekonsiliasi.selisih_total` | `rekonsiliasi.total` + `tarifEfektifPersen` | scalar object | `estimasiNetTotal`, `aktualNetDiterima`, `danaBelumCair`, `selisihTotal`, `labaEstimasi`, `labaPasti`, `tarifEfektifPersen` | `metric_card` |
| `rekonsiliasi.temuan` | `rekonsiliasi.temuan` | array | `orderId`, `produk`, `klasifikasi` (`cocok`/`potongan_lebih_besar`/`dana_belum_cair`/`retur_batal`/`tidak_ditemukan_di_penjualan`/`perlu_ditinjau`), `omzet`, `estimasiPotongan`, `estimasiNet`, `aktualNet`, `potonganAktual`, `selisih`, `labaAktual`, `dugaanPenyebab` | `table`, `finding_list` |
| `rekonsiliasi.per_pesanan` | `rekonsiliasi.perPesanan` | array | Sama dengan `RekonsiliasiTemuan` per pesanan | `table` |
| `strategi_harga.ringkasan` | `strategiHarga.ringkasan` + `targetMarginPersen`, `tarifDipakaiPersen` | scalar object | `totalProduk`, `produkRugi`, `produkTipis`, `potensiTambahanLabaPerUnit`, `targetMarginPersen`, `tarifDipakaiPersen` | `metric_card` |
| `strategi_harga.per_produk` | `strategiHarga.perProduk` | array | `produk`, `hpp`, `hargaSekarang`, `tarifDipakaiPersen`, `potonganPerUnit`, `labaBersihPerUnit`, `marginPersen`, `hargaImpas`, `hargaRekomendasi`, `kenaikanHarga`, `statusHarga` (`rugi_per_unit`/`margin_tipis`/`sehat`) | `table`, `bar_chart` |
| `eksekutif.kpi` | `ringkasanEksekutif.kpi` | scalar object | `omzet`, `labaEstimasi`, `labaPasti`, `danaTertahan`, `kebocoranPotongan`, `marginBersihPersen`, `skorKesehatan` (`sehat`/`waspada`/`kritis`) | `metric_card` |
| `eksekutif.prioritas` | `ringkasanEksekutif.prioritas` | array | `prioritas`, `kategori`, `dampakEstimasi`, `rekomendasi` | `table`, `finding_list` |
| `usulan.daftar` | `pending_actions` workspace | array | `id`, `jenis`, `target`, `parameter`, `parameterFinal`, `alasan`, `bukti`, `preview`, `status`, `createdAt`, `appliedAt`, `catatan` | `action_proposal` |

Catatan: `SUMBER_VALID` saat ini (`main/lib/analysis/templates.ts`) memuat 12 kunci di atas. `resolveKartu` saat ini mendukung 4 sumber kartu; `resolveTabel` mendukung 7 sumber tabel; `resolveGrafikBatang` mendukung 2 sumber grafik.

### 4.2 Sumber Data Tambahan Target (4 kunci) **[BARU]**

| `source_key` | Dataset asal | Bentuk | Field & aturan deterministik | Komponen |
|---|---|---|---|---|
| `penjualan.tren_harian` | `sales_rows` (bukan `excluded`, status `selesai`/`diproses`) | series waktu | Kelompokkan per `sale_date` (urut naik); `labels` = tanggal ISO; `series = [{ name: "Omzet", values: Σ(qty × unit_price) }]`; `unit = "rupiah"`. Jika tidak ada baris → `labels: []`, `series: []`. | `line_chart` |
| `rekonsiliasi.perbandingan` | `rekonsiliasi.total` | pair | `leftLabel: "Estimasi Net"`, `leftValue: estimasiNetTotal`, `rightLabel: "Aktual Cair"`, `rightValue: aktualNetDiterima`, `unit: "rupiah"`, selisih = `rightValue - leftValue` (atau `selisihTotal`), `status` = `bahaya` jika negatif, `positif` jika sesuai, `netral` lainnya. | `comparison` |
| `eksekutif.narasi` | `ringkasanEksekutif.kpi` + `prioritas` | narrative | Fungsi deterministik berbasis aturan (bukan LLM): `summary` dirangkai dari KPI (margin, laba, dana tertahan, produk rugi) memakai format angka `id-ID`; `tone` mengikuti `skorKesehatan`; `evidenceRef` menyebut versi dataset + jumlah baris; `highlights` diambil dari `prioritas`/temuan. | `insight` |
| `provenance.workspace` | `files` + `fee_rules` + `selfCheck` + versi dataset | provenance | `files` = daftar file workspace (tanpa `rawRows`), `period` opsional (rentang tanggal data jika tersedia), `datasetVersion` = ringkasan versi aktif tiap jenis dataset, `formulaSummary` = teks rumus potongan dari `feeRule`, `selfCheck` = hasil `runVerifikasiHasil` terakhir. | `source_detail` |

Implementer harus menambahkan 4 kunci ini ke `SUMBER_VALID` (atau manifest `SOURCE_CATALOG`) dan resolver-nya ketika mengerjakan target; sampai itu selesai, komponen `line_chart`, `comparison`, `insight`, `source_detail` belum bisa dibuat dari sumber baru.

### 4.3 Matriks Kompatibilitas Sumber × Komponen

| Sumber | metric_card | table | bar_chart | line_chart | comparison | finding_list | insight | action_proposal | source_detail |
|---|---|---|---|---|---|---|---|---|---|
| `estimasi.total` | ✅ | — | — | — | — | — | — | — | — |
| `estimasi.per_produk` | — | ✅ | ✅ | — | — | — | — | — | — |
| `estimasi.per_pesanan` | — | ✅ | — | — | — | — | — | — | — |
| `produk.rugi` | — | ✅ | — | — | — | ✅ | — | — | — |
| `rekonsiliasi.selisih_total` | ✅ | — | — | — | — | — | — | — | — |
| `rekonsiliasi.temuan` | — | ✅ | — | — | — | ✅ | — | — | — |
| `rekonsiliasi.per_pesanan` | — | ✅ | — | — | — | — | — | — | — |
| `strategi_harga.ringkasan` | ✅ | — | — | — | — | — | — | — | — |
| `strategi_harga.per_produk` | — | ✅ | ✅ | — | — | — | — | — | — |
| `eksekutif.kpi` | ✅ | — | — | — | — | — | — | — | — |
| `eksekutif.prioritas` | — | ✅ | — | — | — | ✅ | — | — | — |
| `usulan.daftar` | — | — | — | — | — | — | — | ✅ | — |
| `penjualan.tren_harian` **[target]** | — | — | — | ✅ | — | — | — | — | — |
| `rekonsiliasi.perbandingan` **[target]** | — | — | — | — | ✅ | — | — | — | — |
| `eksekutif.narasi` **[target]** | — | — | — | — | — | — | ✅ | — | — |
| `provenance.workspace` **[target]** | — | — | — | — | — | — | — | — | ✅ |

Aturan: komponen yang menerima lebih dari satu sumber memakai `source_key` untuk memilih kolom/bentuk data. `source_key` di luar `acceptedSources` komponen → ditolak saat create/update (`VALIDATION_ERROR`/`COMPONENT_INCOMPATIBLE`), bukan dirender sebagai data kosong.

---

## 5. Port & Koneksi

### 5.1 Matriks Port

| Komponen | Input port | Shape | Output port | Shape | Efek link |
|---|---|---|---|---|---|
| `input_field` | `value` | `number` atau `text` (sesuai `input_type`) | `value` | `number` jika `input_type=number`, selain itu `text` | Target menjadi read-only mirror |
| `metric_card` | `value` | `number` | — | — | Override `data.nilai` |
| `comparison` | `left_value`, `right_value` | `number` | — | — | Override sisi kiri/kanan |
| Komponen lain | — | — | — | — | Tidak bisa dihubungkan pada v1 |

### 5.2 Aturan Link

1. Hanya port output → port input; v1 hanya output `input_field.value`.
2. Shape harus cocok (`number` → `number`; `text` → `text`). Teks/select tidak boleh ke port angka.
3. Target port maksimal satu link masuk; sumber boleh fan-out ke banyak target.
4. Tidak boleh self-link dan tidak boleh siklus (DAG).
5. Target `input_field` dengan link menjadi read-only; `set_input_value` ditolak.
6. Link tidak mengubah dataset/engine; hanya mengalirkan nilai. Perhitungan ulang engine dari link adalah roadmap P1.
7. Bila source `input_value = null`, nilai port = `null` → target state kosong (bukan 0).

### 5.3 Contoh Rantai Link

```
Frame "Simulasi"                            Frame "Hasil"
┌──────────────────────┐    link value     ┌──────────────────────────┐
│ input_field          │ ────────────────▶ │ metric_card              │
│ Target Margin (25)   │                   │ Target Margin (25%)      │
└──────────────────────┘                   └──────────────────────────┘
                                              (nilaiDariLink = true)
```

Contoh mirror input:
```
Frame A: input_field "Target Margin" (25) ──▶ Frame B: input_field "Target Margin (Mirror)" (read-only, 25)
```

---

## 6. Checklist Menambah/Mengubah Komponen

1. Tambah/ubah entri di `COMPONENT_CATALOG` (`main/lib/ai-ui/catalog.ts`): metadata, `acceptedSources`, `configProps`, `inputs`, `outputs`, `defaultSize`, renderer.
2. Tambah/ubah tipe di `main/lib/ai-ui/schemas.ts` (props renderer + validasi `ResponsiveLayoutSchema`).
3. Tambah/ubah tipe DB check di `canvas_components` (migrasi Drizzle) bila tipe baru.
4. Tambah source key + resolver deterministik di `lib/analysis/` dan daftarkan di `SOURCE_CATALOG`/`SUMBER_VALID`.
5. Tambah renderer React di `components/ai/widgets/` dan daftarkan di `WIDGET_REGISTRY` (`lib/ai-ui/registry.ts`).
6. Perbarui `resolveCanvasSnapshot`/`lib/ai-ui/resolver.ts` untuk mapping `data`, port, link override, error/empty state, dan layout.
7. Perbarui tool schema/guard (`lib/agent/tools.ts`) bila perlu (mis. props baru) dan `daftar_komponen` output.
8. Tambah test: manifest ↔ registry parity, validasi props, kompatibilitas sumber, link/port, layout, resolver, snapshot, a11y manual.
9. Perbarui dokumen ini, `AGENT-TOOL-UI-CONTRACT.md`, `DATA-MODEL.md`, dan mirror `docs/use-tool/`.

> Dokumen ini harus tetap sinkron dengan `main/lib/ai-ui/catalog.ts`. Jika memungkinkan, tambahkan test yang membandingkan daftar tipe di kode dengan daftar di dokumen (atau minimal test parity katalog ↔ registry ↔ `WIDGET_COMPONENT_TYPES`).
