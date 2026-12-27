# 04 — Tahapan, Verifikasi, Risiko, dan Keputusan Terbuka

Status: **rencana kerja** · 24 Des 2026  
Acuan pelaksanaan: [README](./README.md) · [01 — Komponen & Appearance](./01-KOMPONEN-DAN-APPEARANCE.md) · [02 — Use Tools](./02-USE-TOOLS.md) · [03 — Interaksi Komponen](./03-INTERAKSI-KOMPONEN.md) · [05 — Showcase Komponen](./05-SHOWCASE-KOMPONEN.md)

Dokumen ini mengatur **urutan pengerjaan, gate, file yang disentuh, cara verifikasi, risiko, dan keputusan yang masih perlu dikonfirmasi**. Centang checklist baru boleh diubah menjadi `[x]` setelah pekerjaan benar-benar selesai dan diverifikasi.

## 1. Aturan pelaksanaan

- Satu fase diselesaikan dan diverifikasi sebelum fase berikutnya yang bergantung padanya dimulai.
- Refactor struktur dilakukan **sebelum** penambahan fitur pada file yang sama, agar regresi mudah dibedakan.
- Setiap perubahan skema wajib punya migrasi Drizzle + pemeriksaan constraint/RLS + test/service guard.
- Jangan mengubah data/constraint lama secara destruktif; utamakan penambahan kolom/tabel dengan default aman, lalu migrasi data bila perlu.
- Setiap komponen visual yang dibuat/diubah **wajib ditampilkan di `/showcase`** pada perubahan yang sama, memakai renderer produksi, fixture deterministik, dan state penting (default, appearance, loading/empty/error, edge, interaksi). Komponen tanpa demo showcase belum dianggap selesai—detail di [05-SHOWCASE-KOMPONEN.md](./05-SHOWCASE-KOMPONEN.md).
- Dokumentasi diperbarui bersamaan dengan kode: status `[ ]` → `[~]` saat dikerjakan, `[x]` setelah lulus verifikasi.
- File user yang sudah ada (`docs/UI-components-data.md`) tidak boleh ditimpa atau dihapus. Folder kanonik ada di `Everything-can-be-done/docs/UpdateComponets/`; salinan cermin di root `docs/UpdateComponets/` mengikuti aturan repo.

## 2. Ringkasan fase

```text
Fase 0  Baseline & keputusan
   ↓
Fase 1  Refactor struktur tools (murni, 22 tool tetap)
   ↓
Fase 2  Appearance + chrome komponen
   ↓
Fase 3  Renderer Chart.js + migrasi bar/line
   ↓
Fase 4  Tool analisis P0 + komponen P0
   ↓
Fase 5  Fondasi interaksi (input bertipe, port/value link, records, form, submit)
   ↓
Fase 6  File input & import tabular
   ↓
Fase 7  Tool/komponen P1 (setelah P0 stabil)
   ↓
Fase 8  Ditunda: P2 (treemap, boxplot, Sankey, peta, dll.)
```

| Fase | Nama | Hasil utama | Prasyarat | Gate keluar |
|---|---|---|---|---|
| 0 | Baseline & keputusan | Baseline kode/tes terverifikasi; keputusan terbuka yang memblokir dikonfirmasi | — | Rekap baseline & keputusan tercatat di dokumen |
| 1 | Refactor tools murni | `tools/` per domain; path & ekspor registry stabil | Fase 0 | 22 tool lama identik; semua tes lama lulus |
| 2 | Appearance & chrome | Kontrak `appearance` tervalidasi + wrapper chrome default transparan | Fase 0/1 | Migrasi + test validasi/kontras; `/showcase` diperbarui |
| 3 | Chart.js | Adapter Chart.js client-only + bar/line lama dimigrasikan | Fase 2 | Build/SSR aman; destroy saat unmount; fallback aksesibel |
| 4 | Analisis P0 | `build_scorecard`, `analyze_variance`, `forecast_trend`; `kpi_scorecard`, `pivot_table`, `variance_bridge` | Fase 1–3 | Data deterministik `decimal.js`; komponen punya data nyata + empty/error/loading |
| 5 | Fondasi interaksi | Input bertipe, port/value link, dataset `records`, form, `configure_record_flow`, `submit_form` user | Fase 2/4 | Submit atomik/idempoten/RLS; tidak ada tool AI untuk menulis record |
| 6 | Import file | File input, preview/commit dataset aman, import record oleh user | Fase 5 | Hanya CSV/XLSX; preview tanpa efek; commit atomik + audit |
| 7 | P1 lanjutan | Scatter/heatmap/funnel/scenario/quality/driver tree + tool analisis P1; koreksi record bila disepakati | Fase 4–6 | Tiap item punya kebutuhan nyata, test, dan gate verifikasi |
| 8 | P2 ditunda | Treemap, boxplot, Sankey, peta, renderer tambahan | — | Tidak dikerjakan sebelum ada keputusan kebutuhan & lisensi |

