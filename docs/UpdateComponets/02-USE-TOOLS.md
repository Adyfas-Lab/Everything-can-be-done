# 02 — Use Tools Agent

Status: **rencana kerja** · Fokus tahap sekarang: struktur & perluasan tool  
Acuan: `main/lib/agent/tools.ts`, `model.ts`, `graph.ts`, `snapshot.ts`, `budget.ts`, `trace.ts`

## 1. Tujuan

Merapikan tool agent agar:

1. Mudah dikembangkan tanpa satu file raksasa.
2. Tool mengikuti kontrak semantik yang sama dengan komponen (appearance, chart, input, relasi).
3. Analisis bisnis dilakukan tool deterministik, bukan dikarang AI.
4. Tidak memberi AI kontrol yang seharusnya milik user (submit data, mengisi record, mengubah nilai user).
5. Jumlah tool tetap terkendali; tidak ada satu tool per tipe chart/komponen.

## 2. Kondisi saat ini

Semua definisi tool ada di `main/lib/agent/tools.ts` (±1.412 baris), berisi 22 tool:

- **Dataset/query:** `list_datasets`, `profile_dataset`, `sample_rows`, `distinct_values`, `create_dataset`, `run_query`, `update_data_dictionary`, `copy_dataset_snapshot`
- **Resep:** `list_recipes`, `save_recipe`, `use_recipe`
- **Canvas:** `list_canvases`, `create_canvas`, `delete_canvas`
- **Widget & relasi:** `create_widget`, `update_widget`, `delete_widget`, `move_widget`, `link_canvases`, `unlink_canvases`
- **Alur & HITL:** `update_plan`, `request_decision`

Registry dan guard ada di bagian bawah file yang sama:

- `AGENT_TOOLS` — array tool yang dikirim ke model.
- `TOOLS_BY_NAME` — map eksekusi.
- `TOOL_ALLOWLIST`, `READ_ONLY_TOOLS`, `APPROVAL_GATED_TOOLS`.
- `validateToolCall` — memeriksa allowlist, referensi ID di snapshot, dan approval (belum semua guard domain).

Alur kerja:

```text
main/lib/agent/model.ts
  SYSTEM_PROMPT + bindTools([...AGENT_TOOLS])
          │
     tool_calls dari LLM
          ▼
main/lib/agent/graph.ts
  budget → validateToolCall → TOOLS_BY_NAME → service DB → snapshot/event
          │
          ▼
main/lib/agent/snapshot.ts (RunSnapshot: datasets, recipes, canvases, components, links)
```

Tool memanggil service/repository nyata di `main/lib/db/services/*` dan `main/lib/db/repositories/*`; definisi tool sendiri murni file TypeScript—tidak disimpan di database.

## 3. Target struktur folder tool

Pecah `main/lib/agent/tools.ts` menjadi modul domain agar penambahan tidak membuat file membengkak. Lokasi target:

```text
main/lib/agent/tools/
  index.ts        # re-export AGENT_TOOLS, TOOLS_BY_NAME, dll; registry pusat
  shared.ts       # tipe argumen/helper bersama requireContext, snapshot, error shaping
  datasets.ts     # tool dataset + query + resep (yang sudah ada)
  canvas.ts       # canvas, widget, appearance, link nilai, inspect_canvas
  record-flow.ts  # configure_record_flow (atau gabung canvas.ts bila tetap kecil)
  imports.ts      # import_tabular_file
  analysis.ts     # build_scorecard, analyze_variance, forecast_trend, dst.
```

Aturan migrasi struktur:

- `main/lib/agent/model.ts` dan `graph.ts` cukup mengimpor dari `./tools`; jika `tools.ts` diubah menjadi folder `tools/index.ts`, path lama tetap bisa dipakai tanpa mengubah import. Jangan biarkan ada dua sumber registry (`tools.ts` dan `tools/index.ts`) sekaligus.
- Ekspor `AGENT_TOOLS`, `TOOLS_BY_NAME`, `TOOL_ALLOWLIST`, `READ_ONLY_TOOLS`, `APPROVAL_GATED_TOOLS`, `AgentTool`, dan `validateToolCall` tetap tersedia dari path lama agar test/kontrak tidak patah.
- Pindahkan definisi tool per domain **tanpa mengubah nama, deskripsi perilaku, maupun schema** lebih dulu (refactor murni), baru tambah fitur di commit/step terpisah. Ini memudahkan verifikasi regresi.
- Guard boleh tetap dipusatkan di `index.ts` atau validator domain dipanggil dari sana; jangan menduplikasi cek ID/ownership di banyak file.
- `SYSTEM_PROMPT` tetap di `model.ts` (atau modul prompt terpisah bila panjang); katalog komponen di `lib/ai-ui/catalog.ts` tetap menjadi sumber deskripsi tipe.

