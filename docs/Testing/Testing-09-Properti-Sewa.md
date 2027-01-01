# Testing-09 — Properti & Sewa

| Field | Isi |
|---|---|
| Tim | **Tim 1** |
| Data | `data/T09-properti-sewa/` |
| Estimasi | 45 menit |
| Fitur yang diuji | Import 3 file, okupansi unit & nilai sewa, rekap pembayaran (lunas/belum/telat), piutang, biaya properti, laba bersih per properti |

**File data:** `unit_sewa.csv` (8 unit), `pembayaran_sewa.csv` (18 baris, Jan–Mar 2026), `biaya_properti.csv` (9 baris = 3 properti × 3 bulan).

**Definisi acuan:** okupansi unit = unit `terisi` ÷ total unit; potensi sewa = Σ`harga_sewa_bulanan` semua unit; tersewa = Σ`harga_sewa_bulanan` unit terisi; biaya properti per bulan = `listrik_air + perbaikan + kebersihan`; selisih kas = pembayaran `lunas` − biaya.

**Angka kunci:** 8 unit · 6 terisi (75%) · potensi **Rp27.800.000/bulan** · tersewa **Rp21.400.000/bulan** · pembayaran total **Rp64.200.000** · lunas **Rp57.800.000** · biaya **Rp6.820.000** · selisih **Rp50.980.000**.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T09-01** | Unggah `unit_sewa.csv`, lalu: *"Hitung jumlah unit, unit terisi/kosong, okupansi, potensi sewa bulanan, dan nilai sewa unit terisi."* | 8 unit; terisi 6; kosong 2 (**U-04**, **U-06**); okupansi **75%**; potensi **Rp27.800.000**; tersewa **Rp21.400.000** (76,98% nilai potensi). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T09-02** | *"Rekap per properti: jumlah unit, terisi, kosong, potensi sewa, tersewa."* | Kos Melati 4 unit (3 terisi, 1 kosong; potensi Rp6,8 Jt; tersewa Rp4,9 Jt); Rumah Cempaka 2 unit (1 terisi, 1 kosong; potensi Rp9 Jt; tersewa Rp4,5 Jt); Ruko Kenanga 2 unit (2 terisi; potensi Rp12 Jt; tersewa Rp12 Jt). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T09-03** | Unggah `pembayaran_sewa.csv`, lalu: *"Rekap jumlah baris dan nominal pembayaran per status. Berapa total yang belum masuk?"* | Lunas 16 baris **Rp57.800.000**; belum 1 baris **Rp1.900.000** (U-03 Maret); telat 1 baris **Rp4.500.000** (U-05 Februari); total **Rp64.200.000**; belum masuk **Rp6.400.000**; rasio tertagih **90,03%**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T09-04** | *"Berapa pembayaran lunas per bulan? Bandingkan dengan nilai sewa unit terisi Rp21.400.000."* | Jan **Rp21.400.000**; Feb **Rp16.900.000**; Mar **Rp19.500.000**; total Rp57.800.000. Kekurangan Feb Rp4,5 Jt (U-05 telat) dan Mar Rp1,9 Jt (U-03 belum). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T09-05** | Unggah `biaya_properti.csv`, lalu: *"Hitung total biaya properti per properti dan per bulan."* | Total **Rp6.820.000**; Kos Melati Rp2.230.000; Rumah Cempaka Rp1.540.000; Ruko Kenanga Rp3.050.000; per bulan: Jan Rp2.170.000; Feb Rp2.370.000; Mar Rp2.280.000 (total Rp6.820.000). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T09-06** | *"Hitung selisih pembayaran lunas dikurangi biaya properti, total dan per properti."* | Total **Rp50.980.000**. Kos Melati Rp10.570.000 (12,8 Jt − 2,23 Jt); Rumah Cempaka Rp7.460.000 (9 Jt − 1,54 Jt); Ruko Kenanga Rp32.950.000 (36 Jt − 3,05 Jt). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T09-07** | *"Buat grafik pendapatan sewa bulanan (lunas) dan biaya properti bulanan."* | Grafik muncul; angka konsisten dengan T09-04 & T09-05. Athena tidak menjumlahkan unit kosong sebagai pendapatan. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T09-08** | *"Siapa penyewa/unit yang perlu ditagih? Buat rekomendasi."* | Menyebut **U-03** (Maret, Rp1.900.000, belum) dan **U-05** (Februari, Rp4.500.000, telat); U-04 & U-06 kosong berpotensi pendapatan tambahan Rp6.400.000/bulan. Bila ada proposal, status belum disetujui. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- `unit_sewa.csv` hanya master unit; `pembayaran_sewa.csv` hanya berisi unit terisi (6 unit × 3 bulan = 18 baris). Unit kosong tidak punya tagihan.
- Biaya properti adalah biaya **bulanan** per properti (9 baris = 3 properti × 3 bulan); jangan menjumlahkan unit.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Okupansi & nilai sewa tepat.
- [ ] Rekap pembayaran/bulan & piutang tepat.
- [ ] Biaya per properti & selisih kas tepat.
- [ ] Rekomendasi penagihan/unit kosong berbasis angka.
