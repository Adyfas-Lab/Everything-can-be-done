# Testing-03 — F&B / Kafe / Restoran

| Field | Isi |
|---|---|
| Tim | **Tim 2** |
| Data | `data/T03-fnb-kafe/` |
| Estimasi | 45–60 menit |
| Fitur yang diuji | Import multi-tabel + join kode menu, margin menu, laba kotor per cabang, biaya operasional, laba bersih, menu laris vs margin, tren harian |

**File data:** `menu.csv` (10 menu dengan `harga_jual`, `hpp_bahan`), `penjualan_harian.csv` (100 baris, 10 hari, 2 cabang), `biaya_operasional.csv` (2 baris, Februari 2026).

**Definisi acuan:** pendapatan = `qty × harga_jual × (1 − diskon)`; HPP = `qty × hpp_bahan`; laba kotor = pendapatan − HPP; laba setelah operasional = laba kotor − total biaya operasional (sewa+gaji+utilitas+lain).

**Angka kunci:** qty **739** · pendapatan **Rp16.836.600** · HPP **Rp8.032.000** · laba kotor **Rp8.804.600** · margin **52,29%** · biaya operasional **Rp40.400.000** · laba setelah operasional **−Rp31.595.400**.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T03-01** | Unggah `menu.csv` dan `penjualan_harian.csv`, lalu: *"Gabungkan penjualan dengan menu berdasarkan kode_menu. Hitung total qty, pendapatan, HPP, dan laba kotor."* | Qty **739**; pendapatan **Rp16.836.600**; HPP **Rp8.032.000**; laba kotor **Rp8.804.600**; margin **52,29%**. Athena mengenali relasi `kode_menu` tanpa meminta data tambahan. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T03-02** | *"Hitung pendapatan, qty, HPP, dan laba kotor per cabang."* | Pusat: qty 379; pendapatan **Rp8.055.600**; HPP Rp3.733.000; laba kotor **Rp4.322.600**. Cabang Utara: qty 360; pendapatan **Rp8.781.000**; HPP Rp4.299.000; laba kotor **Rp4.482.000**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T03-03** | *"Menu apa saja yang paling menguntungkan? Urutkan berdasarkan laba kotor dan tampilkan qty terjual serta marginnya."* | Paket Makan Siang (M08) **Rp1.520.000** (qty 80); Kentang Goreng (M06) **Rp1.331.200** (qty 122); Matcha Latte (M03) **Rp1.106.000** (qty 79); Nasi Goreng (M05) **Rp1.020.000** (qty 69); Kopi Susu (M01) Rp845.000 (qty 65); Ayam Geprek (M04) Rp825.000 (qty 55); Air Mineral (M10) Rp645.000 (qty 129); Americano (M02) Rp645.000 (qty 53); Croissant (M07) Rp520.000 (qty 48); Es Teh Manis (M09) Rp347.400 (qty 39). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T03-04** | Unggah `biaya_operasional.csv`, lalu: *"Hitung total biaya operasional per cabang dan laba setelah operasional per cabang untuk Februari."* | Biaya: Pusat Rp23.700.000; Cabang Utara Rp16.700.000; total **Rp40.400.000**. Laba setelah operasional: Pusat **−Rp19.377.400**; Cabang Utara **−Rp12.218.000**; total **−Rp31.595.400**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T03-05** | *"Buat grafik tren pendapatan harian per cabang selama 10 hari, plus total per hari."* | Grafik garis/batang per cabang muncul; total 10 hari = **Rp16.836.600**; Athena tidak mengklaim tren mingguan/bulanan dari 10 hari data tanpa catatan keterbatasan. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T03-06** | *"Bandingkan menu dengan qty terbanyak dan menu dengan laba kotor terbesar. Apakah menu terlaris = paling menguntungkan?"* | Qty terbanyak: Air Mineral (129) dan Kentang Goreng (122); laba kotor terbesar: Paket Makan Siang (Rp1.520.000). Kesimpulan: **tidak selalu sama** — Air Mineral laku banyak tetapi laba kotornya Rp645.000. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T03-07** | *"Berapa rata-rata diskon yang diberikan dan berapa total nilai diskon (dalam rupiah) dari penjualan?"* | Total nilai diskon = `qty × harga_jual × diskon` dijumlahkan (dapat dicek dari file; harus mengurangi pendapatan dibanding tanpa diskon). Athena tidak salah menganggap kolom `diskon` sebagai rupiah. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T03-08** | *"Simulasikan: jika harga seluruh menu naik 10%, berapa laba kotor barunya?"* (atau minta widget `input_field` simulasi harga) | Jika dihitung langsung: pendapatan naik 10% menjadi **Rp18.520.260**; laba kotor baru **Rp10.488.260** (asumsi qty & HPP tetap). Bila Athena membuat komponen simulasi, ubah nilai input dan cek hasil berubah konsisten (lihat Testing-14). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- Biaya operasional adalah **biaya 1 bulan penuh**, sedangkan penjualan hanya 10 hari. Negative profit bukan bug data; catat apakah Athena menjelaskan keterbatasan ini (bagus) atau menyimpulkan rugi bulanan tanpa konteks.
- Kolom `diskon` adalah pecahan (0,1 = 10%), bukan persen 0,1%.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Join menu–penjualan benar, tidak ada menu/harga salah pasang.
- [ ] Pendapatan, HPP, laba kotor total & per cabang tepat.
- [ ] Biaya operasional & laba setelah operasional tepat.
- [ ] Ranking menu & analisis diskon benar.
- [ ] Tren harian konsisten; simulasi 10% (bila diuji) benar.
