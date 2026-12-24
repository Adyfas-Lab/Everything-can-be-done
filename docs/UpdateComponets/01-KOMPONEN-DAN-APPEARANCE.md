# 01 — Komponen, Appearance, dan Renderer Chart.js

Status: **rencana kerja** · Tahap utama: P0 komponen & appearance  
Acuan: `main/lib/ai-ui/*`, `main/components/ai/widgets/*`, `main/components/showcase/*`  
Terkait: [05 — Showcase Komponen Visual](./05-SHOWCASE-KOMPONEN.md) — setiap komponen visual yang dibuat/diubah **wajib tampil di `/showcase`**.

## 1. Tujuan

Membuat komponen Athena terasa seperti **LEGO di atas frame**: menyatu dengan kanvas, tidak memaksa kartu bergaya sendiri, dapat diberi border/background bila AI mengaturnya, dan mampu menampilkan analisis bisnis yang lebih kaya lewat Chart.js tanpa membuka celah keamanan atau angka yang dikarang AI.

Di luar cakupan file ini: alur submit/form/import dan relasi data (lihat `03-INTERAKSI-KOMPONEN.md`), serta struktur tool agent (lihat `02-USE-TOOLS.md`).

## 2. Prinsip tampilan komponen

- **Frame adalah papan, komponen adalah LEGO.** Permukaan utama disediakan frame/canvas. Default komponen tidak menambah kartu, bayangan, background, atau border sendiri.
- **Chrome bersifat opsional.** AI dapat menambahkan background/border per komponen jika diminta user atau jika membantu pengelompokan/penekanan; tanpa itu komponen tetap terbaca.
- **Unsur semantik visualisasi tidak dihapus.** Garis grid, sumbu grafik, pemisah baris tabel, badge status, dan warna seri data tetap tampil karena itu bagian dari data, bukan chrome komponen.
- **State interaksi selalu terlihat.** Outline fokus keyboard, state terpilih, drag handle, dan ringkasan error tidak boleh bergantung atau hilang karena appearance. Outline ini dirender oleh wrapper di luar background/border yang diatur AI.
- **Appearance tidak boleh mengurangi aksesibilitas.** Kontras teks terhadap background, label grafik, dan pembeda non-warna tetap wajib.

## 3. Kontrak `appearance`

### 3.1 Bentuk data

Usulan tipe (divalidasi dengan Zod di server; nama field dapat disesuaikan saat implementasi):

```ts
type ColorToken = "hitam" | "putih" | "biru";
type ColorValue = ColorToken | string; // string wajib hex #RRGGBB tervalidasi
type BorderWidth = "tipis" | "tebal";

type ComponentAppearance = {
  background: "none" | ColorValue;
  border:
    | "none"
    | {
        color: ColorValue;
        width: BorderWidth;
      };
};
```

Aturan:

- Normalisasi: komponen boleh mengirim sebagian field; kekurangan diisi default.
- Default efektif: `background: "none"`, `border: "none"`.
- Custom color hanya `#RRGGBB` (enam digit hex). Nama warna CSS, `rgb()`, `url()`, `var()` buatan user, CSS class, atau inline style tidak diterima.
- `hitam`, `putih`, `biru` adalah **token tema**, bukan string literal mentah; pemetaan nilainya diatur aplikasi agar tetap benar di tema terang/gelap.
- Panjang/ukuran dibatasi (misalnya objek maksimum 100 byte setelah normalisasi).
- Warna teks/ikon di dalam komponen diturunkan otomatis dari background/tema; AI tidak mengatur foreground langsung.
- Untuk background custom, server/klien menghitung keterbacaan; kombinasi teks yang tidak memenuhi kontras minimum harus ditolak atau memaksa foreground kontras yang aman. Border yang terlalu menyatu dengan frame diberi peringatan validasi.

### 3.2 Penyimpanan dan distribusi