Fase 1–3 dapat dimulai paralel pada cabang/pekerjaan terpisah setelah Fase 0, tetapi **migrasi DB dan kontrak tool tetap digabung berurutan** agar tidak saling bertabrakan. Fase 4 membutuhkan registry tool hasil Fase 1 dan adapter grafik hasil Fase 3. Fase 5 membutuhkan appearance/komponen dasar dari Fase 2 dan tool hasil Fase 1 (tidak harus menunggu seluruh Fase 4). Fase 7 tidak dimulai sebelum P0 stabil.

## 3. Detail per fase

### Fase 0 — Baseline dan keputusan

Pekerjaan:

- Catat baseline: 22 tool di `main/lib/agent/tools.ts`, katalog 10 tipe komponen, constraint skema (`canvas_links_one_incoming`, `canvas_links_unique_edge`, `canvas_components_type_check`, `canvas_components_input_only`, `canvas_components_input_value_type`, `datasets_kind_check`), dan daftar tes yang ada di `main/lib/__tests__/`.
- Jalankan verifikasi baseline tanpa mengubah kode aplikasi:
  - `npx tsc --noEmit`
  - `npm run lint`
  - `npm run test`
  - `npm run build`
  - `npm run db:check` (bila lingkungan DB tersedia)
- Konfirmasi keputusan terbuka yang memblokir fase terkait (lihat §6), terutama kebijakan submit record, cakupan link, dan izin import record.
- Pastikan tidak menimpa `docs/UI-components-data.md` atau file untracked lain.

File acuan: `main/lib/agent/tools.ts`, `main/lib/ai-ui/*`, `main/lib/db/schema/*`, `main/drizzle/*`, `main/lib/__tests__/*`.

Gate: hasil baseline terdokumentasi; tidak ada kegagalan baseline yang tidak dijelaskan; keputusan fase 5–6 sudah cukup untuk mulai Fase 1.

### Fase 1 — Refactor struktur tools (murni)

Pekerjaan:

- Pecah `main/lib/agent/tools.ts` menjadi `main/lib/agent/tools/`:
  - `index.ts` — registry pusat & validator;
  - `shared.ts` — helper argumen/error/context yang dipakai lintas domain;
  - `datasets.ts` — tool dataset/query/resep;
  - `canvas.ts` — tool canvas/widget/link;
  - `flow.ts` atau bagian `canvas.ts` — `update_plan`/`request_decision` sesuai ukuran final.
- Pindahkan definisi tool **tanpa mengubah nama, deskripsi, schema, atau perilaku**.
- Pertahankan ekspor publik: `AGENT_TOOLS`, `TOOLS_BY_NAME`, `TOOL_ALLOWLIST`, `READ_ONLY_TOOLS`, `APPROVAL_GATED_TOOLS`, `AgentTool`, `validateToolCall`.
- Perbarui import di `main/lib/agent/model.ts`, `graph.ts`, test, dan modul lain jika path berubah; jangan menyisakan dua registry (`tools.ts` lama dan `tools/` baru) sekaligus.
- Tambah test penjaga registry (jumlah 22, nama tool, read-only/approval gate) paling lambat pada fase ini.

File utama: `main/lib/agent/tools/*` (baru), `main/lib/agent/model.ts`, `main/lib/agent/graph.ts`, `main/lib/__tests__/agent-contract.test.ts`, test registry baru.

Gate: seluruh test lama lulus tanpa perubahan perilaku; `AGENT_TOOLS` masih 22 tool; tidak ada perubahan schema tool; build sukses.

### Fase 2 — Appearance dan chrome komponen

Pekerjaan:

- Buat modul validasi/normalisasi appearance (usulan `main/lib/ai-ui/appearance.ts`): preset `hitam`/`putih`/`biru`, custom `#RRGGBB`, `background: "none"`, `border: "none" | { color, width }`, aturan kontras/aksesibilitas.
- Tambah kolom `canvas_components.appearance jsonb NOT NULL DEFAULT '{}'::jsonb` lewat migrasi Drizzle; default kosong = transparan tanpa border.
- Perluas schema/DTO di `main/lib/ai-ui/schemas.ts`, resolve di `resolver.ts`, baca/tulis di `main/lib/db/services/canvas.ts`, dan sertakan di snapshot workspace.
- Buat wrapper chrome bersama (`WidgetChrome` atau nama setara) dipakai semua widget; hapus border/background/bayangan default yang membuat komponen terasa kartu mandiri.
- Pastikan focus ring, state terpilih, drag handle, dan error berada di luar area appearance yang diatur AI.
- Perluas `create_widget`/`update_widget` di `main/lib/agent/tools/canvas.ts` dan prompt/katalog (`model.ts`, `catalog.ts`) untuk menerima/menjelaskan appearance.
- Perbarui `/showcase` dengan contoh default transparan, preset, custom, dan state fokus/error.

File utama: `main/lib/ai-ui/appearance.ts`, `schemas.ts`, `catalog.ts`, `resolver.ts`, `main/lib/db/schema/datasets.ts`, `main/drizzle/0008_*.sql` (nama final mengikuti generate), `main/lib/db/services/canvas.ts`, `main/components/ai/widgets/*`, `main/components/showcase/*`, `main/lib/agent/tools/canvas.ts`, `model.ts`, test appearance/canvas.

Gate:

- `[ ]` Default semua komponen transparan tanpa border/background; frame menjadi permukaan utama.
- `[ ]` Preset dan custom hex tervalidasi; warna/kontras tidak layak ditolak atau diperbaiki di server.
- `[ ]` Test `appearance`, `canvas.test.ts`, dan `agent-contract.test.ts` lulus.
- `[ ]` `/showcase` menampilkan contoh default transparan, preset, custom, border, dan state fokus/error untuk komponen yang terdampak, memakai fixture tanpa API nyata.
- `[ ]` Setiap komponen visual yang dibuat/diubah pada fase ini masuk checklist showcase 05 dan lulus pemeriksaan browser.

### Fase 3 — Renderer Chart.js

Pekerjaan:

- Tambahkan dependency `chart.js` (versi terkunci; per verifikasi 24 Des 2026: `4.6.3`, MIT) dan pilih wrapper tipis sendiri atau `react-chartjs-2` (MIT, peer React 19). Jangan memasukkan ApexCharts; ECharts ditunda.
- Buat model chart semantik + adapter konfigurasi (`chart-model.ts`, `build-chart-config.ts`) yang menerima data hasil resolver/engine dan tidak membocorkan raw options ke AI.
- Buat wrapper client dinamis (`ChartJsChart.tsx`): skeleton berukuran stabil, update tanpa membuat ulang instance, `destroy()` saat unmount, `responsive` + tinggi eksplisit, hormati `prefers-reduced-motion`.
- Migrasikan `bar_chart` dan `line_chart` ke Chart.js; dukung opsi semantik yang disepakati (stacked/horizontal/grouped, area/target/forecast) tanpa mengubah data/mapping lama secara Breaking.
- Tambahkan ringkasan teks/aria dan fallback tabel data yang dapat diakses.
- Perbarui `/showcase` dengan grafik dan state empty/error/loading.

File utama: `main/package.json`/lockfile, `main/lib/ai-ui/chart-spec.ts`/`chart-model.ts`, `main/components/ai/charts/*`, `main/components/ai/widgets/*`, `main/lib/ai-ui/resolver.ts`, `main/components/showcase/*`, test builder chart.

Gate:

- `[ ]` `npm run build` sukses tanpa akses `window` saat SSR; halaman `/showcase` dan `/workspace` load tanpa error.
- `[ ]` Instance Chart.js dibuat sekali dan dibersihkan saat unmount/StrictMode.
- `[ ]` Test adapter murni lulus; tidak ada input AI berupa fungsi/HTML/raw Chart.js options.
- `[ ]` Grafik responsif di dalam frame, punya fallback tabel/aria, dan tidak mengganggu pan/zoom kanvas.
- `[ ]` `/showcase` menampilkan bar/line Chart.js untuk semua varian yang disepakati beserta loading/empty/error/fallback tabel; tidak ada error SSR/build (lihat 05).

### Fase 4 — Tool analisis P0 dan komponen P0

Pekerjaan:

- Perluas engine/query/resep secara deterministik (pakai `decimal.js`; pembulatan hanya di batas output).
- Tambah tool di `main/lib/agent/tools/analysis.ts`:
  - `build_scorecard` → dataset scorecard (aktual vs target, capaian, varians, status);
  - `analyze_variance` → dataset bridge/kontribusi;
  - `forecast_trend` → dataset deret waktu + forecast/band/metode/provenance.
- Daftarkan di registry, atur `READ_ONLY_TOOLS`/`APPROVAL_GATED_TOOLS` sesuai sifat tool, tambah guard ID/data di `validateToolCall` dan snapshot.
- Tambah tipe komponen `kpi_scorecard`, `pivot_table`, `variance_bridge` di `WIDGET_COMPONENT_TYPES`, manifest katalog, constraint `canvas_components_type_check` (migrasi), resolver/binding, renderer, dan `/showcase`.
- Pastikan output tool menyimpan data ke dataset turunan dan mengembalikan ringkasan terbatas, bukan membanjiri konteks LLM.
- Perbarui `SYSTEM_PROMPT`/katalog agar AI memilih komponen dan tool berdasarkan kebutuhan bisnis, bukan mengarang angka.

File utama: `main/lib/agent/tools/analysis.ts`, `index.ts`, `snapshot.ts`, `model.ts`, `main/lib/analysis/*` atau `main/lib/data/*` (engine), `main/lib/ai-ui/schemas.ts`, `catalog.ts`, `resolver.ts`, `binding-resolver.ts`, `main/lib/db/schema/datasets.ts` + migrasi tipe, `main/components/ai/widgets/*`, `showcase`, test analisis.

Gate:

- `[ ]` Dataset hasil tool dapat direproduksi dan provenansnya tercatat (parameter/metode/versi).
- `[ ]` Komponen P0 menampilkan data nyata dari dataset, serta state empty/loading/error.
- `[ ]` Tidak ada angka yang berasal dari teks LLM; test engine memakai `decimal.js`.
- `[ ]` Jumlah tool masih dalam target (~30–32 total setelah seluruh penambahan); prompt dan katalog sinkron dengan registry.
- `[ ]` `kpi_scorecard`, `pivot_table`, dan `variance_bridge` tampil di `/showcase` dengan fixture data, appearance, loading/empty/error, edge case (negatif/nol/panjang), dan aksesibilitas (lihat 05).

