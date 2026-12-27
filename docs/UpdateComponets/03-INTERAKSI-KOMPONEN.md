# 03 — Mekanisme Interaksi Komponen (Tahap Lanjutan)

Status: **rencana kerja** · Tahap: interaksi/record (setelah fondasi komponen & tool)  
Acuan: `main/lib/ai-ui/*`, `main/lib/db/schema/*`, `main/lib/db/services/*`, `main/app/api/*`  
Terkait: [05 — Showcase Komponen Visual](./05-SHOWCASE-KOMPONEN.md) — komponen input/form/tabel record/file/import juga wajib tampil di `/showcase` dengan mock lokal.

## 1. Tujuan dan batas tahap

Dokumen ini melengkapi [01](./01-KOMPONEN-DAN-APPEARANCE.md) dan [02](./02-USE-TOOLS.md) agar komponen tidak hanya tampil, tetapi bisa **saling terhubung dan menerima data dari user** tanpa membuka celah keamanan.

Cakupan:

1. **Port dan relasi komponen** — nilai reaktif antar-komponen (`value`), pemetaan field ke kolom record (`record_field`), dan aliran file ke tabel (`dataset_feed`).
2. **Input bertipe** — text, number, date, checkbox, select, file.
3. **Form dan tabel writable** — pengelompokan field, submit user, penyimpanan record.
4. **Upload/import tabel** — CSV/XLSX ke dataset, termasuk ke tabel record melalui aksi user.
5. **Resolver, API, transaksi, audit, RLS, dan batas aman.**

Di luar cakupan tahap ini:

- komponen visual dan adapter Chart.js (lihat `01`);
- struktur/refactor tool dan tool analisis (lihat `02`);
- edit/hapus record massal, formula business bebas dari user, atau workflow persetujuan berlapis (dibahas sebagai P1/keputusan terbuka).

Prinsip yang tidak boleh dilanggar:

- **User pemilik data.** AI hanya merakit struktur (komponen, form, mapping, schema dataset). AI **tidak** boleh submit form, mengisi nilai input user, atau menulis/mengubah baris record user.
- **Server sumber kebenaran.** Nilai reaktif dan validasi dihitung/diperiksa di server; client hanya menampilkan state dan mengirim aksi user.
- **Satu jalur tulis per jenis data.** Input UI lewat `set_input_value`; record lewat `submit_form`/`import_records`; dataset turunan lewat tool/service dataset.
- **Backward compatible.** Link dan `input_field` lama tetap berjalan; field baru memiliki default aman.

## 2. Kosakata model

| Istilah | Arti |
|---|---|
| **Port** | Slot input/output pada komponen yang dideklarasikan manifest katalog, punya arah dan tipe. |
| **Link** | Edge berarah dari output source ke input target; disimpan di `canvas_links`. |
| **`relation_kind`** | Semantik link: `value`, `record_field`, atau `dataset_feed`. |
| **Form** | Grup input milik satu canvas yang dikirim user sebagai satu submission atomik. |
| **Record dataset** | Dataset `kind: "records"` dengan schema kolom yang dapat dideklarasikan AI, tetapi barisnya hanya ditulis user. |
| **File feed** | Jalur file CSV/XLSX yang diunggah user menuju tabel record melalui aksi import user. |

Semua ID komponen/dataset/file berasal dari workspace yang berwenang; tidak ada ID lintas workspace/thread yang diterima.

## 3. Port dan relasi

### 3.1 Deklarasi port di katalog

Perluas manifest komponen di `main/lib/ai-ui/catalog.ts` dan tipe di `main/lib/ai-ui/schemas.ts` dengan definisi port. Usulan tipe:

```ts
type PortDirection = "input" | "output";
type PortShape =
  | "number"
  | "string"
  | "boolean"
  | "date"
  | "series"
  | "records"
  | "file";

type PortDefinition = {
  id: string;                 // "value", "periode", "harga", "file", ...
  direction: PortDirection;
  shape: PortShape;
  required?: boolean;
  multi?: false;              // input multi belum dibuka di P0
  dynamic?: "column";         // tabel record: column:<nama>
};
```