- Usulan: tambah kolom `canvas_components.appearance jsonb NOT NULL DEFAULT '{}'::jsonb` lewat migrasi Drizzle. Ini menghindari duplikasi field appearance di setiap `props` khusus widget.
- Baris lama otomatis berperilaku transparan karena objek kosong dipetakan ke default.
- `ResolvedCanvasComponent` di `main/lib/ai-ui/schemas.ts` membawa `appearance` hasil normalisasi.
- `/api/workspace` dan snapshot mengembalikan appearance; `RunSnapshot` agent juga mencerminkannya bila perlu untuk tool baca.
- Validasi ada di satu modul bersama, misalnya usulan `main/lib/ai-ui/appearance.ts`, dipakai service canvas dan tool agent.

### 3.3 Integrasi UI

- Buat/pakai satu wrapper chrome bersama (misalnya `WidgetChrome`), dipakai semua widget lalu menggantikan perilaku border/background bawaan shell/`WidgetCardShell`.
- Background transparan harus benar-benar transparan—tidak ada `bg-card` atau `border` default dari CSS widget; tidak ada lapisan bayangan default.
- Padding internal boleh tetap ada untuk kenyamanan konten, tetapi diatur wrapper sesuai layout komponen, bukan bagian dari `appearance`.
- Chart.js: `chart.plugins`/canvas background transparan; warna teks, grid, legend, tooltip dihitung dari tema + appearance oleh adapter, bukan dari opsi Apex/Chart.js bebas.
- `appearance` tidak mengubah ukuran (`ukuran`), posisi (`urutan`), tipe, atau layout responsif.

### 3.4 Integrasi tool AI

- `create_widget` dan `update_widget` menerima parameter opsional `appearance` tervalidasi (detail schema di `02-USE-TOOLS.md`).
- Tidak ada tool terpisah untuk styling. AI mengubah border/background komponen yang sudah ada dengan `update_widget`.
- Prompt katalog menjelaskan:
  - default adalah transparan tanpa border;
  - isi `appearance` hanya bila user meminta warna/border atau ada alasan penyajian yang jelas;
  - gunakan preset `hitam`/`putih`/`biru` lebih dulu, hex custom bila diminta;
  - jangan menambah dekorasi berlebihan dan jangan mengubah appearance komponen lain tanpa diminta.
- Error validasi (warna salah, kontras kurang) dikembalikan sebagai `StructuredToolError` agar AI memperbaiki satu kali.

## 4. Renderer grafik: Chart.js

### 4.1 Keputusan library

- Gunakan **Chart.js** (MIT) sebagai renderer utama grafik baru. Per 24 Des 2026 versi terbaru yang dicek adalah `4.6.3`, lisensi MIT.
- `chart.js` belum terpasang di proyek. Tambahkan dengan versi yang dipatok/di-lock dan catat di changelog implementasi.
- Wrapper React: boleh memakai `react-chartjs-2` (`6.0.2`, MIT, peer React 19) atau wrapper client tipis sendiri di atas `chart.js`. Rekomendasi: adapter internal tetap tipis dan tidak membocorkan API library ke kontrak komponen.
- Plugin yang boleh dipertimbangkan setelah kebutuhan jelas: `chartjs-chart-matrix` (MIT), `chartjs-chart-funnel` (MIT), `chartjs-plugin-datalabels` (MIT, default nonaktif), `chartjs-plugin-zoom` (MIT, hanya bila diperlukan). Setiap plugin dicek ulang lisensi, versi, dan kompatibilitasnya saat ditambahkan.
- Library lisensi lain (ApexCharts terbaru bukan MIT; ECharts Apache-2.0) **tidak** dimasukkan sekarang. Arsitektur adapter harus memungkinkan penambahan renderer lain per `chart_kind` khusus di masa depan.

### 4.2 Pemisahan tiga lapis

1. **Spec semantik** — disimpan di komponen (`component_type`, `props`, `mapping`, `datasetId`). AI hanya mengisi field yang ambil bagian di katalog dan tervalidasi Zod. Tidak ada fungsi, formatter JS, HTML, atau raw options library.
2. **Model chart** — hasil resolver server: kategori/label, seri angka siap gambar, satuan, format, metadata sumbu, target/band/forecast, unit, status. Semua perhitungan dan pembulatan uang dilakukan engine (`decimal.js`); konversi ke `number` hanya di batas output grafik.
3. **Adapter Chart.js** — menerjemahkan model chart menjadi `ChartConfiguration`; mengatur warna tema, tooltip, legend, tick format Rupiah/persen/angka, interaksi, animasi, dan accessibility. Adapter adalah kode aplikasi milik sendiri.