### Fase 5 — Fondasi interaksi komponen

Pekerjaan:

- Tambah deklarasi port bertipe di katalog/schemas; perluas `canvas_links` dengan `relation_kind`/`config` (default `value`); pertahankan constraint unik dan `canvas_links_one_incoming` dengan port kolom `column:<nama>`.
- Perluas resolver untuk link `value` bertipe/port-aware dan read-only guard input target; `configure_record_flow` membuat form, keanggotaan input, dan binding `record_field`.
- Perluas `input_field` dengan tipe date/checkbox/file (dan validasi number/select yang sudah ada); longgarkan constraint `input_value` lewat migrasi; tambah validasi/aksesibilitas UI.
- Tambah `kind: "records"` pada dataset + service append record; tambahkan tabel `canvas_forms`, `canvas_form_inputs`, `canvas_form_submissions` beserta RLS/migrasi.
- Tambah tool `inspect_canvas`, `configure_record_flow`, perluasan `create_dataset`/`create_widget`/`update_widget`/`link_canvases` sesuai 02; jangan menambah tool submit/record-write.
- Tambah aksi user `submit_form` di `main/app/api/workspace/route.ts` (atau endpoint user setara): validasi Zod, same-origin, auth, RLS, lockWorkspace, idempotency key, transaksi multi-target, audit, error per field.
- Bangun UI form, input bertipe, tombol submit, tabel record (loading/empty/error), dan gesekan UX yang jelas; binding nilai reaktif input → chart/metrik tetap server-authoritative.
- Perbarui snapshot (`RunSnapshot`) untuk form/mapping tanpa memuat isi data sensitif ke prompt.

File utama: `main/lib/ai-ui/schemas.ts`, `catalog.ts`, `resolver.ts`, `binding-resolver.ts`, `main/lib/db/schema/datasets.ts`, tabel/RLS migrasi `0009+`, `main/lib/db/services/canvas.ts`, `record-flow.ts` (baru), `main/lib/agent/tools/*`, `snapshot.ts`, `model.ts`, `main/app/api/workspace/route.ts`, `main/components/ai/widgets/*`, `showcase`, test interaksi.

Gate:

- `[ ]` Input bertipe tervalidasi server + UI; input yang menerima link `value` menjadi read-only dan `set_input_value` ditolak.
- `[ ]` Tidak ada tool AI yang dapat submit form, mengisi nilai input user, atau menulis/mengubah baris record.
- `[ ]` `submit_form` atomik lintas target, idempoten, menghormati RLS, dan mengaudit aktor user; test duplicate/retry/rollback lulus.
- `[ ]` Form + binding dibentuk lewat `configure_record_flow` secara atomik; perubahan mapping tidak menulis record.
- `[ ]` Tabel record menampilkan baris baru setelah submit; empty/loading/error/aksesibilitas diperiksa di `/showcase` dan `/workspace`.
- `[ ]` Semua input bertipe, form, tombol submit, dan tabel record tampil di `/showcase` dengan mock lokal untuk state default/error/pending/sukses/read-only; tidak menulis record nyata (lihat 05).

### Fase 6 — File input dan import tabular

Pekerjaan:

- Tambah input `file` dan integrasi upload user yang memakai ulang pipeline `POST /api/files`/`ingestGenericFile` (CSV/XLSX, batas 5 MB & 5.000 baris, sniff/parse, storage, SHA-256, deduplikasi).
- Tambah `dataset_feed` pada form/link; mapping kolom tervalidasi; file tidak otomatis menulis record.
- Tool `import_tabular_file`:
  - mode `preview` read-only: parse file workspace, inferensi kolom, sampel terbatas, error mapping;
  - mode `commit`: hanya dataset/versi baru `raw`/`derived` setelah validasi ulang; tidak menulis dataset `records`.
- Aksi user `import_records` (endpoint user) dengan alur preview → konfirmasi → commit atomik ke tabel record; error per baris; default tolak seluruh import bila ada baris invalid.
- Batas/keamanan: hanya CSV/XLSX (tolak `.xls` dkk.), tanpa eksekusi formula/macro, whitelist transformasi, batas ukuran/kolom/panjang sel/waktu parsing, idempotensi, audit.
- Perbarui UI: komponen file input, dialog preview/mapping, state upload/progress/error; aksesibilitas keyboard.

File utama: `main/app/api/files/route.ts`, endpoint user baru/aksi workspace untuk import, `main/lib/db/services/ingest.ts`, `files.ts`, `imports.ts` (baru), `main/lib/agent/tools/imports.ts`, `main/lib/analysis/files.ts` (bila perluas parser/limit), `main/components/ai/widgets/*`, `showcase`, test files/import.

Gate:

- `[ ]` File non-CSV/XLSX ditolak jelas; file rusak/terlalu besar ditolak sebelum parse penuh.
- `[ ]` Preview tidak menulis dataset/record; commit rentan dipanggil ulang tetapi idempoten/terkunci.
- `[ ]` Import record hanya lewat aksi user; AI tidak punya jalur commit ke `records`.
- `[ ]` Test `files.test.ts`/import baru lulus; tidak ada eksekusi formula atau kebocoran file lintas workspace.
- `[ ]` File input, dropzone upload, dialog preview/mapping/error per baris, dan penolakan format salah tampil di `/showcase` dengan mock lokal (lihat 05).