Aturan:

- Port statis dideklarasikan di katalog; port dinamis hanya untuk kolom tabel record (`column:<nama>`).
- Nama port wajib unik per komponen. Port tak dikenal ditolak, bukan diabaikan.
- **Satu input port menerima satu link masuk.** Untuk input jamak, deklarasikan port terpisah dengan nama peran (misalnya `input:harga`, `input:biaya` pada komponen skenario), bukan melonggarkan constraint `canvas_links_one_incoming`.
- Tabel record yang punya banyak kolom adalah target sah untuk banyak link karena tiap kolom adalah port berbeda (`column:harga`, `column:jumlah`). Ini tetap memenuhi `canvas_links_one_incoming`.
- Jika kelak ada port agregasi (banyak sumber ke satu port), cardinality harus dinyatakan eksplisit di manifest dan migrasinya direncanakan terpisah; jangan dibuka diam-diam.

### 3.2 Perluasan `canvas_links`

Kolom tambahan yang diusulkan lewat migrasi berikutnya:

```sql
relation_kind text not null default 'value'
  check (relation_kind in ('value','record_field','dataset_feed')),
config jsonb not null default '{}'::jsonb
```

- Baris lama otomatis menjadi `relation_kind = 'value'`.
- Constraint lama `canvas_links_unique_edge`, `canvas_links_no_self`, `canvas_links_one_incoming`, dan `canvas_links_ports_check` dipertahankan.
- Validasi `relation_kind`, bentuk port, akses workspace, dan cycle ada di service, bukan hanya constraint DB.
- `config` hanya menyimpan konfigurasi terstruktur tervalidasi (misalnya mode import); tidak ada HTML, script, atau fungsi.

### 3.3 Aturan per `relation_kind`

| `relation_kind` | Arah source → target | Syarat | Efek reaktif | Pembuat |
|---|---|---|---|---|
| `value` | output komponen → input komponen | Shape kompatibel; DAG; dalam cakupan thread/workspace yang sama | Ya — resolver menghitung ulang nilai | `link_canvases` (existing) |
| `record_field` | output input user → `column:<nama>` tabel record | Source adalah input dapat diedit; target tabel terikat dataset `kind:"records"`; tipe/opsi cocok; input terdaftar di form | Tidak (mapping struktural, bukan nilai langsung) | `configure_record_flow` |
| `dataset_feed` | output file input → port `import` tabel record | Target tabel record; mapping kolom tervalidasi; input file terdaftar di form | Tidak | `configure_record_flow` |

Kecocokan tipe minimum (`value` dan `record_field`):

| Sumber | Boleh ke target | Catatan |
|---|---|---|
| number | number | Validasi finite; uang/presisi memakai `decimal.js` |
| string | string / select | Select hanya opsi yang dideklarasikan |
| date | date | Format ISO `YYYY-MM-DD`; tanpa parsing tanggal bebas |
| boolean | boolean | checkbox |
| file | file / `import` | File ID harus milik workspace yang sama |
| series/records | series | Research/analitik; bukan input record per-field |

Konversi diam-diam **tidak** diizinkan. Misalnya string `"12,5"` tidak otomatis menjadi angka; input number yang tidak valid harus gagal dengan pesan field yang jelas.

### 3.4 Cakupan link

Usulan awal yang aman:

- `value`: boleh antar-frame/canvas dalam **workspace dan thread yang sama**, mengikuti perilaku dan `threadScope` yang sudah ada; cycle dicek lintas canvas dalam scope tersebut.
- `record_field` dan `dataset_feed`: **satu canvas** dengan form/tabel target (form dirender dan disubmit sebagai satu unit); input lintas canvas tidak boleh menjadi bagian form.
- Link lintas thread tidak diizinkan.

### 3.5 Propagasi nilai reaktif

Perluas resolver di `main/lib/ai-ui/resolver.ts` dan `binding-resolver.ts`:

1. Pisahkan link berdasarkan `relation_kind`; hanya `value` yang masuk graf reaktif.
2. Validasi port ada, shape cocok, dan tidak ada cycle (gunakan `detectCyclePath` yang sudah ada, diperluas lintas komponen/port).
3. Urutkan topologi, lalu hitung nilai data komponen dari sumber ke target dalam satu pass/topological order; chained input tetap terpropagasi seperti mekanisme lama.
4. Input target yang menerima link masuk dianggap **read-only** (kontrak yang sudah ada di `setInputValueService` tetap dipertahankan); `set_input_value` dari user ditolak dengan `COMPONENT_READONLY`.
5. Nilai `null`/kosong diteruskan sebagai kosong/parsial dengan state yang jelas; jangan diubah menjadi 0 diam-diam.
6. Error shape/port/cycle ditampilkan sebagai error terstruktur pada komponen/link terkait, bukan membuat seluruh workspace gagal tanpa penjelasan.
7. Saat user mengubah input, client mengirim `set_input_value`; server menyimpan nilai lalu mengembalikan snapshot yang sudah dihitung ulang. Optimistic UI optional, tetapi server tetap sumber kebenaran.

`value` link tidak pernah menulis baris record atau mengeksekusi aksi user.

## 4. Input bertipe

### 4.1 Tipe dan props

Perluas `InputFieldConfigPropsSchema` (saat ini number/text/select) menjadi diskriminan:

| `input_type` | Props minimum | Tipe nilai `input_value` | Catatan |
|---|---|---|---|
| `number` | `placeholder?`, `min?`, `max?`, `step?`, `unit?` | number | Finite; presisi divalidasi dengan `decimal.js` |
| `text` | `placeholder?`, `max_length?` | string | Panjang dibatasi server |
| `date` | `placeholder?`, `min_date?`, `max_date?` | string ISO `YYYY-MM-DD` | Tetap string tervalidasi, bukan `Date` lokal |
| `checkbox` | `label?` | boolean | Untuk atribut/opsi ya-tidak |
| `select` | `options` (unik, 2–20), `placeholder?` | string | Nilai harus salah satu opsi; opsi dibatasi panjang |
| `file` | `accept` terbatas `csv`/`xlsx`, `max_size?` | objek file tervalidasi | Lihat §6; bukan path/URL bebas |

Aturan:

- `required` disimpan sebagai bagian props input (usulan field boolean `required`); default `false` agar kompatibel dengan data lama.
- Label dan pesan bantuan hanya teks pendek; tidak ada HTML/JS.
- `file` tidak boleh menerima folder, ekstensi lain, atau URL; validasi ekstensi, magic bytes, ukuran, dan kepemilikan file dilakukan server.
- Komponen `input_field` yang sudah ada tetap valid dengan schema yang sama; tipe baru hanya menambah cabang diskriminan.

### 4.2 Penyimpanan nilai

Saat ini `canvas_components.input_value` dibatasi `jsonb_typeof in ('number','string')`. Usulan:

- Longgarkan constraint untuk mendukung `number`, `string`, `boolean`, dan objek file tervalidasi (atau `null`).
- Date tetap disimpan sebagai string ISO tervalidasi.
- File disimpan sebagai referensi tervalidasi (minimal `file_id`, plus metadata ringan nama/tipe/ukuran) yang merujuk baris `files` milik workspace; **bukan** path storage atau base64.
- Perubahan constraint dilakukan lewat migrasi bernama dan disertai validasi service/Zod; constraint DB tetap menjadi pertahanan terakhir.
- Nilai input user **hanya** ditulis lewat aksi user `set_input_value` di `main/app/api/workspace/route.ts`; schema tool `create_widget`/`update_widget` tidak menerima `input_value` dan tidak diubah untuk mengisinya.

### 4.3 Aksesibilitas dan UX input

- Setiap input punya `<label>` terhubung, `aria-describedby` untuk bantuan/error, dan pesan error yang dapat dibaca screen reader.
- `checkbox` dapat dijangkau keyboard dan statusnya tidak hanya ditandai warna.
- Input number memakai inputmode/step yang sesuai; date memakai kontrol tanggal yang ramah keyboard.
- Saat submit gagal, nilai yang sudah diketik user tidak hilang; fokus diarahkan ke field bermasalah pertama.
- `file` menampilkan state upload/validasi dan hanya menerima CSV/XLSX.