## 4. Kontrak wajib untuk semua tool baru/perluasan

- **Schema Zod ketat**: batasi string/array/objek, tolak field asing yang berpotensi disalahgunakan (kecuali field yang memang diizinkan).
- **ID dari server**: AI hanya boleh memakai ID yang ada di `RunSnapshot`/tool result. UUID harus dari workspace/thread yang berwenang.
- **Tanpa eksekusi kode/format bebas**: tidak ada parameter function, script, template HTML, CSS, raw options Chart.js, atau SQL mentah.
- **Return JSON yang informatif**: sukses berisi ID, ringkasan/dataset_ids, serta event `canvas_updated` bila mengubah canvas; gagal berisi `StructuredToolError` (`code`, `field`, `message`, `suggestions`) dan tidak mengubah state.
- **Operasi multi-langkah harus atomik** di service (`db.transaction`, `lockWorkspace`) dan menulis audit/revisi canvas.
- **Idempotensi/validasi**: operasi tulis memeriksa bentrok constraint; operasi baca tidak menulis apa pun.
- **Tool tulis hanya untuk struktur/authoring**, bukan data user.
- **Ukuran output dibatasi** (jangan mengembalikan seluruh dataset/ribuan baris ke LLM; kirim ringkasan, sample, warning).
- **Bahasa pesan error konsisten** dan mudah dikoreksi AI; jangan membocorkan detail internal DB/auth.
- Panggilan tool baru harus tercermin di `READ_ONLY_TOOLS`/`APPROVAL_GATED_TOOLS` dan test allowlist.

## 5. Perluasan tool yang sudah ada

| Tool | Perubahan yang direncanakan | Tahap |
|---|---|---|
| `create_widget` | Terima tipe/chart_kind baru, props tervalidasi, dan `appearance` opsional; kembalikan ID + normalisasi appearance | Komponen |
| `update_widget` | Update `appearance`, chart props/mapping, tipe input (dengan validasi backward-compatible); tidak boleh merusak record/link yang ada tanpa aturan eksplisit | Komponen & interaksi |
| `list_canvases` | Tetap ringkas untuk browsing; boleh menyertakan jumlah komponen/link/form. Detail lengkap lewat `inspect_canvas` agar konteks LLM tidak membengkak | Komponen |
| `create_dataset` | Tambah `kind: "records"` untuk schema tabel target user; AI tidak boleh menyisipkan baris record user lewat tool ini (schema saja; data masuk lewat submit/import user) | Interaksi |
| `update_data_dictionary` / schema records | Perubahan kolom dataset record harus memvalidasi link/form/record yang sudah ada; perubahan destruktif butuh approval atau ditolak jika masih dipakai | Interaksi |
| `run_query` | Dukung parameter binding dan operasi analitik dasar (misalnya window/cumulative) setelah engine diperluas; hasil query tetap deterministik. Bukan tempat mengeksekusi formula bebas berbahaya | Analisis |
| `save_recipe` / `use_recipe` | Simpan definisi analisis/agregasi lanjutan yang aman dan bisa direproduksi; parameter default dan versinya dicatat | Analisis |
| `create_canvas` | Validasi tetap; boleh menerima metadata/deskripsi analisis; tidak perlu tool baru untuk rename/description kecuali kebutuhan nyata | Komponen |
| `link_canvases` / `unlink_canvases` | Dukung `relation_kind: "value"` dengan validasi port/multiplicity/cycle. Relasi record-field disarankan lewat `configure_record_flow`, bukan link per field | Interaksi |
| `request_decision` | Tetap dipakai untuk approval aksi destruktif; jadikan gate untuk overwrite dataset/resep berbahaya atau perubahan schema destruktif | Semua |
| `update_plan` | Tetap; selalu dibatch dengan tool lain sesuai aturan prompt | Semua |

## 6. Tool baru yang diusulkan