### Fase 7 — Tool dan komponen P1

Prasyarat: P0 Fase 4–6 stabil dan ada kebutuhan pengguna yang terverifikasi. Kerjakan per paket kecil, masing-masing dengan gate sendiri; jangan menumpuk semuanya dalam satu perubahan besar.

| Paket | Tool terkait | Komponen | Catatan gate |
|---|---|---|---|
| Hubungan data | `analyze_relationship` | `scatter_chart` (scatter/bubble) | Korelasi/regresi sederhana deterministik; label outlier; bukan klaim sebab-akibat |
| Cohort/matriks | `build_cohort` | `heatmap_chart` | Matriks cohort/retensi atau intensitas; plugin matrix/custom dibandingkan dulu |
| Konversi | perluasan query/resep atau tool terukur | `funnel_chart` | Tahap berurutan + konversi/drop-off dihitung engine |
| Skenario | `model_scenario` | `scenario_panel` | Parameter terstruktur; terhubung ke input reaktif bila Fase 5 siap |
| Kualitas data | `check_data_quality` | `data_quality_panel` | Null/duplikat/format/join/freshness; sinyal parah vs info |
| Dekomposisi | pendukung driver | `driver_tree` | Pohon dekomposisi KPI; evaluasi dulu apakah cukup komponen/tool yang ada |
| Koreksi record | aksi user `update_record`/`delete_record` (bukan tool AI) | tabel record editable (opsional) | Hanya setelah keputusan §6; audit + optimistic lock/undo |

File utama mengikuti pola Fase 4–6: `main/lib/agent/tools/analysis.ts`, `main/lib/data/*`, `main/lib/ai-ui/*`, migrasi tipe komponen, `main/components/ai/widgets/*`, `showcase`, test masing-masing.

Gate:

- `[ ]` Setiap paket punya dataset/tool deterministik dengan provenance dan batas output.
- `[ ]` Komponen P1 punya renderer, state lengkap, aksesibilitas, dan contoh `/showcase` sesuai 05.
- `[ ]` Keputusan §6 untuk koreksi record sudah dikonfirmasi sebelum aksi apa pun dibuat.
- `[ ]` Tidak ada penambahan P2 di fase ini.

### Fase 8 — Ditunda (P2)

Belum dijadwalkan: treemap, boxplot, Sankey, peta geografis, gauge/waffle lanjutan, library chart alternatif (ECharts/ApexCharts), plugin tambahan, dan otomatisasi lanjutan. Setiap usulan nanti wajib melewati pemeriksaan kebutuhan, lisensi, ukuran bundle, dan adapter terpisah.

## 4. Peta file yang akan disentuh

| Area | File utama | Dipakai fase |
|---|---|---|
| Kontrak komponen/appearance/chart | `main/lib/ai-ui/schemas.ts`, `catalog.ts`, `appearance.ts`, `chart-spec.ts`, `chart-model.ts`, `resolver.ts`, `binding-resolver.ts` | 2–5, 7 |
| Skema & migrasi | `main/lib/db/schema/datasets.ts` (+ tabel form/import bila dipisah), `main/drizzle/0008+_*.sql`, policy RLS | 2–7 |
| Service data | `main/lib/db/services/canvas.ts`, `record-flow.ts`, `imports.ts`, `ingest.ts`, `files.ts`, `main/lib/data/*`, `main/lib/analysis/*` | 4–7 |
| API user | `main/app/api/workspace/route.ts`, `main/app/api/files/route.ts` (atau endpoint user setara untuk import) | 5–7 |
| Tool agent | `main/lib/agent/tools/{index,shared,datasets,canvas,imports,analysis}.ts`, `model.ts`, `graph.ts`, `snapshot.ts`, `budget.ts`, `trace.ts` | 1–7 |
| UI | `main/components/ai/widgets/*`, `main/components/ai/charts/*`, `main/components/showcase/*`, komponen chrome | 2–7 |
| Test | `main/lib/__tests__/*.test.ts` (lihat §5.2) | 1–7 |

## 5. Verifikasi

### 5.1 Perintah

| Perintah | Kapan | Arti lulus |
|---|---|---|
| `npx tsc --noEmit` | Setiap fase | Tidak ada error TypeScript strict |
| `npm run lint` | Setiap fase | ESLint bersih (tanpa `--fix` untuk menutupi masalah) |
| `npm run test` | Setiap fase | Vitest (unit/kontrak/guard) lulus semua |
| `npm run build` | Setiap fase yang menyentuh UI/route/dependency | Build Next 16 sukses; tidak ada error SSR/`cacheComponents`/dynamic route |
| `npm run db:check` | Setiap perubahan schema | Konsistensi migrasi/skema Drizzle valid |
| `npm run db:generate` + review SQL | Setiap perubahan schema | Migrasi baru terbaca, additive, aman |
| `npm run db:migrate` | Di lingkungan DB yang sesuai | Migrasi berjalan dari baseline tanpa kehilangan data |
| `npm run dev` | QA manual | `/showcase`, `/workspace`, `/api/health` berperilaku sesuai |
| `npm run db:seed-demo` (opsional) | QA data demo | Seed berjalan di DB lokal/uji yang sesuai |