## 5. Form dan tabel record

### 5.1 Form sebagai unit submission

Tambahkan tabel usulan (nama dapat disesuaikan saat implementasi):

```text
canvas_forms
  id, workspace_id, canvas_id, title, description, submit_label,
  created_by, created_at, updated_at

canvas_form_inputs
  id, workspace_id, form_id, input_component_id, position, created_at
  unique(form_id, input_component_id)
  unique(input_component_id)              -- P0: satu input milik satu form
```

Aturan:

- Form bersifat workspace/canvas-scoped dan tunduk RLS.
- P0: satu input hanya boleh menjadi anggota satu form; input tidak boleh dobel-submit di dua form.
- Binding record tidak disimpan ulang di form; tetap di `canvas_links` (`record_field`/`dataset_feed`) dan harus merujuk input yang ada di form. Ini menghindari dua sumber kebenaran mapping.
- Form bisa memiliki beberapa input dan beberapa target tabel/kolom. Semua target dalam satu form disubmit dalam **satu transaksi**.
- Batas awal (dapat disetel setelah benchmark): maksimal 30 field per form, 10 target kolom per form, 5.000 baris per dataset record; angka final dikonfigurasi sebagai konstanta service, bukan tersebar di komponen.

### 5.2 Dataset `kind: "records"`

Perluas `datasets_kind_check` dari `('raw','derived')` menjadi `('raw','derived','records')`, lalu perbarui:

- tipe `GenericDatasetMeta.kind` dan mapper dataset;
- alur query/resolver agar dataset `records` dapat dibaca seperti dataset lain (join/agregasi/grafik);
- service penulisan record yang khusus menangani append/insert aman.

Schema kolom dataset record disimpan di `datasets.columns` (extended `ColumnMeta`):

```ts
type RecordColumn = {
  name: string;                    // unik, pola aman, mis. [a-z][a-z0-9_]{0,63}
  type: "number" | "string" | "date" | "boolean";
  required?: boolean;
  unit?: string;
  options?: string[];              // untuk kolom string beropsi terbatas
};
```

Aturan:

- AI boleh membuat/mengubah **schema** dataset record lewat `create_dataset`/`update_data_dictionary` (mengikuti guard 02), tetapi tidak boleh menyisipkan baris.
- Baris tetap di `dataset_rows`, dengan `row_index` unik per dataset; append berikutnya memakai indeks maksimum + 1 di bawah lock. Jangan mengandalkan `rowCount` saja tanpa lock.
- `datasets.rowCount` diperbarui dalam transaksi yang sama dengan insert baris.
- Dataset record bersifat append-only pada P0; koreksi/hapus dibahas di §5.5 dan keputusan terbuka 04.
- Tabel UI (`table` yang terikat ke dataset record) menampilkan baris terbaru, state kosong/loading/error, dan jumlah baris. Tampilan editable table langsung (inline editing) bukan syarat P0 karena input masuk lewat form.

### 5.3 Binding `configure_record_flow`

Tool `configure_record_flow` (lihat 02) adalah satu-satunya jalur agent untuk membuat/mengubah struktur interaksi:

- membuat/mengubah `canvas_forms` dan `canvas_form_inputs`;
- membuat/menghapus `record_field`/`dataset_feed` link pada `canvas_links`;
- memvalidasi input milik form, target tabel terikat dataset `records`, kolom ada, tipe/opsi cocok, dan tidak ada dua input yang memetakan kolom target yang sama;
- menolak perubahan destruktif yang memutus mapping/data aktif, atau mengembalikan konflik terstruktur;
- **tidak** menulis nilai input, tidak menambah baris record, tidak memanggil submit.

Operasi form + binding + link dijalankan atomik (transaksi + `lockWorkspace`) serta mencatat audit/revisi canvas.

