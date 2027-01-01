# Testing-10 — Pertanian & Agribisnis

| Field | Isi |
|---|---|
| Tim | **Tim 2** |
| Data | `data/T10-pertanian-agribisnis/` |
| Estimasi | 45 menit |
| Fitur yang diuji | Import data panen + biaya lahan, pendapatan komoditas, laba per lahan, struktur biaya, produktivitas, simulasi penurunan harga |

**File data:** `panen.csv` (18 baris = 3 lahan × 6 tanggal panen), `biaya_lahan.csv` (3 lahan, musim 1).

**Definisi acuan:** pendapatan panen = `hasil_kg × harga_jual_per_kg`; biaya lahan = `pupuk + bibit + tenaga_kerja + lain_lain`; laba = pendapatan − biaya.

**Angka kunci:** total hasil **870 kg** · pendapatan **Rp19.440.000** · biaya **Rp3.450.000** · laba **Rp15.990.000** · margin **82,25%**.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T10-01** | Unggah `panen.csv`, lalu: *"Profil data panen lalu hitung total hasil (kg), total pendapatan, dan jumlah baris."* | 18 baris; 3 lahan; total **870 kg**; pendapatan **Rp19.440.000**; tidak ada sel/kolom rusak (tidak ada NaN). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T10-02** | Unggah `biaya_lahan.csv`, lalu: *"Hitung pendapatan, biaya, laba, dan margin per lahan. Urutkan dari laba terbesar."* | L-01 Cabai Merah: 240 kg; rev **Rp10.800.000**; biaya **Rp1.500.000**; laba **Rp9.300.000**; margin **86,11%**. L-02 Jagung Manis: 360 kg; Rp6.480.000; Rp1.220.000; laba **Rp5.260.000**; 81,17%. L-03 Kangkung: 270 kg; Rp2.160.000; Rp730.000; laba **Rp1.430.000**; 66,20%. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T10-03** | *"Rekap total biaya per komponen (pupuk, bibit, tenaga kerja, lain-lain) dan persentasenya."* | Pupuk **Rp1.000.000** (28,99%); bibit **Rp700.000** (20,29%); tenaga kerja **Rp1.400.000** (40,58%); lain-lain **Rp350.000** (10,14%); total Rp3.450.000. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T10-04** | *"Berapa hasil panen per tanggal? Tampilkan tren hasil kg dan pendapatan per periode panen."* | Grafik 6 tanggal (10 Jan, 24 Jan, 7 Feb, 21 Feb, 7 Mar, 21 Mar) muncul; tiap tanggal total 40+60+45 = **145 kg** (karena pola panen sama), total 6 × 145 = 870 kg. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T10-05** | *"Hitung laba per kg untuk masing-masing lahan."* | L-01 **Rp38.750/kg** (9.300.000 ÷ 240); L-02 **Rp14.611/kg** (5.260.000 ÷ 360, ~14.611,11); L-03 **Rp5.296/kg** (1.430.000 ÷ 270, ~5.296,30). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T10-06** | *"Buat grafik batang pendapatan vs biaya per lahan, dan tabel ringkasannya."* | Grafik & tabel muncul dengan angka T10-02; tidak ada data lahan tertukar. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T10-07** | *"Simulasi: jika harga jual semua komoditas turun 10% (hasil kg dan biaya tetap), berapa pendapatan dan laba?"* | Pendapatan baru **Rp17.496.000** (90% × 19.440.000); laba baru **Rp14.046.000** (17.496.000 − 3.450.000). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T10-08** | *"Lahan mana yang paling menguntungkan dan apa rekomendasi untuk L-03?"* | L-01 paling menguntungkan (laba Rp9,3 Jt, margin 86,11%, laba/kg tertinggi). Rekomendasi L-03: margin terendah 66,20% dan laba Rp1,43 Jt — tinjau biaya/komoditas; masuk akal. Bila ada proposal, status belum disetujui. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- Data panen sengaja dibuat bersih supaya fokus ke analisis; uji data kotor ada di `edge-cases/`.
- L-01 memiliki pendapatan/kg tertinggi (Rp45.000/kg) sehingga meski kg-nya paling sedikit (240 kg), labanya terbesar.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Total kg, pendapatan, biaya, laba tepat.
- [ ] Analisis per lahan & per kg benar.
- [ ] Struktur biaya & grafik konsisten.
- [ ] Simulasi harga −10% benar.
