# 08 — Kontrak File, Storage, Parsing, dan Mapping

Dokumen ini mengatur penyimpanan file mentah di **Supabase Storage** dan metadata/baris hasil parsing di Postgres. Inti kontraknya: **bytes asli tidak pernah disimpan di Postgres**; yang disimpan hanya metadata file (`files`), mapping terkonfirmasi (`file_mappings`), dan baris kanonik (`sales_rows` / `income_rows`). Saat `petakan_kolom` dipanggil, file diunduh ulang dari Storage, diverifikasi, di-parse ulang dengan parser yang sama, lalu hasilnya ditulis dalam satu transaksi.

> **Status implementasi:** kode saat ini (`main/lib/analysis/files.ts`) menerima buffer langsung dan menyimpan `rawRows` di memori. Dokumen ini menggantikan bagian penyimpanan; parser, normalisasi angka, masking, deteksi ambiguitas, dan transformasi mapping **tetap** memakai logika yang sudah ada. Perubahan status file dari enum Inggris ke Indonesia (disamakan dengan DTO yang sudah ada) dicatat di §12.

---

## 1. Pembagian tanggung jawab data

| Data | Lokasi | Catatan |
|---|---|---|
| Bytes asli CSV/XLSX | Supabase Storage, bucket privat `business-files` | Tidak pernah masuk Postgres; tidak pernah dikirim ke LLM |
| Metadata file (nama, jenis, ukuran, sha256, header, profil kolom, sampel tersamar, status, jumlah duplikat/konflik) | tabel `files` | Profil & sampel bounding ≤ 5 kolom/contoh / 3 contoh per kolom (perilaku `profileColumns` & `maskSampleValue` yang ada) |
| Mapping kanonik → nama kolom sumber | tabel `file_mappings` (PK `file_id`) | Satu baris mapping aktif per file; percobaan mapping ulang meng-update baris ini |
| Baris penjualan/income kanonik | `sales_rows` / `income_rows` | Ditulis ulang seluruhnya untuk workspace saat mapping sukses |
| `rawRows` hasil parse | **tidak ada di DB/DTO** | Dibuat sementara di memori service saat upload (untuk profil) dan saat mapping (dari Storage) |

---

## 2. Bucket & path Storage

| Aspek | Kontrak |
|---|---|
| Nama bucket | `business-files` |
| Visibilitas | **Privat** (`public = false`). Tidak ada URL publik/objek publik |
| Akses | Hanya server melalui `SUPABASE_SERVICE_ROLE_KEY`; MVP tidak menerbitkan signed URL ke browser dan tidak memakai RLS Storage untuk klien |
| Path objek | `{workspace_id}/{file_id}/original.{csv\|xlsx}` — `workspace_id` & `file_id` UUID; ekstensi ditentukan dari ekstensi nama file yang sudah divalidasi |
| Panjang path | ≤ 200 karakter (UUID + ekstensi, aman) |
| Overwrite | `upsert: false`; path memuat `file_id` unik sehingga tidak menimpa |
| Batas ukuran objek | Bucket mengizinkan ≥ 5 MB; validasi 5 MB tetap di aplikasi (`5 * 1024 * 1024 = 5.242.880` byte) |
| Lifecycle | Tidak ada auto-delete di MVP. Objek yatim (tanpa baris `files`) dibersihkan manual sesuai runbook 10 |

**Kenapa `file_id` dibuat aplikasi sebelum insert?** Agar path Storage diketahui sebelum transaksi DB: upload byte → insert baris `files` → bila insert gagal, objek dapat dihapus (kompensasi). Pola ini menghindari baris DB yang menunjuk objek tidak ada.

Service Storage (`lib/db/services/fileStorage.ts`, server-only):

```ts
const BUCKET = "business-files";
uploadOriginal(objectPath, bytes, contentType)   // upsert: false
downloadOriginal(objectPath): Promise<Buffer>    // error bila objek hilang
removeObject(objectPath): Promise<void>          // kompensasi, error hanya di-log
```

Semua kegagalan jaringan Storage dipetakan ke `503 STORAGE_UNAVAILABLE` untuk HTTP (tidak membocorkan detail); saat dipanggil tool `petakan_kolom`, tool mengembalikan `{ ok:false, error }` (lihat §7).

---

## 3. Validasi upload (`POST /api/files`)

