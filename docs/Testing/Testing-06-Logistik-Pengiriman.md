# Testing-06 — Logistik & Pengiriman

| Field | Isi |
|---|---|
| Tim | **Tim 3** |
| Data | `data/T06-logistik-pengiriman/` |
| Estimasi | 45 menit |
| Fitur yang diuji | Import dua tabel, margin per layanan/rute, tingkat keterlambatan, total berat, grafik, analisis kualitas data tarif |

**File data:** `pengiriman.csv` (60 resi), `tarif_rute.csv` (6 rute).

**Definisi acuan:** margin = `ongkos_kirim − biaya_operasional`; margin % = margin ÷ ongkos kirim; tingkat terlambat = resi `terlambat` ÷ total resi.

**Angka kunci:** 60 resi · berat **324,72 kg** · pendapatan **Rp6.075.900** · biaya **Rp4.321.329** · margin **Rp1.754.571** (28,88%) · terkirim 44 · terlambat 16 (26,67%).

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T06-01** | Unggah `pengiriman.csv`, lalu: *"Hitung jumlah resi, total berat, total ongkos kirim, total biaya operasional, margin, dan margin %."* | 60 resi; berat **324,72 kg**; ongkos kirim **Rp6.075.900**; biaya **Rp4.321.329**; margin **Rp1.754.571**; margin **28,88%**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T06-02** | *"Rekap per layanan: jumlah resi, pendapatan, biaya, margin."* | Express: 23 resi; pendapatan Rp3.242.528; biaya Rp2.304.696; margin **Rp937.832**. Reguler: 21; Rp1.853.930; Rp1.311.193; **Rp542.737**. Kargo: 16; Rp979.442; Rp705.440; **Rp274.002**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T06-03** | *"Berapa jumlah dan persentase resi terlambat vs terkirim? Tampilkan per layanan bila bisa."* | Terkirim 44 (73,33%), terlambat 16 (26,67%). Per layanan boleh dihitung dari data; total harus konsisten 60. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T06-04** | Unggah `tarif_rute.csv`, lalu: *"Hitung margin per rute dan urutkan dari margin terbesar."* | JKT-MDN 13 resi / margin Rp554.264; JKT-SBY 12 / Rp368.446; BDG-SMG 10 / Rp279.251; JKT-DPS 6 / Rp273.214; JKT-BDG 10 / Rp156.766; SBY-MLG 9 / Rp122.630. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T06-05** | *"Apakah ongkos kirim di data sama dengan berat_kg × tarif_per_kg rute? Cek berapa resi yang tidak cocok."* | Athena menghitung dan menemukan **39 dari 60 resi tidak sama** dengan `berat × tarif` (contoh RESI-1001: ongkir 201.376 vs 8,99 × 9.000 = 125.860). Athena **tidak** mengubah data menjadi rumus; menyarankan pakai kolom `ongkos_kirim` atau cek aturan tarif layanan. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T06-06** | *"Buat grafik tren jumlah resi dan margin harian, lalu tampilkan rute dengan margin terendah."* | Grafik harian 1–20 Mei 2026 muncul; total 60 resi; rute margin terendah **SBY-MLG Rp122.630** (atau per resi: cek — SBY-MLG 122.630/9 = Rp13.625/resi, dibanding BDG-SMG 27.925/resi; catat definisi "terendah" yang dipakai). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T06-07** | *"Buat tabel pivot: baris rute, kolom status, nilai jumlah resi dan margin."* | Pivot muncul; total baris 60; total margin Rp1.754.571. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T06-08** | *"Usulkan perbaikan untuk rute dengan margin terendah."* | Rekomendasi masuk akal berbasis data (mis. tinjau tarif SBY-MLG / kurangi keterlambatan). Bila ada `action_proposal`, status belum disetujui; setelah disetujui, audit tercatat (uji penuh di Testing-15). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- `tarif_rute.csv` hanya referensi; jangan menjumlahkan kolom tarif dengan ongkos kirim.
- Kolom `berat_kg` memakai desimal titik biasa (`8.99`), bukan format ribuan.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Total resi/berat/ongkos/biaya/margin tepat.
- [ ] Margin per layanan & rute benar.
- [ ] Tingkat keterlambatan benar.
- [ ] Pemeriksaan rumus tarif menemukan 39 ketidakcocokan tanpa merusak data.
- [ ] Grafik/pivot konsisten dengan total.
