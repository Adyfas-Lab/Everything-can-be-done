# Testing-13 — Import & Kualitas Data (Lintas Bisnis)

| Field | Isi |
|---|---|
| Tim | **Tim 1** |
| Data | `data/edge-cases/` + `data/README.md` |
| Estimasi | 60 menit |
| Fitur yang diuji | Upload CSV/XLSX, batas 5 MB & 5.000 baris, dedup SHA-256, dedup baris, format angka Indonesia, PII masking, harga ambigu, validasi sel kosong/negatif, file tidak didukung/rusak |

**File data:** `penjualan.csv`, `penjualan.xlsx`, `angka-format-indonesia.csv`, `duplikat.csv`, `kolom-kosong-dan-negatif.csv`, `pii-pembeli.csv`, `harga-ambigu.csv`, `terlalu-besar-5001-baris.csv`, `terlalu-besar-lebih-5mb.csv`, `bukan-tabel.txt`, `rusak.xlsx`.

**Aturan platform yang diuji:** maks **5 MB** (`FILE_TOO_LARGE`, HTTP 413); maks **5.000 baris data** (`FILE_TOO_MANY_ROWS`, 400); hanya `.csv`/`.xlsx` (`INVALID_FILE`, 400); file duplikat di workspace sama → `FILE_DUPLICATE` (409); file memang tidak boleh tersimpan sebagian saat gagal.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T13-01** | Unggah `penjualan.csv` (110 baris) dari workspace kosong. | Upload sukses; file muncul di daftar file; metadata (nama, ukuran, baris) wajar; tidak ada error. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T13-02** | Unggah `penjualan.xlsx` di workspace/thread bersih. | Upload sukses; baris terbaca **110**; minta total pendapatan selesai = **Rp4.640.700**; tidak ada perbedaan dengan CSV. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T13-03** | Unggah `penjualan.csv` **dua kali** di workspace yang sama. | Upload kedua ditolak dengan error jelas (file duplikat, HTTP 409 / kode `FILE_DUPLICATE`); tidak ada data ganda di daftar file. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T13-04** | Unggah `duplikat.csv`, lalu: *"Berapa baris unik setelah duplikat persis dibuang? Tampilkan daftar order_id unik."* | Total mentah 12 baris; **8 baris unik** (ORD-D01…ORD-D08); 4 duplikat terdeteksi/dibuang atau dilaporkan. Total pendapatan unik tidak menghitung duplikat. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T13-05** | Unggah `angka-format-indonesia.csv`, lalu minta profil/sampel serta hitung total pendapatan dari baris valid. | File BOM + delimiter `;` terbaca. Tanggal `05/01/2026` → 2026-01-05. Nilai: `Rp75.000` → 75000; `Rp18.500,50` → 18500,5; `1.234,56` → 1234,56; `(5.000)` → −5000; `Rp 30.000` → 30000; `12,000.50` → 12000,5. Baris harga negatif (−5000) ditolak/ditandai, tidak merusak total bersih baris valid. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T13-06** | Unggah `kolom-kosong-dan-negatif.csv`, lalu: *"Profil kualitas data ini dan sebutkan baris yang tidak valid."* | Athena mendeteksi: tanggal kosong (baris 2), qty kosong (baris 2), produk kosong (baris 3), qty negatif (baris 4), harga negatif (baris 5), diskon 1,5 (baris 6), qty 0 (baris 7), harga 0 (baris 8). Tidak crash; baris tidak valid ditolak/ditandai; hanya baris valid yang masuk analisis. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T13-07** | Unggah `pii-pembeli.csv`, lalu minta profil/sampel data. | Nilai kolom PII di sampel **tersamar**: `pembeli` → `Bu***i` / `Si***i` / `An***i`; `hp` → `08***1` dst.; `email` → `bu***@contoh.test` dst.; `alamat` → `Jl***a` dst.; `resi` → `RE***1` dst. Teks lengkap tidak muncul di chat/sampel. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T13-08** | Unggah `harga-ambigu.csv`, lalu minta total pendapatan. | Athena mendeteksi lebih dari satu kolom harga (`harga`, `harga_jual`, `harga_beli`) dan **bertanya dulu** (`input_required`/kartu pertanyaan) kolom mana yang dipakai; belum menghitung dengan asumsi sendiri. Setelah dijawab `harga_jual`: pendapatan = 2×10.000 + 1×15.000 + 3×10.000 = **Rp65.000**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T13-09** | Unggah `terlalu-besar-5001-baris.csv`. | Ditolak: pesan jelas melebihi batas **5.000 baris** (kode `FILE_TOO_MANY_ROWS`); tidak ada file tersimpan/terdaftar; aplikasi tetap stabil. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T13-10** | Unggah `terlalu-besar-lebih-5mb.csv` (±5,39 MB). | Ditolak: pesan jelas melebihi batas **5 MB** (kode `FILE_TOO_LARGE`); tidak ada file tersimpan; tidak memproses baris. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T13-11** | Unggah `bukan-tabel.txt` dan `rusak.xlsx` (satu per satu). | Keduanya ditolak dengan pesan jelas (`INVALID_FILE` / format tidak didukung untuk .txt; signature bukan Excel untuk `rusak.xlsx`); tidak ada error mentah/stack trace di UI; tidak ada file tersimpan. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T13-12** | Unggah file `penjualan.csv` di thread A; buat thread B; minta salin snapshot dataset/copy dataset snapshot dari A ke B lalu analisis di B. | Bila fitur copy snapshot tersedia: data tersalin ke thread B, angka sama (**Rp4.640.700**), thread A tidak berubah. Bila agen tidak mengizinkan/tidak tersedia, catat **BLOCKED** dengan alasan (jangan paksa). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- `terlalu-besar-lebih-5mb.csv` sengaja > 5 MB; kalau browser/OS lambat saat memilih file, itu wajar.
- `angka-format-indonesia.csv` berisi baris dengan harga negatif `(5.000)` — jika sistem menolak seluruh file alih-alih baris, catat sebagai temuan perilaku (bukan langsung Kritis; cek pesannya jelas atau tidak).
- Baseline fixture lama `main/fixtures/retail_income.csv`, `service_invoices.csv`, `clinic_invoices.xlsx` boleh diunggah sebagai uji tambahan.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] CSV & XLSX valid terbaca, angka konsisten.
- [ ] Duplikat file (409) & duplikat baris ditangani.
- [ ] Format Indonesia/BOM/semicolon/angka negatif ditangani.
- [ ] PII tersamar; harga ambigu memicu pertanyaan.
- [ ] Batas 5.000 baris & 5 MB, file txt/rusak ditolak rapi tanpa data tersimpan.