Catatan:

- Tanpa `DEEPSEEK_API_KEY`, agent berjalan dalam mode mock dan tidak memanggil LLM; test engine/UI tidak boleh bergantung pada LLM sungguhan.
- Jangan mengklaim `db:migrate`/RLS sudah teruji bila lingkungan DB tidak tersedia; laporkan sebagai verifikasi tertunda, bukan lulus.
- File `.env*` dan rahasia tidak boleh ikut ter-commit.

### 5.2 Test yang perlu ditambah/diperbarui

| Area | Test/berkas | Fokus minimum |
|---|---|---|
| Registry tool | `agent-contract.test.ts`, test registry baru | 22 tool awal tetap; nama/schema/allowlist/approval; tidak ada tool submit/record-write |
| Appearance | `appearance.test.ts`, `canvas.test.ts`, `catalog.test.ts` | Default none, preset, hex valid/invalid, kontras, backward compat |
| Chart adapter | test builder murni `build-chart-config` | Data→config Chart.js, label/tooltip/unit, tanpa raw options AI |
| Analisis P0 | test tool/engine analisis | Determinisme, `decimal.js`, provenance, batas output, error data kurang |
| Validasi input/type | test schema + canvas | Semua tipe input, constraint, read-only linked, migrasi nilai lama |
| Resolver/value link | `canvas.test.ts`/test resolver baru | Shape match, cycle lintas link, fan-out, chained propagation, link non-value tidak masuk graf reaktif |
| Form/submit | test service/route interaksi | Atomik multi-target, idempotensi retry, rollback, field error, limit, RLS lintas workspace |
| Import/file | `files.test.ts`, test import baru | Hanya CSV/XLSX, preview no-write, commit atomik, error per baris, formula tidak dieksekusi, batas ukuran |
| Keamanan | `security-ops.test.ts` + test RLS | Akses lintas workspace ditolak; agent tidak bisa memanggil aksi user; audit tercatat |
| Regresi umum | seluruh test lama | Auth, quota, ekspresi, query engine, generic agent, admin, time tetap lulus |

### 5.3 QA manual `/showcase` dan `/workspace`

Detail cakupan showcase ada di [05-SHOWCASE-KOMPONEN.md](./05-SHOWCASE-KOMPONEN.md). Setiap komponen visual yang dibuat/diubah harus muncul di `/showcase` dengan fixture deterministik dan mock lokal.

- [ ] Setiap komponen/varian baru pada fase ini punya demo di `/showcase` (bukan hanya di kode) dan memakai renderer produksi.
- [ ] Demo showcase mencakup default, appearance, loading, empty, error, edge case, dan state interaksi relevan; fixture deterministik tanpa API/DB nyata.
- [ ] Komponen default transparan; frame adalah papan; tidak ada border/bayangan kartu default.
- [ ] Appearance preset hitam/putih/biru dan custom hex tampil benar di tema terang/gelap; kontras teks/label aman.
- [ ] Focus keyboard, seleksi, drag, error terlihat jelas dan tidak hilang karena appearance.
- [ ] Grafik Chart.js tampil responsif, tidak error saat refresh/SSR, bersih setelah berpindah halaman, dan punya fallback tabel.
- [ ] Komponen P0 menampilkan data aktual, empty, loading, dan error.
- [ ] Input bertipe memvalidasi di UI dan server; input linked menjadi read-only.
- [ ] Form menolak field wajib kosong, menampilkan error per field, mencegah double-submit, dan menambah baris tabel setelah sukses.
- [ ] Submit/import gagal tidak menyisakan baris parsial; percobaan ulang tidak menggandakan data.
- [ ] Upload/import hanya CSV/XLSX; preview tidak mengubah data; error file/baris jelas.
- [ ] Tidak ada tool AI di daftar registry yang bisa submit form, mengisi nilai input, atau menulis record user.
- [ ] Test lintas workspace/RLS manual atau otomatis membuktikan isolasi data.

### 5.4 Aturan bukti selesai

Sebuah item dianggap selesai hanya jika:

1. kode dan schema/migrasi benar-benar ada;
2. test relevan ditambahkan dan hasil verifikasi dicatat (perintah + lulus/gagal/tertunda);
3. UI memiliki state loading/empty/error dan lolos pemeriksaan aksesibilitas dasar;
4. komponen visual/varian baru sudah tampil di `/showcase` dengan fixture dan state sesuai [05-SHOWCASE-KOMPONEN.md](./05-SHOWCASE-KOMPONEN.md);
5. dokumen `README/01/02/03/04/05` diperbarui sesuai keadaan sebenarnya;
6. tidak ada regresi pada test lama dan tidak ada data user yang hilang.

## 6. Keputusan terbuka

Rekomendasi di bawah adalah default yang aman untuk melanjutkan; keputusan final diminta sebelum fase yang memblokirnya dimulai.