### 5.4 Aksi user `submit_form`

Endpoint user: `POST /api/workspace` dengan cabang `action: "submit_form"` di `main/app/api/workspace/route.ts` (mengikuti pola `set_input_value`, `decide_action`). Alternatif route khusus boleh dipilih saat implementasi asalkan tetap user-only dan melewati `checkSameOrigin`.

Usulan payload:

```ts
type SubmitFormPayload = {
  action: "submit_form";
  workspaceId?: string;
  threadId?: string;
  canvasId: string;
  formId: string;
  idempotencyKey: string;          // UUID dari client, wajib
  values: Record<string,          // key: input_component_id
    number | string | boolean | { file_id: string } | null>;
};
```

Server **tidak** menerima target tabel/kolom dari client; semuanya diturunkan dari form/link yang tersimpan.

Langkah transaksi server:

1. Autentikasi, cek same-origin, resolusi workspace/thread, RLS, dan batas kuota aktif.
2. Validasi payload Zod + ukuran body; kunci workspace (`lockWorkspace`) untuk serialisasi penulisan.
3. Cek idempotensi di `canvas_form_submissions` berdasarkan `(workspace_id, form_id, user_id, idempotency_key)`. Jika sudah sukses, kembalikan hasil sebelumnya tanpa menulis ulang.
4. Muat form, daftar input, link `record_field`/`dataset_feed`, dan schema dataset target; pastikan semua milik workspace/canvas yang sama.
5. Tolak jika ada input wajib kosong, tipe salah, nilai di luar opsi/min/max, file bukan milik workspace, input read-only karena link `value`, atau target bukan dataset `records`.
6. Normalisasi nilai (number finite/presisi, date ISO, boolean asli, string terbatas, file ID tervalidasi). Tidak ada konversi tipe diam-diam.
7. Untuk setiap target record dataset, hitung `row_index` berikutnya di bawah lock, insert baris ke `dataset_rows`, perbarui `datasets.row_count`.
8. Simpan record submission (hasil ringkas, row ID yang dibuat, hash payload—bukan salinan nilai sensitif penuh), tulis audit log dengan aktor user, dan perbarui `input_value` yang relevan bila disepakati kontrak UI (opsional; jangan sampai mengubah nilai input read-only).
9. Commit; kembalikan hasil terstruktur + snapshot workspace terbaru (atau bentuk response yang konsisten dengan action workspace lain).

Jika salah satu target gagal divalidasi/ditulis, seluruh transaksi dibatalkan; tidak boleh ada baris parsial dari form yang sama.

Kode error terstruktur yang diusulkan (dipetakan ke response API):

- `FORM_NOT_FOUND`, `FORM_NOT_IN_CANVAS`
- `FIELD_REQUIRED`, `FIELD_TYPE_MISMATCH`, `FIELD_OUT_OF_RANGE`, `FIELD_INVALID_OPTION`
- `FIELD_READONLY_LINKED`, `RECORD_TARGET_INVALID`, `COLUMN_SCHEMA_MISMATCH`
- `DUPLICATE_SUBMISSION`, `RECORD_LIMIT_EXCEEDED`, `VALIDATION_ERROR`

Error field menyertakan `input_component_id` agar UI dapat menyorot input terkait.

### 5.5 Koreksi, hapus, dan undo (P1)

P0 sengaja append-only agar alur dan audit sederhana. Untuk P1, sebelum fitur dibuat perlu keputusan kebijakan (tercatat di 04):

- apakah user boleh mengedit baris lewat aksi user `update_record`/`delete_record` dengan versi/optimistic lock;
- soft-delete + alasan + audit vs hard delete;
- apakah undo memakai mekanisme audit yang sudah ada atau kompensasi baris baru;
- AI tetap tidak boleh menghapus/mengubah record user; perubahan destruktif hanya aksi user atau approval eksplisit bila menyangkut schema/data.

### 5.6 UI form dan tabel