Usulan lokasi:

- `main/lib/ai-ui/chart-spec.ts` — tipe/Zod spec semantik + helper validasi.
- `main/lib/ai-ui/chart-model.ts` — tipe model chart dan/atau helper transformasi dari dataset.
- `main/components/ai/charts/ChartJsChart.tsx` — client wrapper dinamis.
- `main/components/ai/charts/build-chart-config.ts` — adapter murni (mudah diuji tanpa DOM).
- `main/components/ai/charts/registry.ts` — pemetaan `chart_kind` → adapter/controller/plugin.

### 4.3 Cakupan `chart_kind` dan plugin

| Kebutuhan | `chart_kind` / tampilan | Dasar |
|---|---|---|
| Tren, target, forecast, area | `line`, `area`, `combo` | Chart.js line/area + mixed |
| Perbandingan kategori, stacked, horizontal | `bar` dengan props `stacked`/`horizontal`/`grouped` | Chart.js bar |
| Pareto/ranked contribution | `combo` dengan bar + line kumulatif (nilai kumulatif dihitung tool/query) | Chart.js mixed |
| Korelasi/outlier/segmen | `scatter`, `bubble` | Chart.js native |
| Intensitas matriks/cohort | `heatmap` | plugin matrix, atau komponen custom HTML bila lebih aksesibel |
| Konversi tahap | `funnel` | plugin funnel, fallback bar horizontal bila plugin belum dipakai |
| Komposisi | `doughnut`/`pie`/`radar` | Chart.js native; pakai hemat, bukan pengganti tabel |
| Waterfall/variance bridge | floating bar + connector custom, atau custom SVG/HTML | Chart.js floating bar atau custom |
| Treemap, boxplot, Sankey, peta | ditunda P2 | plugin/custom/renderer tambahan setelah kebutuhan bisnis jelas |

Catatan: plugin tidak boleh diimpor global untuk semua halaman; muat per kebutuhan agar bundle tetap terkendali. Treemap/boxplot/Sankey bukan syarat layak bisnis awal.

### 4.4 Lifecycle React/Next dan performa

- Wrapper wajib `"use client"` dan memuat `chart.js` secara dinamis/di dalam effect untuk menghindari akses `window` saat SSR/build. Jangan memakai `ssr: false` dari Server Component.
- Tampilkan skeleton berukuran stabil; error/empty state harus punya wrapper yang sama.
- Buat instance `new Chart(canvas, config)` sekali per mount; saat data/appearance berubah, panggil `chart.update()` (atau update data/option seperlunya). Saat unmount, `chart.destroy()`—penting untuk React 19 StrictMode.
- Responsif: `responsive: true`, `maintainAspectRatio: false`, container punya tinggi/rasio eksplisit. Uji di dalam frame yang di-pan/zoom; debounce resize bila perlu.
- Animasi default ringan; hormati `prefers-reduced-motion`. Saat drag/pan/zoom kanvas, chart tidak boleh memicu re-render/animasi berulang.
- Batas awal yang wajar (dapat disetel setelah benchmark): maksimum 5–8 seri, agregasi/downsampling di server untuk data deret panjang, data label nonaktif default, tidak mengirim dataset mentah ke client bila hanya perlu array chart.
- Jangan membuat satu instance Chart.js untuk komponen yang jauh di luar viewport bila performa menjadi masalah; lazy mount dapat dipertimbangkan setelah pengukuran.

### 4.5 Aksesibilitas

- Setiap grafik punya `role`, `aria-label`, dan ringkasan tekstual (judul + temuan/units).
- Sediakan fallback tabel data yang dapat diakses (misalnya tombol "Lihat data" atau elemen tersembunyi yang dibuka via keyboard); jangan mengandalkan warna saja untuk status/seri.
- Tooltip/legend harus terbaca; format angka konsisten `id-ID`, `Rp`/`%` sesuai satuan.
- Background custom mengikuti perhitungan kontras di §3.

