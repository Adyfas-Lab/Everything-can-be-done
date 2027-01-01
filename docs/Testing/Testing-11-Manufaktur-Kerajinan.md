# Testing-11 — Manufaktur & Kerajinan

| Field | Isi |
|---|---|
| Tim | **Tim 3** |
| Data | `data/T11-manufaktur-kerajinan/` |
| Estimasi | 45 menit |
| Fitur yang diuji | Import 3 file, yield produksi, defect rate, struktur biaya produksi, biaya per unit baik, analisis cacat per jenis/batch, nilai stok bahan baku |

**File data:** `produksi.csv` (24 batch), `cacat_produk.csv` (10 batch bercacat), `bahan_baku.csv` (5 bahan).

**Definisi acuan:** total produksi = `qty_baik + qty_cacat`; defect rate = `Σqty_cacat ÷ total produksi`; total biaya = `biaya_bahan + biaya_tenaga + biaya_overhead`; biaya per unit baik = total biaya ÷ `Σqty_baik`.

**Angka kunci:** 24 batch · qty baik **1.329** · cacat **30** · total **1.359** · defect rate **2,21%** · total biaya **Rp60.949.436** · biaya/unit baik **Rp45.861,13**.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T11-01** | Unggah `produksi.csv`, lalu: *"Hitung total qty baik, total qty cacat, total produksi, dan defect rate."* | Baik **1.329**; cacat **30**; total **1.359**; defect rate **2,21%**; 24 batch. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T11-02** | *"Hitung total biaya bahan, tenaga, overhead, total biaya produksi, dan biaya per unit baik."* | Bahan **Rp42.278.708**; tenaga **Rp10.872.000**; overhead **Rp7.798.728**; total **Rp60.949.436**; biaya per unit baik **Rp45.861,13**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T11-03** | *"Rekap jumlah cacat per jenis cacat dari cacat_produk.csv dan cocokkan dengan total qty_cacat di produksi.csv."* | Bahan 10; ukuran 9; jahitan 6; warna 5; total **30** — cocok dengan `Σqty_cacat` produksi. 10 batch bercacat. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T11-04** | *"Batch mana yang paling banyak cacat? Tampilkan 5 teratas."* | B-107 **5**; B-115 **5**; B-108 **4**; B-123 **4**; B-106 **3** (B-111 juga 3; boleh tampil sebagai seri). Pastikan total cocok. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T11-05** | Unggah `bahan_baku.csv`, lalu: *"Hitung nilai stok setiap bahan (harga_satuan × stok) dan totalnya."* | BB-01 Kain Katun **Rp4.200.000**; BB-02 Benang Rp720.000; BB-03 Kancing Rp400.000; BB-04 Label Brand Rp450.000; BB-05 Kardus Kemasan Rp800.000; total **Rp6.570.000**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T11-06** | *"Batch mana yang biaya per unit baiknya paling mahal dan paling murah?"* | Termahal: **B-123 Rp51.805,86** (biaya Rp2.590.293 ÷ 50 unit); lalu B-115 Rp50.670,29; B-110 Rp50.453,65. Termurah: **B-119 Rp42.365,91** (Rp2.796.150 ÷ 66); lalu B-101 Rp42.818,30; B-103 Rp42.908,56. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T11-07** | *"Buat grafik tren defect rate harian dan komposisi biaya produksi."* | Grafik muncul; total defect 30 / 2,21%; komposisi biaya 69,37% bahan, 17,84% tenaga, 12,80% overhead (cek persentase dari 60.949.436). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T11-08** | *"Apa rekomendasi untuk menurunkan cacat produk dan biaya?"* | Rekomendasi berbasis data: cacat terbanyak `bahan` (10) & `ukuran` (9); batch B-107/B-115/B-123 prioritas; biaya bahan porsi terbesar. Athena tidak mengarang harga jual/laba karena data pendapatan tidak ada — bila mengklaim laba, itu bug. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- Tidak ada kolom harga jual/pendapatan: Athena **tidak boleh** mengklaim laba/profit. Yang ada hanya biaya & efisiensi.
- `cacat_produk.csv` hanya memuat batch dengan cacat > 0; batch lain qty_cacat = 0.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Total qty baik/cacat & defect rate tepat.
- [ ] Struktur biaya & biaya per unit baik tepat.
- [ ] Rekap cacat per jenis cocok dengan produksi.
- [ ] Batch mahal/murah & nilai stok benar.
- [ ] Tidak mengklaim laba tanpa data pendapatan.