Urutan pemeriksaan dan kode error (envelope `04 §2`):

| # | Pemeriksaan | Gagal → |
|---|---|---|
| 1 | Sesi valid (`requireUser`), profil & workspace ada | `401 UNAUTHENTICATED`, `500`/`503` |
| 2 | `user_limits.is_active` | `403 ACCOUNT_INACTIVE` |
| 3 | Request `multipart/form-data`; field `file` adalah `File`; field `jenis` ∈ `penjualan\|income` | `400 VALIDATION_ERROR` |
| 4 | Body multipart total ≤ 6 MB (file ≤ 5 MB + overhead); file 0 byte | `413 FILE_TOO_LARGE` (file > 5 MB), `400 FILE_EMPTY` |
| 5 | Nama file disanitasi; ekstensi `.csv` atau `.xlsx` | `400 INVALID_FILE` |
| 6 | Sniff isi: `.xlsx` wajib diawali magic ZIP `50 4B 03 04`; `.csv` tidak boleh memuat byte NUL (`looksBinary`) | `400 INVALID_FILE` |
| 7 | Hitung `sha256` (hex 64); cek duplikat `(workspace_id, sha256)` | `409 FILE_DUPLICATE` |
| 8 | Parse sesuai §4 (minimal 2 kolom; minimal header + 1 baris data; maks 5.000 baris data) | `400 INVALID_FILE` atau `400 FILE_TOO_MANY_ROWS` |
| 9 | Profil kolom (`profileColumns`), sampel 5 baris pertama tersamar (`maskSampleValue`), deteksi kolom ambigu (`detectAmbiguousColumns`) | — |