| # | Keputusan | Rekomendasi default | Memblokir fase | Status |
|---|---|---|---|---|
| 1 | Submit record default append atau upsert | **Append-only** di P0; upsert butuh kunci unik/konflik yang jelas dan keputusan produk terpisah | Fase 5 | Disepakati (default, 27 Des 2026) |
| 2 | Koreksi/hapus/undo record user | P1; hanya aksi user, dengan audit + optimistic lock/soft-delete; AI tidak pernah mengubah/menghapus record | Fase 7 | Disepakati (default, 27 Des 2026) |
| 3 | Cakupan link lintas frame/canvas/thread | `value`: satu workspace/thread (mengikuti scope yang ada); `record_field`/`dataset_feed`: satu canvas/form; lintas thread ditolak | Fase 5 | Disepakati (default, 27 Des 2026) |
| 4 | User bisa edit relasi manual lewat UI? | P1; P0 mengandalkan `configure_record_flow` + tampilan mapping read-only yang jelas | Fase 7 | Perlu konfirmasi |
| 5 | Format file awal | **CSV/XLSX saja** (reuse pipeline 5 MB/5.000 baris); `.xls` lama ditolak dengan pesan jelas | Fase 6 | Disepakati (default, 27 Des 2026) |
| 6 | Prioritas komponen/tool setelah fondasi | Ikuti daftar P0/P1 di dokumen; evaluasi ulang setelah Fase 4–6 berdasarkan kebutuhan nyata | Fase 7 | Perlu konfirmasi setelah Fase 4 |
| 7 | Port multi-input/agregasi | Pertahankan satu link masuk per port; pakai port bernama terpisah. Buka cardinality hanya jika ada komponen agregator yang jelas kebutuhannya | Fase 5 | Disepakati (default, 27 Des 2026) |
| 8 | Siapa boleh import ke dataset `records` | **User-only** lewat aksi import; tool `import_tabular_file` hanya membuat dataset/versi baru non-record; overwrite data butuh approval/kebijakan | Fase 6 | Disepakati (default, 27 Des 2026) |

Keputusan 1, 3, 7 sebaiknya dikonfirmasi sebelum Fase 5; keputusan 5 dan 8 sebelum Fase 6; keputusan 2, 4, 6 sebelum Fase 7.

## 7. Risiko dan mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Chart.js mengakses `window` saat SSR/build atau bocor instance | Build gagal, memori naik saat pindah halaman | Client-only dinamis, skeleton, efisiensi update, `destroy()` di cleanup, uji build dan StrictMode |
| Bundle membesar karena plugin/Chart.js | Halaman workspace lambat | Muat modul chart sesuai kebutuhan, hindari plugin global, batasi seri/titik, ukur build |
| Migrasi constraint (kind/type/input_value) gagal atau merusak data lama | Data/tool tidak bisa dibaca | Migrasi additive + default, backfill aman, `db:check`, test data lama, deploy schema dulu |
| RLS/policy tabel baru lupa diaktifkan | Kebocoran data lintas workspace | Migration RLS wajib, test lintas workspace, review policy terhadap pola 0002/0004/0006 |
| Retry/double-click submit menggandakan record | Data ganda | Idempotency key unik, lock workspace, unique submission, UI pending state |
| Penulisan bersamaan menimpa `row_index`/`row_count` | Data korup/timpa | Transaksi + lock workspace/baris, indeks maksimum + 1, test race/duplicate |
| AI melewati batas (submit record, isi nilai, commit import record) | User kehilangan kontrol data | Pisahkan endpoint user & registry tool; allowlist/guard/test; prompt tidak memberi jalan; validasi server |
| File berbahaya (formula/macro/zip bomb/format lain) | Eksekusi atau DoS | Hanya CSV/XLSX, sniff magic, batas ukuran/baris/sel/waktu, tanpa evaluasi formula, error bersih |
| Tool membengkak/membingungkan pemilihan | AI salah pilih tool, budget habis | Refactor domain, registry tunggal, jumlah ~30–32, katalog `goodFor`/`avoidWhen`, evaluasi tool-selection |
| Scope creep ke P1/P2 | Fondasi tidak selesai | Gate per fase, P2 eksplisit ditunda, tiap P1 butuh kebutuhan nyata |
| Showcase tertinggal atau demo menyimpang dari komponen produksi | Review visual tidak lengkap, bug state baru lolos | Wajib tampil di `/showcase` per perubahan (05), impor komponen produksi langsung, gate fase menolak item tanpa demo, cek fixture/state di browser |
| Konflik/kehilangan file user (`docs/UI-components-data.md`) | Kerja user hilang | Jangan sentuh file untracked itu; cek `git status` sebelum commit; commit terpisah untuk docs plan |
| Lingkungan DB/test tidak tersedia | Verifikasi palsu | Laporkan verifikasi tertunda secara jujur; jangan centang `[x]` tanpa bukti |
| Lisensi dependency berubah | Risiko hukum produk | Kunci versi, catat lisensi (Chart.js MIT; ApexCharts dihindari), review sebelum menambah plugin |
| Prompt membengkak / kontrak tidak sinkron | Perilaku agent menurun | Detail di schema/katalog; prompt ringkas; test sinkronisasi registry/katalog |

## 8. Urutan commit/PR yang disarankan