- Form dirender sebagai satu grup visual yang mengikuti prinsip LEGO di 01: default transparan; background/border hanya via `appearance` komponen.
- Tombol submit adalah aksi user, punya state disabled saat pending, mencegah double-submit, dan memakai `idempotencyKey` per percobaan.
- Setelah sukses: reset field sesuai kebijakan form, tampilkan konfirmasi singkat, dan tabel record menampilkan baris baru. Setelah gagal: tampilkan error per field dan pertahankan nilai.
- Tabel record punya state loading/empty/error; data besar dipaginasi/di-virtualisasi; jangan memuat semua baris ke prompt agent.

## 6. File input dan import tabel

### 6.1 Yang sudah ada dan dapat dipakai ulang

Upload file user saat ini melalui `main/app/api/files/route.ts` (`POST`, multipart) dengan pipeline `ingestGenericFile`/`ingestUploadService`:

- hanya `.csv` dan `.xlsx`; validasi ekstensi, nama file, sniff magic bytes, parsing;
- batas ukuran `MAX_UPLOAD_BYTES` 5 MB dan batas baris file 5.000;
- penyimpanan file ke storage workspace, SHA-256, deduplikasi per workspace, dan metadata `files`;
- parser/spreadsheet sudah tersedia di `main/lib/analysis` (`sniffFileBuffer`, `parseSpreadsheetBuffer`, `profileColumns`, `sanitizeFileName`).

Tahap interaksi memperluas pipeline ini, bukan membuat parser baru yang terpisah.

### 6.2 `file_input` dan upload user

- `file_input` adalah input bertipe `file`; user memilih file lalu upload lewat endpoint user. Nilai input menyimpan referensi file tervalidasi, bukan isi file.
- Upload tetap user-only; agent tidak bisa mengunggah file atas nama user.
- File yang sudah diunggah dapat dipakai tool `import_tabular_file` mode `preview` (read-only) atau `commit` ke dataset **baru/versi baru** `raw`/`derived` sesuai 02.
- File yang diunggah tidak otomatis menulis baris ke dataset record.

### 6.3 Alur import ke tabel record (user-only)

Jika form memiliki `dataset_feed` dari `file_input` ke tabel record:

1. **Upload** file CSV/XLSX oleh user (reuse pipeline §6.1).
2. **Preview** — server membaca file, memvalidasi header/tipe/ukuran, dan menampilkan sampel baris serta mapping usulan ke kolom record. Preview tidak menulis record; kesalahan mapping/tipe ditampilkan sebelum commit.
3. **Konfirmasi user** — user memilih/menyetujui mapping final (mapping default dapat disiapkan via `configure_record_flow`; perubahan mapping oleh user dilakukan di UI dan divalidasi server).
4. **Commit import** — aksi user `import_records` (endpoint user, payload `formId`/`feedLinkId`/`fileId`/`mapping`/`idempotencyKey`) menjalankan transaksi: validasi ulang file + mapping + seluruh baris, insert ke `dataset_rows` dengan `row_index` berurutan di bawah lock, perbarui `rowCount`, simpan ringkasan import + audit, dan kembalikan error per baris jika ada.
5. Jika ada baris invalid, default P0: **tolak seluruh import** (atomic) dan tampilkan daftar error; mode parsial hanya boleh ditambahkan setelah keputusan produk yang jelas.

Aturan keamanan import:

- Hanya CSV/XLSX; ekstensi lain (termasuk `.xls` lama, `.numbers`, PDF, gambar) ditolak dengan `UNSUPPORTED_FILE_TYPE` atau pesan jelas—tidak ada parsing paksa.
- Tidak mengeksekusi formula/macro; nilai sel dibaca sebagai data. String yang diawali karakter formula (`=`, `+`, `-`, `@`) tidak boleh dieksekusi; bila nanti ada ekspor, lakukan escaping.
- Transforms whitelist deterministik (misalnya trim, parse number, parse date ISO, enum map); tidak ada regex/JS buatan AI.
- Batas jumlah baris/kolom/panjang sel, ukuran file, dan waktu parsing; tolak file yang melebihi batas dengan error, bukan memotong diam-diam.
- File harus milik workspace/thread yang berwenang; jangan pernah membaca path dari input client.
- File/import tidak menimpa dataset lama; default membuat versi baru atau append ke dataset record yang ditargetkan oleh feed sesuai kebijakan transaksi.
- AI tidak dapat memanggil `submit_form`/`import_records`; tool `import_tabular_file` hanya untuk dataset baru/versi baru dan tidak menulis record user.