Nama dan schema berikut adalah **usulan kontrak**; detail final ditulis saat implementasi. Target total sekitar **30–32 tool**. Jika evaluasi tool-selection menunjukkan kebingungan, tool analisis dapat digabung bermode (mis. `run_analysis` dengan `analysis_type`) tanpa mengubah service/engine.

### 6.1 Fondasi canvas & interaksi

#### `inspect_canvas` — read-only

**Fungsi:** memberi AI gambaran lengkap satu canvas/workspace untuk mendiagnosis relasi/konfigurasi sebelum memperbaiki atau menambah komponen.

```ts
input:  { canvas_id?: string; include?: Array<"widgets"|"links"|"forms"|"datasets"|"issues"> }
output: {
  canvases: Array<{ id, name, description }>;
  widgets: Array<{ id, type, title, size, appearance, dataset_id?, mapping?, props_summary }>;
  links: Array<{ id, source_widget_id, source_port, target_widget_id, target_port, relation_kind, config_summary }>;
  forms: Array<{ id, title, field_widget_ids, targets: Array<{ table_widget_id, column_mappings }> }>;
  issues: Array<{ severity, code, widget_id?, link_id?, message }>;
}
```

- Read-only; tidak menulis audit.
- Menjadi tempat validasi struktur lintas-komponen; error format tetap terstruktur. Jangan mengembalikan seluruh isi dataset; hanya metadata nama/tipe/kolom/jumlah baris.
- Diprioritaskan sebelum/bersamaan dengan `configure_record_flow`, karena AI perlu memeriksa hasil perangkaian.

#### `configure_record_flow` — authoring struktur, bukan submit

**Fungsi:** membuat/mengubah grup form dan memetakan komponen input ke kolom tabel target yang ber-dataset `records`. Semua field dalam satu submission dikelompokkan; banyak field ke satu baris, satu field ke beberapa target, banyak target tetap satu form.

```ts
input: {
  canvas_id: string;
  form_id?: string;                  // update form yang ada
  title?: string;
  bindings: Array<{
    input_widget_id: string;
    target_table_widget_id: string;
    target_column: string;
  }>;
  remove_binding_ids?: string[];     // atau mode replace eksplisit
}
output: { form_id, bindings: Array<{ link_id, input_widget_id, target_table_widget_id, target_column }>, issues? }
```

Validasi service:

- Input adalah tipe input yang valid dan milik workspace/canvas yang sama (sesuai kebijakan cakupan).
- Target adalah tabel yang terikat ke dataset `records` writable; kolom ada.
- Tipe input kompatibel dengan tipe kolom (number→number, date→date, checkbox→boolean, select/text→string/opsi enum; angka tidak dikonversi diam-diam).
- Tidak ada dua field yang memetakan kolom yang sama untuk target yang sama.
- Satu field boleh fan-out ke beberapa target; form boleh multi-target.
- Operasi form/binding atomik dalam transaksi dan mencatat revisi canvas/audit struktur.
- Tidak menulis baris data dan tidak bisa dipanggil untuk submit. Submit hanya lewat API user `submit_form`.
- Perubahan mapping/schema yang berisiko terhadap data/form berjalan harus mengembalikan konflik terstruktur; penghapusan data/record bukan wewenang tool ini.

#### `import_tabular_file` — baca/tulis file, terbatas tabular

**Fungsi:** memeriksa lalu mengimpor file CSV/XLSX yang diunggah user menjadi dataset **baru/versi baru** `raw` atau `derived` dengan mapping kolom yang ditetapkan AI. Bukan konverter PDF/gambar/dokumen, dan **bukan** jalur menulis dataset `records` (record user hanya masuk lewat aksi user `submit_form`/`import_records` di 03).

```ts
input: {
  file_id: string;                    // file milik workspace/thread
  mode: "preview" | "commit";
  format?: "csv" | "xlsx";            // harus cocok dengan hasil deteksi server
  target_dataset?: { name: string; kind: "raw" | "derived" };
  columns: Array<{ source: string; name: string; type: "number"|"string"|"date"|"boolean"; unit?: string }>;
  transforms?: Array<AllowedWhitelistedTransform>; // trim, parse_number, parse_date, enum_map, dll.
}
output (preview): { preview_rows: DataRow[]; detected_columns; inferred_mapping; row_count_estimate; issues: Array<...> }
output (commit): { dataset_id; name; kind; row_count; columns; warnings }
```

Aturan:

- `preview` tidak menulis data; AI harus melihat preview/error sebelum commit (UI juga menampilkan pratinjau untuk user).
- `commit` hanya menulis dataset/versi baru `raw`/`derived` setelah validasi ulang file dan mapping; tidak menindih dataset lama tanpa approval/kebijakan versi; tidak pernah menulis ke dataset `kind:"records"`.
- Hanya CSV/XLSX; ekstensi/MIME/parser menolak format lain dengan error `UNSUPPORTED_FILE_TYPE`; tidak ada upaya parsing paksa.
- Whitelist transformasi deterministik dan terbatas; tidak ada JS, regex bebas berbahaya, formula spreadsheet dieksekusi, atau akses jaringan.
- Batasi ukuran file, jumlah baris/kolom, panjang sel, dan waktu parsing; error parsial jelas.
- Jika target overwrite/dataset yang sudah dipakai, tampilkan dampak dan minta approval user (`request_decision`/endpoint) atau buat versi baru—default aman: **dataset baru/versi baru**.

### 6.2 Tool analisis deterministik

Semua tool analisis:

- menerima `dataset_id`/parameter terstruktur dan memakai `decimal.js`/query engine;
- mengembalikan **hasil + dataset turunan/referensi resep** (bukan hanya prosa angka) sehingga komponen dapat mem-bind `dataset_id`;
- mencatat asumsi/metode/parameter di provenance agar dapat diaudit dan direproduksi;
- tidak memanggil LLM/tidak mengarang nilai; error jika kolom/data tidak cukup;
- output dibatasi (ringkasan + metadata; data penuh tersimpan sebagai dataset turunan).

| Tool | Prioritas | Fungsi | Output minimum untuk komponen |
|---|---|---|---|
| `build_scorecard` | P0 | Bandingkan aktual vs target per metrik/dimensi, hitung capaian, varians, status; status threshold deterministik | dataset scorecard: metric/dimensi, actual, target, variance, achievement_pct, status |
| `analyze_variance` | P0 | Hitung selisih aktual vs baseline dan kontribusi per driver/dimensi; siapkan data bridge/waterfall | dataset bridge: label, baseline, delta, cumulative, aktual; plus ringkasan kontributor |
| `forecast_trend` | P0 | Agregasi deret waktu, pertumbuhan, moving average, forecast metode deterministik yang diizinkan (mis. linear trend/seasonal naive) + horizon dan band/peringatan | dataset: periode, actual, forecast, lower/upper, method/provenance; tidak mengklaim kepastian berlebih |
| `model_scenario` | P1 | Model BEP/sensitivitas/what-if dari parameter terstruktur; nanti terhubung ke input reaktif | dataset/spec: parameter, hasil, titik impas/sensitivitas; nilai dihitung engine |
| `analyze_relationship` | P1 | Korelasi (metode terbatas), regresi linear sederhana, titik outlier, ringkasan hubungan | dataset scatter-ready + metrik relationship; bukan sebab-akibat otomatis |
| `build_cohort` | P1 | Matriks cohort/retensi berdasarkan entity, tanggal event, periode, metrik | dataset matrix: cohort, periode, nilai, ukuran cohort |
| `check_data_quality` | P1 | Cek null/wajib, duplikat, tipe/format invalid, join key tak cocok, kesegaran, selisih rekonsiliasi | dataset temuan kualitas + ringkasan skor/status; bisa dipakai `data_quality_panel`/`finding_list` |

Catatan cakupan:

- Pareto/ranking/funnel/agregasi pivot awal dapat dihitung lewat `run_query`/resep yang diperluas; **jangan** buat tool khusus dulu tanpa kebutuhan validasi yang terbukti.
- Hindari tool per chart. Satu tool dapat menghasilkan dataset untuk beberapa tampilan (mis. `analyze_variance` untuk variance bridge dan tabel kontributor).
- Bila nanti ada `run_analysis` bermode untuk mengurangi jumlah tool, kontrak input/output per `analysis_type` tetap sama.

## 7. Tool yang tidak boleh diberikan ke AI

- Submit form (`submit_form`)—hanya endpoint user.
- Mengisi/mengubah nilai input user atau record milik user (`set_input_value`, edit/delete record)—hanya aksi UI user.
- Eksekusi script/konversi file non-tabular.
- Menghapus/menimpa data user atau audit.
- Tool “auto approve” atau melewati `request_decision`.

AI boleh membuat/mengubah **struktur** (widget, mapping, schema records kosong, query, resep, form binding) dan harus meninggalkan jejak audit. User yang menjalankan data entry.