1. **Docs plan** — folder `docs/UpdateComponets/` (6 file) + cermin root; tanpa perubahan kode.
2. **Refactor tools murni** — pemecahan folder + test registry; tidak ada perubahan perilaku/schema.
3. **Appearance** — schema/migrasi, validasi, wrapper UI, tool schema, showcase (semua komponen terdampak), test.
4. **Chart.js** — dependency, adapter, migrasi bar/line, aksesibilitas, showcase grafik, test.
5. **Analisis P0** — engine/tool P0, tipe/komponen P0, migrasi, showcase komponen P0, test.
6. **Interaksi P0** — port/link, typed inputs, records, form/submit user, tool `configure_record_flow`/`inspect_canvas`, UI, showcase input/form/tabel, RLS/test.
7. **Import** — file input, preview/commit, import record user, batas/keamanan, showcase upload/preview, test.
8. **P1 per paket** — masing-masing paket kecil dengan gate sendiri dan demo `/showcase` masing-masing.

Setiap PR yang menyentuh komponen visual wajib menyertakan demo `/showcase` (fixture + state) selain kode/test; PR tanpa demo showcase belum memenuhi Definition of Done.

Setiap PR sebaiknya menyertakan: ringkasan perubahan, file/migrasi yang disentuh, bukti verifikasi (perintah + hasil), risiko/rollback, dan status checklist dokumen yang diperbarui.

## 9. Kondisi saat dokumen ini dibuat

- Dokumen perencanaan lengkap di folder `docs/UpdateComponets/` (termasuk `05-SHOWCASE-KOMPONEN.md`); **belum ada perubahan kode aplikasi, dependency, migrasi, atau komponen** untuk rencana ini.
- Setiap penambahan komponen visual nanti wajib disertai demo `/showcase`; kondisi showcase memakai fixture lokal yang diperiksa 24 Des 2026 dan perlu diperbarui mengikuti komponen baru.
- `main/package.json` belum memuat Chart.js; pencatatan versi/lisensi di 01 merupakan hasil pemeriksaan rencana, bukan dependency terpasang.
- Baseline angka (22 tool, 10 tipe komponen, constraint skema, batas file 5 MB/5.000 baris) mengacu pada kode yang diperiksa 24 Des 2026; verifikasi ulang sebelum mulai implementasi.
- Dokumen ini akan diperbarui saat fase berjalan; jangan menandai item selesai sebelum lolos gate di §5.

## 10. Addendum implementasi — 27 Des 2026 (branch `useTool`)

Urutan pengerjaan yang dieksekusi: **B (tool contract/budget/observability) → A (camera & chart lifecycle) → C (form record produksi) → D (showcase/docs/test)**. Tidak menambah tool gabungan `create_record_flow`; jumlah tool tetap 28.

Ringkasan:

- **B1** validasi props per tipe ketat + error terstruktur (`field`, `suggestions`, `issues`) di schema/tool/service/graph.
- **B2** budget LLM default 8, env `AGENT_MAX_LLM_CALLS` clamp 6–8 (override eksplisit tetap menang), kode budget asli mengalir ke state/SSE/sync/persistensi.
- **B3** `RunSnapshot.forms` + prompt ringkas berisi form/binding tanpa nilai; `inspect_canvas` dan `configure_record_flow` sinkron dengan snapshot; `SYSTEM_PROMPT` dipersingkat + contoh batching.
- **A1** camera store di `lib/ai-ui/camera-store.ts` di luar `WorkspaceContext`, update DOM/rAF langsung di `CanvasViewport`, `ConnectorLayer` subscribe ke perubahan scale, `CanvasWidgetItem` di-memo + props dihitung via `useMemo`; `ChartJsChart` create-once/update-on-model-change/destroy-before-recreate + race guard + destroy saat unmount.
- **C1** `WorkspaceSnapshotData.forms` + hidrasi `canvas_forms`/`canvas_form_inputs`, `RecordFormWidget` produksi, `WorkspaceContext.submitForm` (UUID idempotency key, error terstruktur), render form di frame dan sembunyikan input anggota dari grid standalone, refresh tabel/chart dari snapshot response.
- **D1** fixture + demo `RecordFormWidget` di `/showcase`, addendum dokumen di `02`/`03`/`04`/`05`, test baru `interaction-hardening.test.ts`.

Verifikasi yang sudah dijalankan dan lulus:

- `npx tsc --noEmit` — lulus.
- `npm run lint` — 0 error (7 warning lama unused import di `ShowcaseWorkspaceProvider.tsx`).
- `npm test` — 21 file / 100 test lulus.
- `npm run build` — sukses (Next 16, `/showcase` static, `/api/*` dynamic).

Checklist addendum:

- `[x]` Validasi props ketat + propagasi error terstruktur.
- `[x]` Budget env clamp 6–8 + kode budget asli tersimpan.
- `[x]` Snapshot forms + prompt forms + inspect/configure sinkron.
- `[x]` Camera store eksternal + DOM/rAF update + memo widget + siklus hidup Chart.js.
- `[x]` Form record produksi + `submitForm` + refresh snapshot tabel/chart.
- `[x]` Showcase RecordFormWidget multi-state + dokumentasi cermin disinkronkan.
- `[ ]` QA manual browser `/showcase` dan `/workspace` dengan sesi/DB nyata (belum dijalankan pada addendum ini; bukan klaim lulus).