### 4.6 Integrasi resolusi data

- Pola yang ada dipertahankan: komponen menunjuk `datasetId` + `mapping`; `resolveBoundWidget` menghasilkan data tervalidasi.
- Untuk tipe analisis baru, resolusi boleh berupa:
  - mapping langsung dari dataset turunan yang sudah dihitung tool analisis (misalnya dataset hasil variance/forecast), atau
  - perhitungan ringan deterministik di resolver dari dataset yang ada (misalnya total KPI), tanpa memanggil LLM saat render.
- Semua angka yang ditampilkan harus berasal dari dataset/tool/engine. Nilai `null`/kosong ditampilkan sebagai state kosong/parsial yang jelas, bukan 0 palsu.
- Limit ukuran payload/rows harus diterapkan sebelum data mencapai browser.

## 5. Katalog komponen target

Komponen tetap didefinisikan secara semantik di katalog (manifest). Chart.js adalah detail implementasi renderer. Varian visual seperti stacked/horizontal/area adalah props pada tipe yang sesuai, bukan tipe baru per opsi.

### 5.1 Komponen yang sudah ada (dipertahankan/diperluas)

| Tipe | Perubahan yang direncanakan | Prioritas |
|---|---|---|
| `metric_card` | Tetap KPI tunggal; dukungan appearance; format unit konsisten | P0 |
| `table` | Tetap tabel baca; peningkatan state, sorting/filter tampilan yang sudah ada; target editable dibahas di 03 | P0 |
| `bar_chart` | Renderer Chart.js; opsi grouped/stacked/horizontal; mapping seri lebih dari satu | P0 |
| `line_chart` | Renderer Chart.js; area, target/plan band, forecast, penanda periode | P0 |
| `comparison` | Dipertahankan; appearance | P0 |
| `finding_list` | Dipertahankan; dipakai sebagai output temuan/quality | P0 |
| `insight` | Dipertahankan | P0 |
| `action_proposal` | Dipertahankan; HITL tidak berubah | P0 |
| `source_detail` | Dipertahankan untuk provenance | P0 |
| `input_field` | Tetap; perluasan tipe input date/checkbox/select/file dilakukan di tahap interaksi (03) | P1 |

### 5.2 Komponen baru untuk layak bisnis

| Tipe/usulan | Prioritas | Dasar render | Kebutuhan bisnis & bentuk data minimum |
|---|---|---|---|
| `kpi_scorecard` | P0 | Custom React + sparkline Chart.js | Banyak KPI: metrik/dimensi, aktual, target, capaian/varians, status, tren kecil. Menjawab “apakah kita mencapai target?” |
| `pivot_table` | P0 | Custom HTML table | Cross-tab beberapa dimensi: baris, kolom, measure, agregasi, subtotal, sort, pewarnaan intensitas. Menjawab “di mana selisih/pertumbuhan terjadi?” |
| `variance_bridge` | P0 | Floating bar Chart.js atau custom | Baris bridge: label, nilai baseline, delta, kumulatif; total aktual vs acuan. Menjawab “apa penyebab selisih?” |
| `scatter_chart` | P1 | Chart.js scatter/bubble | x, y, ukuran opsional, label, grup; garis tren/outlier berasal dari tool. Menjawab “apa hubungannya dan mana outlier?” |
| `heatmap_chart` | P1 | Plugin matrix atau custom | Matriks x × y dengan nilai/intensitas; dipakai untuk cohort/retensi atau matriks risiko. Menjawab “kapan/pada segmen mana masalah terjadi?” |
| `funnel_chart` | P1 | Plugin funnel atau bar horizontal | Tahap berurutan + nilai; konversi/drop-off dihitung tool. Menjawab “di tahap mana kebocoran terjadi?” |
| `scenario_panel` | P1 (butuh 03) | Custom shell + Chart.js untuk hasil | Panel skenario/BEP/sensitivitas dengan input parameter tertaut nanti; menampilkan hasil deterministik |
| `data_quality_panel` | P1 | Custom | Ringkasan kualitas: null, duplikat, tipe/format salah, join tak cocok, selisih rekonsiliasi, kesegaran data |
| `driver_tree` | P1/P2 | Custom SVG/HTML | Pohon dekomposisi KPI hingga komponen pembentuk; bisa memakai node/edge sederhana |
| `editable_table` (atau mode tabel writable) | Tahap 03 | Custom | Tabel target input user + validasi/audit; jangan dicampur dengan tabel baca biasa tanpa state yang jelas |