## 8. Snapshot, prompt, dan integrasi graph

### 8.1 `RunSnapshot`

Perluas `main/lib/agent/snapshot.ts` (minimal field yang dibutuhkan validasi):

- `components` sudah ada; tambahkan tipe/kategori baru & `appearance` ringkas bila diperlukan.
- `datasets`: sertakan `kind` termasuk `records`, schema kolom, pemilik thread; jangan semua row di prompt.
- `links`: sertakan `relation_kind`, port, `config` ringkas (target column).
- `forms`: id, judul, field widget IDs, target/mapping.
- `files`: metadata file milik thread (id, nama, ekstensi/MIME, ukuran, status) untuk validasi `import_tabular_file`; bukan isi file penuh di prompt.
- `approvedTargets` tetap dipakai untuk approval; tambahkan target approval baru (mis. overwrite dataset).

Jangan memuat payload besar ke prompt; snapshot untuk validasi boleh lengkap, tetapi format ke LLM tetap ringkas.

### 8.2 `SYSTEM_PROMPT` dan katalog

Perbarui `main/lib/agent/model.ts`:

- Default komponen transparan; `appearance` hanya saat diminta/diperlukan; preset hitam/putih/biru, custom hex bila diminta.
- Chart memakai semantic `chart_kind`/mapping; AI tidak mengirim options Chart.js mentah atau formatter.
- Analisis bisnis harus lewat tool deterministik; hasil angka tidak boleh dikarang.
- AI tidak mengisi/mengirim data user; jelaskan ke user bahwa data diisi/di-submit lewat form/UI.
- Import hanya CSV/XLSX; format lain ditolak dan boleh dijelaskan di chat tanpa eksekusi.
- `update_plan` tetap dibatch; approval tetap wajib untuk aksi destruktif.
- Hindari prompt terlalu panjang: daftar tool baru diberi deskripsi singkat, detail ada di schema/catalog.

Katalog `main/lib/ai-ui/catalog.ts` wajib mendeskripsikan tiap tipe baru: kegunaan, `goodFor`, `avoidWhen`, mapping/props, expected shape, prioritas—agar AI memilih komponen berdasarkan kebutuhan, bukan hafalan prompt.

## 9. Guard, HITL, budget, dan observabilitas

- Perbarui `READ_ONLY_TOOLS` untuk `inspect_canvas`, mode preview import (atau status mode dibedakan di service/guard), dan tool baca baru.
- Perbarui `APPROVAL_GATED_TOOLS` untuk aksi destruktif baru (mis. overwrite dataset/resep, perubahan schema menghapus kolom berisi data); tetap mewajibkan `request_decision` sebelum eksekusi.
- Pertahankan budget tool call/loop di `budget.ts`; tool baru harus ringan dan tidak memanggil LLM sendiri.
- Event trace: tambahkan tipe event di `trace.ts` bila ada event SSE baru; jangan mengubah format sembarangan tanpa update parser/renderer.
- Logging: catat tool name, ID relevan, durasi, hasil/error kode—tanpa dump nilai data sensitif.
- Test:
  - allowlist/guard: tool tidak terdaftar ditolak; ID salah ditolak; read-only tidak menulis; approval gate bekerja;
  - domain: appearance, chart spec, form mapping, import preview/commit, analisis deterministik;
  - regresi: 22 tool lama tetap berfungsi; prompt/katalog sinkron dengan registry (bisa ditambah test jumlah/nama tool).

## 10. Urutan pengerjaan tool

1. **Refactor murni** `tools.ts` → `tools/*.ts` + registry stabil; semua test lama lulus.
2. **Perluasan kontrak** untuk appearance, chart kinds, typed input (schema dulu), `create_dataset kind=records`.
3. **`inspect_canvas`** dan helper validasi graf; test guard.
4. **`configure_record_flow`** + perluasan schema/link (butuh atau disiapkan bersama tahap interaksi di 03; bisa dibuat setelah service form tersedia).
5. **`import_tabular_file`** preview/commit + guard file.
6. **Tool analisis P0** (`build_scorecard`, `analyze_variance`, `forecast_trend`) setelah dataset/engine pendukung siap.
7. **P1** (`model_scenario`, `analyze_relationship`, `build_cohort`, `check_data_quality`) setelah P0 stabil dan komponen terkait ada.

## 11. Acceptance checklist use tools

