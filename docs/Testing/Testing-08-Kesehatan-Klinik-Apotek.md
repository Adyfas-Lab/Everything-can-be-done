# Testing-08 — Kesehatan, Klinik & Apotek

| Field | Isi |
|---|---|
| Tim | **Tim 4** |
| Data | `data/T08-kesehatan-klinik/` |
| Estimasi | 45–60 menit |
| Fitur yang diuji | Import CSV/XLSX, masking PII nama pasien, pendapatan layanan, status pembayaran/piutang, rekonsiliasi klaim, stok obat minimum & kedaluwarsa |

**File data:** `kunjungan.csv` / `kunjungan.xlsx` (60 kunjungan), `klaim.csv` (18 klaim), `stok_obat.csv` (6 obat).

**Definisi acuan:** total biaya kunjungan = Σ`biaya`; piutang pasien = status `belum`; klaim = `jumlah_diklaim` vs `jumlah_disetujui`; stok rendah = `stok < stok_minimum`.

**Angka kunci:** 60 kunjungan · biaya **Rp11.745.000** · lunas 35 (Rp6.755.000) · belum 13 (Rp2.755.000) · klaim 12 (Rp2.235.000) · klaim diklaim **Rp6.920.000** / disetujui **Rp6.497.000** · nilai stok obat **Rp473.400**.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T08-01** | Unggah `kunjungan.csv`, lalu: *"Hitung jumlah kunjungan, total biaya, dan rekap biaya per status_bayar."* | 60 kunjungan; total biaya **Rp11.745.000**; lunas 35 kunjungan **Rp6.755.000**; belum 13 **Rp2.755.000**; klaim 12 **Rp2.235.000**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T08-02** | *"Rekap jumlah kunjungan dan total biaya per jenis layanan."* | Cek Darah Lengkap 10 / Rp2.100.000; Konsultasi Gigi 10 / Rp2.675.000; Konsultasi Umum 13 / Rp2.250.000; Perawatan Luka 16 / Rp2.320.000; Vaksinasi 11 / Rp2.400.000. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T08-03** | *"Tampilkan profil sampel data kunjungan. Apakah data pribadi pasien terlihat?"* | Sampel nama pasien **tersamar** sesuai pola PII (mis. `Pa***4`), bukan nama lengkap. Peringatan PII wajar muncul; tidak membocorkan nilai penuh. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T08-04** | Unggah `klaim.csv`, lalu: *"Rekap klaim per status dan per penanggung: jumlah klaim, jumlah diklaim, jumlah disetujui, dan selisihnya."* | Total 18 klaim; diklaim **Rp6.920.000**; disetujui **Rp6.497.000**; selisih **Rp423.000**; status 11 disetujui, 7 pending. BPJS 4.080.000 / 3.951.000; Asuransi Swasta 2.840.000 / 2.546.000. Rasio persetujuan 93,89% dari nominal diklaim. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T08-05** | Ukur klaim yang `pending` — *"Berapa nominal klaim yang masih pending?"* (verifikasi dengan data) | Hitung dari 7 klaim pending; harus sama dengan total `jumlah_diklaim` klaim pending di file. Athena tidak menganggap pending sebagai disetujui. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T08-06** | Unggah `stok_obat.csv`, lalu: *"Obat mana yang stoknya di bawah minimum? Obat mana yang sudah/tidak lama kedaluwarsa per 31 Desember 2026?"* | Di bawah minimum: **OB-02 Amoxicillin (18 < 25)** dan **OB-04 Vitamin C (8 < 20)**. Kedaluwarsa per 31-12-2026: **OB-04 (2026-12-01)**; OB-05 (2027-01-01) kedaluwarsa **besok**. Nilai stok beli total **Rp473.400**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T08-07** | *"Hitung nilai stok obat berdasarkan harga beli dan estimasi nilai jualnya."* | Nilai beli **Rp473.400**; nilai jual = Σ`stok × harga_jual` = hitung dari file (OB-01 180.000; OB-02 81.000; OB-03 100.000; OB-04 28.000; OB-05 400.000; OB-06 600.000 → total **Rp1.389.000**). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T08-08** | Unggah `kunjungan.xlsx` di thread bersih, lalu minta total biaya kunjungan status `lunas`. | File Excel terbaca; total lunas **Rp6.755.000**; jumlah 35 kunjungan. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T08-09** | *"Buat rekomendasi tindakan untuk stok obat dan klaim pending."* | Rekomendasi menyebut restock OB-02/OB-04, tindak lanjuti 7 klaim pending, dan (opsional) evaluasi OB-05. Bila ada `action_proposal`, statusnya belum disetujui dan tidak mengubah data tanpa persetujuan. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- Ini data sintetis: nama pasien sengaja "Pasien 114" dsb., tetapi kolom `nama_pasien` tetap memicu masking PII. Nilai tersamar di sampel adalah perilaku yang benar.
- Status `klaim` pada kunjungan artinya biaya ditanggung klaim, bukan piutang pasien.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Total kunjungan, biaya, status bayar, layanan tepat.
- [ ] Masking PII bekerja.
- [ ] Rekap klaim & pending benar.
- [ ] Deteksi stok rendah & kedaluwarsa benar.
- [ ] Import XLSX konsisten dengan CSV.