## 7. Perubahan skema, migrasi, dan RLS

Usulan urutan migrasi (satu migrasi per perubahan logis; nama final mengikuti `drizzle-kit generate`, folder `main/drizzle/`):

| Perubahan | Ringkasan | Kompatibilitas |
|---|---|---|
| `canvas_components.input_value` | Longgarkan constraint untuk boolean/objek file tervalidasi; validasi utama di service | Nilai lama number/string tetap sah |
| `canvas_components_type_check` | Tambah tipe komponen baru sesuai 01 | Tipe lama tetap |
| `canvas_links` | Tambah `relation_kind` (default `value`) + `config`; check nilai; indeks pendukung bila perlu | Link lama otomatis `value`; constraint unik lama tetap |
| `datasets` | `kind` menerima `records` | Dataset `raw`/`derived` tidak berubah |
| `canvas_forms`, `canvas_form_inputs` | Tabel form dan keanggotaan input; unique/FK sesuai §5.1 | Tabel baru, tidak ada backfill |
| `canvas_form_submissions` | Idempotensi dan hasil submission; unique key + FK | Tabel baru |
| RLS | Enable RLS + policy workspace/actor untuk tabel baru; pastikan service memakai jalur yang tunduk RLS | Mengikuti pola policy `0002`/`0004`/`0006` |

Ketentuan migrasi:

- Jangan menghapus/mengubah constraint lama tanpa migrasi eksplisit dan test; ubah dalam langkah expand-contract bila perlu.
- Jalankan `npm run db:generate`, tinjau SQL, `npm run db:migrate`, dan `npm run db:check` di lingkungan DB yang sesuai.
- Test RLS harus membuktikan user workspace lain tidak dapat membaca/menulis form, submission, record dataset, link, atau file.
- Rollback: perubahan schema additive diutamakan; data form/submission tidak dihapus oleh rollback aplikasi. Jangan menghapus kolom berisi data tanpa rencana migrasi data.

## 8. Invariant keamanan dan audit

- **Pemisahan jalur AI vs user:** tool agent tidak pernah masuk daftar aksi submit/import record; endpoint user memakai `requireUser`, `checkSameOrigin`, `resolveAccountContext`, RLS, dan validasi Zod.
- **Transaksi atomik:** submission/import memakai `lockWorkspace`/transaksi DB; gagal satu target = gagal semua; idempotensi mencegah duplikasi retry.
- **Validasi server penuh:** jangan percaya ID target, tipe nilai, mapping, atau metadata file dari client.
- **Audit:** catat aktor user, form/link/dataset, jumlah baris, file ID, waktu, hasil; jangan mencatat isi record sensitif ke log umum.
- **Batas sumber daya:** ukuran payload, panjang string, jumlah field/target/form, jumlah baris, ukuran file, ukuran response snapshot.
- **Tidak ada eksekusi kode/HTML/formula** dari input, mapping, atau file.
- **Aksesibilitas:** label/error/keyboard tetap berfungsi tanpa bergantung appearance; jangan jadikan warna satu-satunya penanda status.

## 9. Acceptance checklist tahap interaksi

### P0 — fondasi interaksi