- `[ ]` 22 tool lama tetap tersedia dengan nama/schema kompatibel setelah pemecahan file.
- `[ ]` Registry tunggal (`AGENT_TOOLS`/`TOOLS_BY_NAME`), semua tool baru terdaftar dan di-bind ke model.
- `[ ]` `validateToolCall`/guard domain menolak ID lintas workspace, referensi hilang, input tidak valid, dan aksi yang belum di-approve.
- `[ ]` Tidak ada tool AI untuk submit form/mengisi nilai/record user.
- `[x]` `create_widget`/`update_widget` menerima appearance & chart spec tervalidasi; raw options/fungsi ditolak schema.
- `[ ]` `import_tabular_file` hanya CSV/XLSX, punya preview tanpa efek samping, commit atomik/beraudit hanya ke dataset/versi baru `raw`/`derived`, dan tidak dapat menulis dataset `records`.
- `[ ]` `configure_record_flow` atomik, tervalidasi tipe/kolom/duplikasi mapping, tanpa menulis record.
- `[ ]` Setiap tool analisis mengembalikan dataset/resep + provenance dan tidak mengarang angka.
- `[x]` `inspect_canvas` read-only memberi peringatan struktur yang dibutuhkan AI.
- `[ ]` `SYSTEM_PROMPT`, katalog, snapshot, README/01/03 sinkron dengan kontrak aktual.
- `[ ]` Setiap komponen visual baru/varian yang lahir dari kontrak tool tampil di `/showcase` dengan fixture/state sesuai 05.
- `[ ]` Test guard/kontrak/domain, `tsc --noEmit`, `lint`, `test`, `build` lulus; jumlah tool dijaga ≤ target yang disepakati atau dievaluasi ulang.

## 12. Addendum implementasi — 27 Des 2026 (branch `useTool`)

Perubahan kontrak tool yang sudah diverifikasi:

- Validasi props per tipe kini ketat dan terstruktur: `validateComponentConfigProps` mengembalikan `field`, `suggestions`, dan `issues`; `validateWidgetProps` di `tools/shared.ts` memetakan kegagalan ke `StructuredToolError` (`INVALID_TYPE` untuk tipe tak terdaftar, `VALIDATION_ERROR` untuk props salah).
- `create_widget` memvalidasi props sebelum service; `update_widget` memvalidasi tipe efektif, dataset, mapping, dan props efektif (bukan hanya argumen yang dikirim). Service canvas mengirim `field`/`suggestions`/`issues` lewat `AppApiError.details`; catch di `graph.ts` dan `configure_record_flow` mempertahankan kode, field, saran, dan details asli.
- `StructuredErrorCode` diperluas mencakup kode form/record/canvas/link/field (`FORM_NOT_FOUND`, `RECORD_TARGET_INVALID`, `COLUMN_SCHEMA_MISMATCH`, `RECORD_LIMIT_EXCEEDED`, `FIELD_*`, dll.).
- Budget default `maxLlmCalls` = 8 dan dapat diatur lewat env `AGENT_MAX_LLM_CALLS` dengan clamp 6–8; config eksplisit `RunBudget` tetap menang. `budgetCode`/`errorCode` asli (`STEP_LIMIT`, `BUDGET_EXHAUSTED`, `DUPLICATE_TOOL_CALL`) mengalir ke state, `AgentRunResult`, SSE `run_completed.error_code`, response sinkron, serta persistensi run partial.
- `RunSnapshot.forms` berisi form + input terurut; `loadRunSnapshot` menghidrasi `canvas_forms`/`canvas_form_inputs` per canvas thread; prompt menyertakan id form, judul, id input, dan target binding tanpa nilai input. `inspect_canvas` membaca snapshot dan mengembalikan forms + inputs + bindings + props widget; `configure_record_flow` memperbarui snapshot links/forms termasuk `remove_binding_ids` dan binding yang diganti.
- `SYSTEM_PROMPT` dipersingkat dengan contoh batching tool call dan tanpa istilah domain lama.

Checklist addendum:

- `[x]` Test validasi props terstruktur, mapping error tool, budget env/override, snapshot forms/prompt, `inspect_canvas`, dan DTO form workspace lulus (`lib/__tests__/interaction-hardening.test.ts`).
- `[x]` `npx tsc --noEmit`, `npm run lint` (0 error), `npm test` (21 file / 100 test), `npm run build` sukses.