### 5.3 Komponen kontrol & input (detail di 03)

`form`/record group, `slicer` (filter periode/kategori), input bertipe, file input, dan tombol Submit/Import adalah komponen interaktif yang kontraknya dibahas di `03-INTERAKSI-KOMPONEN.md`. Katalognya tetap disiapkan sekarang agar manifest tool tidak berubah drastis nanti.

### 5.4 Komponen yang ditunda

Treemap, boxplot, Sankey, peta geografis, gauge/waffle lanjutan, dan visual khusus lain ditunda sampai ada kebutuhan nyata. Bila nanti ditambahkan, pilih renderer/plugin dengan lisensi jelas dan adapter terpisah.

## 6. Prosedur menambah tipe komponen

Checklist wajib saat menambah tipe/varian baru:

- `[ ]` tambah tipe di `WIDGET_COMPONENT_TYPES` (`main/lib/ai-ui/schemas.ts`) dan manifest `COMPONENT_CATALOG` (`main/lib/ai-ui/catalog.ts`);
- `[ ]` definisikan port input/output, `configProps`, mapping, dan expected shape;
- `[ ]` tambah validasi/migrasi constraint `canvas_components_type_check` bila tipe baru;
- `[ ]` implementasikan resolver/binding di `main/lib/ai-ui/resolver.ts` dan `binding-resolver.ts`;
- `[ ]` daftarkan renderer di `components/ai/widgets` / adapter chart;
- `[ ]` perbarui `WIDGET_TYPES`/schema tool di `main/lib/agent/tools.ts`, prompt/katalog di `model.ts`;
- `[ ]` tampilkan komponen produksi di `/showcase` dengan fixture deterministik: default, appearance (transparan/preset/custom/border), loading/empty/error, edge data, dan state interaksi/fokus (detail di [05-SHOWCASE-KOMPONEN.md](./05-SHOWCASE-KOMPONEN.md));
- `[ ]` tulis test resolver/adapter/validasi dan perbarui dokumen ini.

## 7. Acceptance checklist tahap komponen

- `[ ]` Semua widget lama dan baru default transparan tanpa border/background; frame tetap menjadi permukaan utama.
- `[ ]` `appearance` tervalidasi server; preset hitam/putih/biru bekerja; custom hex valid dapat digunakan; warna/kontras buruk ditolak/diperbaiki.
- `[ ]` Focus/selection/drag state tetap terlihat dan dapat diakses.
- `[ ]` Chart.js terpasang dengan versi terkunci, dimuat client-only, bersih saat unmount, dan tidak error saat SSR/build `/showcase`.
- `[ ]` Adapter menerima model chart tervalidasi; tidak ada raw options/fungsi/HTML dari AI.
- `[ ]` `bar_chart`/`line_chart` ter-render lewat Chart.js tanpa regresi data/mapping lama.
- `[ ]` `kpi_scorecard`, `pivot_table`, `variance_bridge` (P0) tampil dengan data nyata, empty, loading, dan error.
- `[ ]` P1 (scatter/heatmap/funnel/scenario/quality/driver tree) dijadwalkan setelah P0 stabil dan lolos gate 04.
- `[ ]` Accessibility fallback tabel/aria tersedia untuk semua grafik.
- `[ ]` Setiap komponen/varian baru (lama maupun P0/P1) tampil di `/showcase` dengan fixture dan state lengkap; showcase memakai renderer produksi dan tidak menulis data nyata.
- `[ ]` Verification: unit test adapter/resolver/appearance, `tsc --noEmit`, `npm run lint`, `npm run test`, `npm run build`, cek `/showcase` di browser.