- `[ ]` Manifest katalog mendeklarasikan port bertipe untuk komponen yang terlibat; port tak dikenal/shape salah ditolak.
- `[ ]` `canvas_links` mendukung `relation_kind` dan `config` dengan default aman; link lama berperilaku sama.
- `[ ]` `value` link tervalidasi DAG, shape, dan read-only guard pada input target; propagasi chained bekerja di test.
- `[ ]` Input bertipe text/number/date/checkbox/select/file tervalidasi server dan tersedia di UI dengan aksesibilitas dasar.
- `[ ]` Dataset `kind:"records"` dapat dibuat dengan schema; AI tidak dapat menulis barisnya.
- `[ ]` Form + keanggotaan input + binding `record_field` dapat dikonfigurasi lewat `configure_record_flow` secara atomik.
- `[ ]` `submit_form` user menulis ke semua target dalam satu transaksi, idempoten, tervalidasi, teraudit, dan menghormati RLS.
- `[ ]` Tabel record menampilkan data baru dengan state loading/empty/error; tidak ada kebocoran lintas workspace.
- `[ ]` Semua komponen visual interaksi (input bertipe, form, tombol submit, tabel record) tampil di `/showcase` dengan fixture/mock lokal untuk state default, error, pending, sukses, dan read-only; tidak menulis data nyata (lihat 05).
- `[ ]` Tidak ada tool agent untuk submit, mengisi nilai input, atau menulis record user.

### P0/P1 — import dan lanjutan

- `[ ]` File input hanya menerima CSV/XLSX tervalidasi lewat upload user; format lain ditolak jelas.
- `[ ]` Preview import tidak menulis apa pun; commit user atomik dengan error per baris dan batas sumber daya.
- `[ ]` `import_tabular_file` agent hanya bekerja pada file milik workspace dan hanya membuat dataset/versi baru non-record (atau mengikuti approval).
- `[ ]` File input, dropzone upload, dan dialog preview/mapping/error import tampil di `/showcase` dengan file/mock lokal, termasuk penolakan format tidak didukung (`05-SHOWCASE-KOMPONEN.md`).
- `[ ]` Keputusan koreksi/hapus/undo dan perluasan multi-input disepakati sebelum implementasinya dimulai.
- `[ ]` Test baru mencakup schema/validasi, resolver DAG, submit/idempotensi/rollback, RLS, import, dan guard tool.
- `[ ]` Verifikasi penuh lulus: `npx tsc --noEmit`, `npm run lint`, `npm run test`, `npm run build`, serta migrasi/`db:check` sesuai lingkungan; `/showcase`/`/workspace` diperiksa manual.

## 10. Addendum implementasi — 27 Des 2026 (branch `useTool`)

- **Snapshot & DTO form:** `WorkspaceData.canvasForms` dihidrasi dari `canvas_forms`/`canvas_form_inputs` di `lib/db/repositories/workspaces.ts` (ikut scope thread/canvas); `buildWorkspaceSnapshot` memetakan `forms` ke `WorkspaceSnapshotData.forms` (`CanvasFormDto` dengan input terurut) sehingga tabel/chart record ikut ter-resolve dari snapshot yang sama.
- **UI form produksi:** `components/ai/widgets/RecordFormWidget.tsx` merender form record dari komponen `input_field` (text/number/date/checkbox/select/file), field read-only linked, validasi wajib/rentang di klien, error per field dari server (`details.fieldErrors`), state pending/sukses/gagal/loading/read-only, serta upload CSV/XLSX lewat handler yang sudah ada.
- **Aksi user:** `WorkspaceContext.submitForm` mengirim `POST /api/workspace` `action: "submit_form"` dengan UUID idempotency key, mempertahankan `code`/`details` error terstruktur, dan mengganti snapshot dari response `{...snapshot, submission}`. `MultiFrameBoard` merender form di dalam frame, menyembunyikan `input_field` anggota form dari grid standalone, dan tabel/chart di frame otomatis memakai snapshot baru.
- **Showcase:** demo `RecordFormWidget` memakai renderer produksi + fixture deterministik + callback mock lokal untuk default, error per field, pending, sukses, gagal, loading, read-only, dan error muat.

Checklist addendum:

- `[x]` Form produksi + `submitForm` + hidrasi snapshot forms tersedia dan lolos `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`.
- `[x]` Test DTO form workspace dan snapshot/prompt form lulus (`lib/__tests__/interaction-hardening.test.ts`).
- `[ ]` QA manual browser `/showcase` + `/workspace` dan submit ke database nyata (menunggu sesi DB/lingkungan uji; belum diklaim lulus).
