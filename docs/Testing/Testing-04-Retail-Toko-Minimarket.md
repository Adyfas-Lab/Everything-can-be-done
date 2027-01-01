# Testing-04 — Retail / Toko / Minimarket

| Field | Isi |
|---|---|
| Tim | **Tim 2** |
| Data | `data/T04-retail-minimarket/` |
| Estimasi | 45–60 menit |
| Fitur yang diuji | Import Excel (`produk_stok.xlsx`), join SKU, laba kotor penjualan, mutasi stok, stok akhir, deteksi stok minimum, nilai persediaan, rekomendasi restock/HITL |

**File data:** `produk_stok.csv` / `produk_stok.xlsx` (10 SKU), `penjualan.csv` (28 baris, qty 79), `mutasi_stok.csv` (42 baris: 14 masuk, 28 keluar).

**Definisi acuan:** pendapatan = `qty × harga_jual`; HPP = `qty × hpp`; stok akhir = `stok_awal + Σmasuk − Σkeluar`; nilai stok = `stok akhir × harga`.

**Angka kunci:** pendapatan **Rp1.159.000** · HPP **Rp926.100** · laba kotor **Rp232.900** (20,09%) · total qty terjual **79** · stok akhir semua SKU di atas `stok_minimum`.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T04-01** | Unggah `produk_stok.csv` dan `penjualan.csv`, lalu: *"Gabungkan penjualan dengan produk berdasarkan SKU. Hitung total qty, pendapatan, HPP, laba kotor, dan margin."* | Qty **79**; pendapatan **Rp1.159.000**; HPP **Rp926.100**; laba kotor **Rp232.900**; margin **20,09%**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T04-02** | *"Produk mana yang paling banyak terjual (qty) dan mana yang menyumbang laba kotor terbesar?"* | Qty terbanyak: SKU-005 Kopi Sachet 10s **17**; SKU-004 Teh Celup 25s 12; SKU-008 Shampo Sachet 11. Laba kotor terbesar: SKU-005 **Rp68.000** (17 × (15.000−11.000)); lalu SKU-004 Rp36.000; SKU-002 Rp31.500; SKU-006 Rp28.000; SKU-010 Rp18.000; SKU-003 Rp17.500; SKU-007 Rp15.000; SKU-001 Rp8.000; SKU-008 Rp7.700; SKU-009 Rp3.200. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T04-03** | Unggah `mutasi_stok.csv`, lalu: *"Hitung stok akhir setiap SKU: stok_awal + total masuk − total keluar."* | SKU-001 39; SKU-002 44; SKU-003 72; SKU-004 77; SKU-005 **11**; SKU-006 16; SKU-007 72; SKU-008 156; SKU-009 159; SKU-010 86. Total keluar 79 = total penjualan 79. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T04-04** | *"SKU mana yang stok akhirnya di bawah stok minimum? Tampilkan juga yang paling dekat dengan batas."* | **Tidak ada** SKU di bawah minimum. Yang terdekat: SKU-005 (11 vs min 8) dan SKU-006 (16 vs min 6). Athena tidak mengarang daftar restock darurat. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T04-05** | *"Hitung nilai persediaan akhir berdasarkan HPP dan berdasarkan harga jual."* | Nilai HPP **Rp7.792.100**; nilai harga jual **Rp9.487.500**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T04-06** | *"Cocokkan total qty keluar di mutasi stok dengan total qty penjualan per SKU. Apakah ada selisih?"* | Tidak ada selisih: 10 SKU cocok (contoh SKU-005 keluar 17 = jual 17; SKU-004 12 = 12; SKU-009 4 = 4). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T04-07** | Unggah `produk_stok.xlsx` (bukan CSV) di thread bersih, lalu unggah juga `mutasi_stok.csv` dan minta: *"Tampilkan tabel produk dengan stok akhir ≤ 1,5× stok minimum."* | File Excel terbaca (10 produk); SKU yang memenuhi hanya **SKU-005** (stok akhir 11 ≤ 12,0; minimum 8). Bila Athena memakai `stok_awal` (bukan stok akhir), tidak ada SKU yang memenuhi — catat definisi yang dipakai; seharusnya memakai stok akhir. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T04-08** | *"Usulkan restock untuk SKU dengan stok terendah, lalu tampilkan dampaknya."* | Bila Athena membuat `action_proposal`, statusnya **diusulkan** (belum mengubah data). Setelah Setujui, audit tercatat; setelah Tolak, tidak ada perubahan. Bila tidak ada usulan (karena tidak ada SKU di bawah minimum), itu juga benar — catat. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- `mutasi_stok.csv` adalah rincian pergerakan; **jangan dijumlahkan langsung dengan penjualan.csv sebagai dua sumber pendapatan** — mutasi hanya untuk stok.
- SKU-005 stok akhir 11: turun dari 28 karena keluar 17 dan hanya masuk 0; tapi masih di atas minimum 8.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Join SKU benar untuk penjualan & mutasi.
- [ ] Pendapatan/HPP/laba kotor sesuai.
- [ ] Stok akhir semua SKU tepat, tanpa stok negatif.
- [ ] Deteksi stok minimum benar (tidak ada false positive).
- [ ] Nilai persediaan & protokol approval (bila ada usulan) benar.