Catatan validasi:
- **Sanitasi nama tampilan** (`sanitizeFileName`): ambil basename (buang `/` dan `\`), buang karakter kontrol, `trim`, ganti karakter non-printable dengan `_`, batas 180 karakter termasuk ekstensi; bila kosong → `file.<ext>`. Nama asli tidak dipakai untuk keputusan keamanan apa pun; ekstensi diambil setelah sanitasi, lowercase.
- **`mime_type` disimpan kanonik** berdasarkan ekstensi: `text/csv` atau `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`. MIME dari browser tidak dipercaya dan tidak disimpan.
- **`ukuran` = `buffer.length`** (byte aktual).
- **`row_count` = jumlah baris data hasil parse** (tidak termasuk header; baris kosong dilewati).
- **`headers`, `column_profile`, `masked_sample`** disimpan sebagai JSONB camelCase persis tipe `string[]`, `ColumnProfile[]`, `Array<Record<string,string>>`.
- **Tidak ada `rawRows`** yang dikembalikan API, disimpan di DB, atau ditulis ke log. `UploadedFileSummary` = `UploadedFileRecord` tanpa `rawRows`.
- **`workspaceId` di form diabaikan**; workspace selalu dari sesi (`04 §3.6`).
- Deteksi duplikat dilakukan **sebelum parse** agar bytes duplikat tidak di-parse ulang: urutan efektifnya adalah validasi sesi/ukuran/ekstensi/sniff, lalu hitung `sha256` & cek duplikat, lalu parse. Bila file duplikat sekaligus rusak isinya, error yang dikembalikan adalah `409 FILE_DUPLICATE` (bytes sama dengan file yang sudah pernah diterima). Bila duplikat: pesan `File ini sudah pernah diunggah sebagai "<nama>" (<id>).`
- Duplikat dicek lintas `jenis` dalam workspace yang sama: bytes identik tidak bisa diunggah dua kali meski untuk jenis berbeda. Untuk memakainya sebagai jenis lain, file lama harus dihapus (belum ada API hapus di MVP; lihat 12).

---

## 4. Kontrak parsing (dipertahankan dari `lib/analysis/files.ts`)

Parser `parseSpreadsheetBuffer(fileName, buffer)` tidak diubah perilakunya selain berada di service yang sama:

| Ekstensi | Perilaku |
|---|---|
| `.xlsx` | `ExcelJS.Workbook.xlsx.load(buffer)`; ambil worksheet **pertama**; `eachRow({ includeEmpty: false })`; setiap sel 1..`cellCount` dikonversi `cellToString` (Date → `YYYY-MM-DD` UTC dari sel; formula → `result`; richText → gabungan; sel kosong → `""`); baris yang semua selnya kosong dilewati |
| `.csv` | Decode UTF-8 (`buffer.toString("utf8")`), BOM dibuang (`bom: true`), delimiter `;` bila jumlah `;` di baris pertama > jumlah `,`, selain itu `,`; `csv-parse/sync` `columns:false, relax_column_count:true, skip_empty_lines:true, trim:true` |

Normalisasi matrix → header/rows:

1. Matrix minimal 2 baris (header + ≥1 data) → selain itu error "File harus berisi minimal 1 baris header dan 1 baris data."
2. Header: `trim()`; sel kosong → `Kolom_<index 1-based>`; nama duplikat diberi sufiks `_2`, `_3`, … (`Map<header, count>` — implementasi: `count === 0 ? h : `${h}_${count + 1}``).
3. Jumlah kolom header minimal 2 → selain itu error "File minimal harus memiliki 2 kolom." Kelebihan sel pada baris data diabaikan (kolom di luar header); sel yang kurang diisi `""`.
4. Jumlah baris data > `MAX_UPLOAD_ROWS` (5.000) → error batas baris → API `400 FILE_TOO_MANY_ROWS`.
5. Setiap baris menjadi objek `{ [header]: value.trim() }`.

Nilai angka tidak diparse saat upload; parsing angka & transformasi hanya terjadi saat mapping.

---

## 5. Alur upload & kompensasi

```mermaid
sequenceDiagram
    participant U as Browser
    participant API as POST /api/files
    participant S as fileService
    participant ST as Supabase Storage
    participant DB as Postgres

    U->>API: multipart file + jenis
    API->>S: ingestUpload(input, ctx)
    S->>S: validasi (sesi, aktif, ukuran, ekstensi, sniff) + hitung sha256
    S->>DB: select files by (workspace_id, sha256)
    alt duplikat
        S-->>API: 409 FILE_DUPLICATE
    else baru
        S->>S: parseSpreadsheetBuffer, profileColumns, masked sample, detectAmbiguousColumns
        S->>ST: upload original.{ext} (path = ws/fileId/...)
        S->>DB: INSERT INTO files (...) RETURNING *
        alt insert gagal (termasuk balapan unique sha256)
            S->>ST: removeObject(path)  (best-effort)
            S-->>API: 409 FILE_DUPLICATE / 503 DB_UNAVAILABLE
        else sukses
            S-->>API: 201 { file, kolomAmbigu }
        end
    end
```

Ketentuan:
- `file_id` dibuat di service (`crypto.randomUUID()`), dikirim eksplisit ke insert.
- Bila upload Storage gagal → tidak ada baris DB yang dibuat → `503 STORAGE_UNAVAILABLE`.
- Bila insert DB gagal setelah upload sukses → `removeObject(path)` dicoba; bila kompensasi juga gagal, path dicatat di log `STORAGE_ORPHAN` (dibersihkan via runbook 10) dan klien tetap menerima error DB (`503 DB_UNAVAILABLE` untuk kegagalan koneksi/timeout; `409 FILE_DUPLICATE` untuk unique violation sha256).
- Balapan dua upload identik: keduanya lolos pre-check, satu insert sukses; yang kalah kena unique violation `(workspace_id, sha256)` → hapus objeknya sendiri (path memuat `file_id` masing-masing) → `409 FILE_DUPLICATE`. Tidak ada objek yatim.
- Upload tidak memutasi baris/produk/dataset/aksi yang ada.
- Insert `files` boleh satu statement autocommit (tidak perlu lock workspace); `uploaded_by` = `ctx.userId`.

Response `201`:

```json
{
  "file": {
    "id": "uuid", "jenis": "penjualan", "nama": "Penjualan Toko.csv",
    "mime": "text/csv", "ukuran": 20481, "sha256": "<64 hex>", "rowCount": 120,
    "headers": ["Order ID", "Produk", "Qty", "Harga Satuan"],
    "kolomProfil": [{ "nama": "Order ID", "tipe": "teks", "kosongPersen": 0, "contohTersamar": ["INV-1"] }],
    "sampleTersamar": [{ "Order ID": "INV-1", "Produk": "Kaos Polos", "Qty": "2", "Harga Satuan": "75.000" }],
    "status": "terunggah",
    "uploadedAt": "ISO"
  },
  "kolomAmbigu": [
    { "field": "harga_satuan", "kandidat": ["Harga Awal", "Harga Diskon"], "alasan": "Ditemukan 2 kolom harga ..." }
  ]
}
```

`GET /api/files` mengembalikan `{ files: UploadedFileSummary[] }` terurut `uploadedAt desc`, tanpa `rawRows`, hanya file milik workspace sesi.

---

## 6. Mapping kolom (`petakan_kolom`)

Mapping dilakukan agen melalui tool `petakan_kolom` (bukan endpoint HTTP). Handler tool lama membangun objek `mapping` dari argumen (`order_id`, `produk`, `qty`, `harga_satuan`, `tanggal`, `status`, `jumlah_bersih`, `potongan_total`, `tanggal_cair`) dan memanggil service baru dengan `ctx` + `konfirmasi_pengguna`.

### 6.1 Skema field kanonik

| `jenis` | Wajib | Opsional |
|---|---|---|
| `penjualan` | `order_id`, `produk`, `qty`, `harga_satuan` | `tanggal`, `status` |
| `income` | `order_id`, `jumlah_bersih` | `potongan_total`, `tanggal_cair` |

Validasi mapping (sebelum transaksi; gagal = `FILE_INVALID_MAPPING`, tool `{ok:false,error}`):

1. Semua field wajib terisi string non-kosong → `Kolom wajib "<field>" belum dipetakan.`
2. Hanya field yang termasuk jenis ini yang diizinkan. Field jenis lain → `Kolom "<field>" bukan bagian dari mapping <jenis>.`
3. Setiap nama kolom sumber ada di `files.headers` → `Kolom sumber "<src>" untuk "<field>" tidak ada di header file.`
4. Tidak ada dua field memakai nama kolom sumber yang sama → `Kolom sumber "<src>" tidak boleh dipetakan ke dua kolom baku sekaligus.`
5. Kolom harga ambigu (`detectAmbiguousColumns` dari metadata file, jenis `penjualan`): bila ada dan `konfirmasi_pengguna !== true` → `{ ok:false, error: "Kolom harga ambigu (...). Wajib konfirmasi ...", ambiguous:[...] }`. Bila `konfirmasi_pengguna=true` → lanjut (nilai kolom yang dipilih adalah `mapping.harga_satuan`).

### 6.2 Ambil ulang bytes & verifikasi

1. `files.findById(db, workspaceId, fileId)` → tidak ada/bukan milik workspace: `{ ok:false, error: "File \"<id>\" tidak ditemukan di workspace." }`.
2. `downloadOriginal(files.storage_path)` dari Storage:
   - objek hilang/gagal → `{ ok:false, error: "File \"<id>\" tidak dapat dibaca ulang dari Storage." }` + log `STORAGE_READ_FAILED`; **tidak ada perubahan DB**.
3. Verifikasi: `buffer.length === files.size_bytes` dan `sha256(buffer) === files.sha256`; bila mismatch → error sama di atas (`STORAGE_INTEGRITY_MISMATCH` di log), tanpa perubahan DB.
4. Parse ulang dengan `parseSpreadsheetBuffer(files.name, buffer)`; verifikasi `headers` identik dengan `files.headers` dan `rows.length === files.row_count`; bila tidak → error integritas yang sama.
5. Transformasi memakai parser yang sama (`parseIndonesianNumber`, `normalizeStatus`, `normalizeDate`, `maskSampleValue` tidak dipakai di sini); **seluruh perhitungan selesai di memori sebelum transaksi**. Regex PII, deteksi delimiter, dan batas 5.000 baris tetap sama.

### 6.3 Normalisasi baris

**Penjualan** — untuk tiap baris data index `i` (0-based, `source_row_index = i + 1`):

| Field | Aturan |
|---|---|
| `order_id`, `produk` | `trim(raw[mapping.<field>])`; wajib tidak kosong |
| `qty` | `parseIndonesianNumber(raw[mapping.qty])`; wajib angka; `qtyBulat = Math.round(qty)`; wajib `qtyBulat > 0` (perubahan validasi: dulu 0/negatif lolos) |
| `harga_satuan` | `parseIndonesianNumber`; wajib angka; `hargaBulat = Math.round(harga)`; wajib `hargaBulat >= 0` |
| `tanggal` | `normalizeDate(raw[mapping.tanggal])`; bila field/kosong → `jakartaDay()` (hari ini WIB); format didukung `YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YYYY`, `DD.MM.YYYY`, tanggal Excel sudah dikonversi parser; tanggal kalender tidak valid → baris invalid |
| `status` | `normalizeStatus` (lowercase: mengandung `batal`/`cancel`→`batal`; `retur`/`kembali`/`refund`→`retur`; `proses`/`kirim`/`pending`→`diproses`; selain itu `selesai`) |
| `row_hash` | `sha256(`${orderId}|${produk}|${qtyNum}|${hargaNum}|${tanggal}|${status}`).slice(0,16)` — persis formula lama (`qtyNum`/`hargaNum` angka hasil `parseIndonesianNumber` **sebelum** pembulatan) |
| `is_duplicate` / `excluded` | `row_hash` sudah terlihat → `true/true`; duplikat tetap disimpan (`sales_rows` menyimpan semua baris); `duplikatDihapus` = jumlah baris duplikat |
| `konflikBaris` | Untuk `(orderId, produk)` yang sudah muncul non-duplikat dengan `row_hash` berbeda → `+1` (baris tetap disimpan; pencatatan hanya informasional, sama seperti lama) |

Baris invalid menghentikan mapping: `{ ok:false, error: "Baris ke-<i+2> tidak valid (order_id, produk, qty, atau harga_satuan kosong/bukan angka)." }` (atau alasan tanggal/qty). Tidak ada transaksi yang dibuka saat baris invalid (seluruh validasi selesai dulu).

**Income** — untuk tiap baris data:

| Field | Aturan |
|---|---|
| `order_id` | `trim`, wajib tidak kosong |
| `jumlah_bersih` | `parseIndonesianNumber`, wajib angka → `Math.round` |
| `potongan_total` | Bila field dipetakan dan sel non-kosong: `parseIndonesianNumber` wajib angka; `Math.round`; wajib `>= 0`; sel kosong/field tidak dipetakan → `null` |
| `tanggal_cair` | `normalizeDate(...)`, fallback `jakartaDay()` |
| `row_hash` | `sha256(`${orderId}|${jumlahBersih}|${potonganTotal ?? ""}|${tanggalCair}`).slice(0,16)` (kolom baru DB; tidak dipakai engine) |
| Duplikat | `orderId` sudah terdaftar dan `jumlahBersih` sama → baris duplikat dibuang (`duplikatDihapus += 1`, tidak di-insert); `jumlahBersih` berbeda → `konflikBaris += 1`, **kedua baris disimpan** (kunci internal `${orderId}#${i}` seperti lama) |

`row_hash` income dihitung atas nilai **setelah** pembulatan (berbeda dari penjualan yang mengikuti kode lama). Semua nilai uang baris dibulatkan ke rupiah bulat pada boundary input ini (`Math.round`) dan ditulis ke `NUMERIC(14,2)` sebagai `<nilai>.00`; ini mempertahankan angka yang dihasilkan engine lama. Pemeriksaan wajib: nilai dalam rentang `NUMERIC(14,2)` (≤ 999.999.999.999,99); di luar itu baris invalid.

### 6.4 Transaksi tulis mapping

Semua langkah tulis dalam **satu transaksi** `db.transaction`, diawali `lockWorkspace(tx, workspaceId, userId)`. Setelah lock, baca ulang `files` & metadata di dalam tx (status bisa berubah oleh request lain):

```
tx:
  lockWorkspace(workspaceId, ownerId)                       // 404 WORKSPACE_NOT_FOUND bila bukan milik
  file = files.findById(tx, workspaceId, fileId) FOR UPDATE  // tidak ada → FILE_NOT_FOUND (tool: pesan file tidak ditemukan)
  // validasi semula (mapping) dijalankan ulang terhadap header terkini; tidak berubah sejak upload
  if jenis === 'penjualan':
      DELETE FROM sales_rows WHERE workspace_id = $ws
      INSERT sales_rows (workspace_id, file_id, source_row_index, order_id, product, qty, unit_price, sale_date, status, row_hash, is_duplicate, excluded) × N
      products.upsertFromSalesRows(tx, workspaceId, rows):
          urut baris; untuk tiap produk:
            belum ada → INSERT products(name, hpp=NULL, sale_price=round(unit_price))
            sudah ada → UPDATE sale_price = round(unit_price) (harga terakhir non-duplikat menang); hpp & previous_price tidak disentuh
      datasets.deactivateActive(tx, workspaceId, ['estimasi','rekonsiliasi','strategi_harga','ringkasan_eksekutif'])
      actions.cancelAllOpen(tx, workspaceId) → status 'dibatalkan', note 'Dibatalkan karena mapping ulang data penjualan.', updated_at now
      // approval_decisions & audit_logs TIDAK dihapus/diubah
  else: // income
      DELETE FROM income_rows WHERE workspace_id = $ws
      INSERT income_rows (workspace_id, file_id, source_row_index, order_id, net_amount, total_deduction, payout_date, is_refund=false, row_hash) × N
      datasets.deactivateActive(tx, workspaceId, ['rekonsiliasi','ringkasan_eksekutif'])
      // pending_actions / approval_decisions / audit_logs tidak disentuh
  UPDATE files SET status='terpetakan', duplicate_rows_removed=duplikat, conflict_rows=konflik,
                   confirmed_at=now(), updated_at=now()
  INSERT INTO file_mappings (file_id, workspace_id, mapping, confirmed_by, confirmed_at, created_at, updated_at)
  VALUES (...)
  ON CONFLICT (file_id) DO UPDATE SET mapping=EXCLUDED.mapping, confirmed_by=EXCLUDED.confirmed_by,
      confirmed_at=EXCLUDED.confirmed_at, updated_at=now()
commit
```

Aturan tambahan:
- **Semua baris workspace diganti**, bukan hanya baris milik file itu — mempertahankan perilaku `ws.salesRows = nextSales` / `ws.incomeRows = storedIncome` (satu file aktif per jenis secara efektif). Baris file lama (jika ada) terhapus; metadata file lama tetap di `files` dan mapping lamanya tetap di `file_mappings`.
- `source_row_index` = index baris data 1-based; memungkinkan `(file_id, source_row_index)` unik. Untuk income, baris duplikat yang dibuang tidak di-insert sehingga index tetap unik.
- `products.upsertFromSalesRows` hanya dari baris **non-duplikat** (duplikat tidak mengubah harga; sama seperti lama: `if (!isDuplicate) existingProd.hargaJual = ...`). Produk yang tidak ada di file tetap dipertahankan di master (tidak dihapus).
- `produkHppKosong` dihitung setelah upsert dari baris non-duplikat: nama produk unik (urutan kemunculan) yang `products.hpp IS NULL OR hpp < 0`. Untuk income selalu `[]`.
- `canvases` dan `canvas_widgets` **tidak diubah** oleh mapping. Widget tetap ada; `resolveCanvas` akan menampilkan sumber yang belum tersedia/kosong sampai analisis dijalankan lagi (sama seperti perilaku lama setelah `datasets={}`).
- Mapping ulang file yang sama diperbolehkan: menimpa mapping, mengganti seluruh baris, menonaktifkan dataset aktif lagi, membatalkan usulan terbuka (penjualan). Tidak ada efek ganda pada `file_mappings` (upsert).
- Semua validasi (parsing, transformasi, cek ambigu) dilakukan **sebelum** transaksi; transaksi tidak menahan lock selama parsing.
- Error DB saat transaksi → rollback penuh; tool mengembalikan error generik atau `DB_UNAVAILABLE` ditangani graph (lihat 07).
- Konkurensi: `lockWorkspace` menyerialkan mapping dengan approval/analisis/template/upload seed. Service membaca data di dalam tx setelah lock, jadi tidak memakai snapshot basi.

Response tool sukses (`JSON.stringify` dari service):

```json
{
  "ok": true,
  "file": { "...UploadedFileSummary..." },
  "barisMasuk": 118,
  "duplikatDihapus": 2,
  "konflikBaris": 0,
  "produkHppKosong": ["Kaos Polos", "Topi"]
}
```

`barisMasuk`: penjualan = `jumlah baris di sales_rows - duplikatDihapus`; income = `jumlah baris di income_rows` (setelah duplikat dibuang) — sama seperti lama.

---

## 7. Kontrak error Storage/mapping untuk tool

Tool tidak memakai HTTP error; semua kegagalan dikembalikan sebagai JSON `{ ok:false, error, ... }` (graph melanjutkan penalaran agen):

| Kondisi | `error` | Field tambahan |
|---|---|---|
| `file_id` tidak ada/bukan workspace | `File "<id>" tidak ditemukan di workspace.` | — |
| Mapping tidak lengkap / kolom tidak ada / ganda / field salah jenis | pesan sesuai §6.1 | — |
| Harga ambigu belum dikonfirmasi | pesan lama + daftar kandidat | `ambiguous: AmbiguousColumnInfo[]` |
| Baris tidak valid | `Baris ke-N tidak valid (...)` | — |
| Objek Storage hilang / tidak bisa diunduh | `File "<id>" tidak dapat dibaca ulang dari Storage.` | — |
| sha256/ukuran/header/row_count tidak cocok setelah unduh | pesan sama seperti di atas; log `STORAGE_INTEGRITY_MISMATCH` | — |
| Gagal DB | tool error generik (graph memetakan ke `DB_UNAVAILABLE` / `AGENT_RUN_ERROR` sesuai 07) | — |

`periksaTool` (guard) memvalidasi `file_id` milik workspace & format UUID sebelum handler dipanggil; lihat 05 §6.11 dan 07.

---

## 8. Perubahan `WorkspaceData` & hidrasi file

- `WorkspaceData.files` bertipe `UploadedFileSummary[]` (tanpa `rawRows`). `UploadedFileRecord` hanya dipakai internal service upload/mapping (dengan `rawRows` sementara).
- Hidrasi file (05 §2.2): `files` order `uploaded_at desc` + `LEFT JOIN file_mappings`:
  - `id, jenis(kind→jenis), nama(name), mime(mime_type), ukuran(size_bytes), sha256, rowCount(row_count), headers, kolomProfil(column_profile), sampleTersamar(masked_sample), status (1:1 'terunggah'/'terpetakan'), mapping, duplikatDihapus(duplicate_rows_removed), konflikBaris(conflict_rows), uploadedAt(uploaded_at), confirmedAt(confirmed_at)`.
  - `duplikatDihapus` & `konflikBaris` dikirim hanya bila relevan (baris `file_mappings` ada / status terpetakan), mengikuti `UploadedFileSummary` opsional.
- `applyColumnMapping` lama dipecah: transformasi murni (menerima `rawRows`) tetap dapat ditest tanpa DB; service baru menangani Storage + transaksi.
- `detectAmbiguousColumns` tetap fungsi murni atas `{ jenis, headers, kolomProfil }`.

---

## 9. Batas & validasi angka

| Konstanta | Nilai | Sumber |
|---|---|---|
| `MAX_UPLOAD_BYTES` | `5 * 1024 * 1024` (5.242.880) | `files.ts` |
| `MAX_UPLOAD_ROWS` | `5000` (baris data) | `files.ts` |
| Kolom header minimal | 2 | parser |
| Baris minimal | header + 1 data | parser |
| Panjang `order_id`/`produk`/nama produk | dibatasi 200 karakter (validasi mapping; DB `text`) | tambahan defensif |
| Rentang uang | `NUMERIC(14,2)` → maks 999.999.999.999,99 | DDL |
| Panjang `mapping` sumber | nama header dari file (maks 200 karakter per header) | defensif |

- Validasi `order_id`/`produk`/header > 200 karakter → baris/mapping invalid (`FILE_INVALID_MAPPING`), mencegah payload tak wajar.
- `PII_COLUMN_PATTERN` & `maskSampleValue` tidak diubah; sampel tersamar disimpan di `files.masked_sample` (5 baris, tiap nilai dimasking) dan boleh dikirim ke LLM melalui `baca_file`.
- File asli **tidak** pernah dikirim ke LLM; LLM hanya menerima metadata, profil kolom, sampel tersamar, dan argumen tool.

---

## 10. Retensi data

- File tidak memiliki endpoint hapus di MVP. Penghapusan objek dilakukan manual (runbook 10) hanya untuk pembersihan insiden/orphan atau permintaan penghapusan data; menghapus baris `files` akan meng-cascade `file_mappings` dan baris `sales_rows`/`income_rows`, sedangkan `audit_logs`/`approval_decisions` tetap (append-only). Untuk workspace yang memiliki audit, `workspaces` tidak bisa di-hard-delete (`audit_logs.workspace_id ON DELETE RESTRICT`).
- Tidak ada retensi otomatis file/baris. Backup mengikuti kebijakan Supabase project (lihat 10).
- Objek Storage yatim (tidak ada baris `files` dengan `storage_path` sama) dapat dihapus manual setelah verifikasi; tidak ada job otomatis di MVP.

---

## 11. Test wajib

Semua test integrasi memakai Supabase lokal/test project (bucket privat + Postgres) atau double Storage in-memory yang meniru error; parser diuji unit murni.

1. **Upload valid CSV & XLSX:** baris & header sama dengan perilaku lama; `201`; DB `files` benar; objek ada di `business-files/{ws}/{id}/original.csv|xlsx`; `rawRows` tidak ada di response/DB.
2. **Validasi ukuran:** 0 byte → `400 FILE_EMPTY`; > 5 MB → `413 FILE_TOO_LARGE` (bukan 400); tidak ada objek Storage/simpan DB.
3. **Baris > 5.000** → `400 FILE_TOO_MANY_ROWS`; header < 2 kolom / tanpa data → `400 INVALID_FILE`.
4. **Ekstensi/isi:** `.txt`/`.xlsx` bukan zip/CSV ber-NUL → `400 INVALID_FILE`; nama file `../../x.csv` disanitasi `x.csv`.
5. **Duplikat:** upload bytes sama dua kali (jenis sama atau beda) → `409 FILE_DUPLICATE`, hanya satu objek Storage dan satu baris DB.
6. **Kompensasi DB gagal:** Storage sukses, insert DB gagal → objek dihapus, tidak ada baris `files`; balapan sha256 → yang kalah menghapus objeknya.
7. **Kompensasi Storage gagal:** log `STORAGE_ORPHAN` (tidak melempar 500 kedua); DB tetap konsisten.
8. **Mapping penjualan end-to-end:** unggah → `petakan_kolom` → baris di `sales_rows` (termasuk duplikat bertanda), produk ter-upsert (harga terakhir non-duplikat), `file_mappings` tersimpan, `files.status='terpetakan'`, `duplikatDihapus`/`konflikBaris` benar.
9. **Re-read dari Storage:** service mapping mengunduh ulang bytes; test double memastikan download dipanggil dan sha256 diverifikasi. Mengubah objek Storage (byte berbeda) → mapping gagal integritas, tidak ada perubahan DB.
10. **Angka Indonesia & validasi:** `"75.000"`, `"1.250,50"`, `"Rp 10.000"`, `"(5.000)"` → tertulis benar; qty `0`/negatif → baris invalid; harga negatif → invalid; `potongan_total` negatif → invalid.
11. **Tanggal:** `YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YYYY` → `DATE` benar; kosong → `jakartaDay()`; tanggal mustahil (31/02/2026) → baris invalid.
12. **Income duplicate vs conflict:** order sama + jumlah sama → 1 baris, `duplikatDihapus=1`; order sama + jumlah beda → 2 baris, `konflikBaris=1`.
13. **Ambiguitas harga:** file dengan 2 kolom harga → tanpa `konfirmasi_pengguna` → `{ok:false, ambiguous:[...]}`; dengan `true` → sukses.
14. **Field salah jenis/tidak lengkap:** mapping income memakai `produk` → error; penjualan tanpa `qty` → error; kolom sumber dipakai 2 field → error.
15. **Mapping mengganti data:** setelah ada dataset & usulan terbuka, mapping penjualan → dataset nonaktif (baris `datasets` lama tetap, `is_active=false`), usulan terbuka `dibatalkan`, approval_decisions/audit_logs lama tetap, baris penjualan lama terhapus. Mapping income → hanya `rekonsiliasi` & `ringkasan_eksekutif` nonaktif; usulan/approval tidak berubah.
16. **Mapping ulang file sama:** sukses; `file_mappings` tetap 1 baris (upsert); baris tidak dobel; versi dataset tidak dihapus.
17. **Konkurensi mapping vs approval:** dijalankan paralel; hasil akhir serial konsisten, tidak ada baris yatim/duplikat, tidak ada error 500.
18. **Kepemilikan:** user B mengakses `file_id` workspace A → tool error tidak ditemukan; `POST /api/files` tanpa sesi → 401; akun nonaktif → 403.
19. **Tool `baca_file`:** mengembalikan ringkasan tanpa `rawRows` + `kolomAmbigu`.
20. **Tidak bocor:** log tidak memuat isi baris/file; response/DB tidak memuat `rawRows`.
