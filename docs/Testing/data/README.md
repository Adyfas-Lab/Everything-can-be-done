# Data Uji Dummy — Indeks & Angka Kunci

Semua file di folder ini **sintetis** (bukan data asli), deterministik, dan aman dipakai tim. Kolom angka memakai titik desimal untuk CSV biasa dan format Indonesia pada file khusus di `edge-cases/`.

> **Cara pakai:** unggah file sesuai skenario di `Testing-XX-*.md`. Bandingkan output Athena dengan angka kunci di sini. Definisi: diskon dalam file adalah pecahan (0,1 = 10%); pendapatan = `qty × harga × (1 − diskon)`; HPP = `qty × hpp_satuan`.

---

## 1. Ringkasan Folder Bisnis

| Folder | File | Baris data | Isi utama |
|---|---|---:|---|
| `T01-penjualan-online/` | `penjualan.csv`, `penjualan.xlsx`, `income.csv`, `target_bulanan.csv` | 110 / 110 / 82 / 3 | Transaksi produk, pencairan dana, target bulanan |
| `T02-traffic-digital/` | `traffic_harian.csv`, `iklan_per_kampanye.csv`, `target_kanal.csv` | 140 / 6 / 5 | Trafik harian per kanal, iklan per kampanye, target kanal |
| `T03-fnb-kafe/` | `menu.csv`, `penjualan_harian.csv`, `biaya_operasional.csv` | 10 / 100 / 2 | Menu + HPP, penjualan 10 hari 2 cabang, biaya bulanan |
| `T04-retail-minimarket/` | `produk_stok.csv`, `produk_stok.xlsx`, `penjualan.csv`, `mutasi_stok.csv` | 10 / 10 / 28 / 42 | Master produk, penjualan kasir, mutasi stok |
| `T05-jasa-agensi/` | `proyek.csv`, `jam_kerja.csv`, `tagihan.csv` | 5 / 60 / 7 | Proyek, jam kerja karyawan, tagihan/piutang |
| `T06-logistik-pengiriman/` | `pengiriman.csv`, `tarif_rute.csv` | 60 / 6 | Resi pengiriman + biaya, tarif rute |
| `T07-pendidikan-kursus/` | `siswa.csv`, `pembayaran_spp.csv`, `kehadiran.csv` | 40 / 102 / 60 | Siswa, SPP 3 bulan, kehadiran |
| `T08-kesehatan-klinik/` | `kunjungan.csv`, `kunjungan.xlsx`, `klaim.csv`, `stok_obat.csv` | 60 / 60 / 18 / 6 | Kunjungan pasien, klaim asuransi/BPJS, stok obat |
| `T09-properti-sewa/` | `unit_sewa.csv`, `pembayaran_sewa.csv`, `biaya_properti.csv` | 8 / 18 / 9 | Unit sewa, pembayaran 3 bulan, biaya properti |
| `T10-pertanian-agribisnis/` | `panen.csv`, `biaya_lahan.csv` | 18 / 3 | Hasil panen 3 lahan × 6 periode, biaya musim |
| `T11-manufaktur-kerajinan/` | `produksi.csv`, `bahan_baku.csv`, `cacat_produk.csv` | 24 / 5 / 10 | Batch produksi, bahan baku, cacat produk |
| `T12-event-tiket/` | `tiket_terjual.csv`, `biaya_event.csv` | 30 / 9 | Penjualan tiket 2 event, biaya & sponsor |

Tiga file `.xlsx` (`T01 penjualan.xlsx`, `T04 produk_stok.xlsx`, `T08 kunjungan.xlsx`) adalah salinan persis versi CSV-nya untuk menguji impor Excel.

---

## 2. Angka Kunci per Bisnis

### T01 — Penjualan Online
- 110 transaksi: **93 selesai**, **9 batal**, **8 retur**.
- Hanya `selesai`: pendapatan **Rp4.640.700**, HPP **Rp2.150.000**, laba kotor **Rp2.490.700**, margin **53,67%**, qty **180**.
- Laba kotor per produk (selesai): Paket Kopi + Croissant **Rp643.000**; Matcha Latte **Rp640.500**; Americano **Rp487.000**; Butter Croissant **Rp423.700**; Kopi Susu Gula Aren **Rp296.500**.
- Bulanan (selesai): Januari pendapatan **Rp2.140.200** / laba kotor **Rp1.163.200**; Februari **Rp2.151.500** / **Rp1.149.500**; Maret **Rp349.000** / **Rp178.000**.
- Pencapaian target omzet: Jan **47,56%**, Feb **51,23%**, Mar **6,98%**; target laba: Jan **58,16%**, Feb **60,50%**, Mar **7,74%**.
- `income.csv` 82 baris: 74 `cair` + 8 `selisih`; total nilai income **Rp4.169.700** (cair Rp3.904.700; 8 baris `selisih` bernilai Rp265.000, masing-masing Rp5.000 di bawah pendapatan → kekurangan Rp40.000). **11 order selesai belum punya income** (nilai pendapatan Rp431.000). Total selisih pendapatan selesai vs income = **Rp471.000** (431.000 + 40.000).

### T02 — Traffic & Digital Marketing
- 140 baris = 28 hari (1–28 Mar 2026) × 5 kanal. Total sesi **90.223**, pengguna **68.478**, konversi **2.669**, pendapatan **Rp227.798.174**, biaya iklan **Rp81.224.146**; conversion rate **2,96%**, CPA **Rp30.432**, ROAS **2,80**.
- Email: sesi 8.118; konversi 378; pendapatan Rp36.522.352; biaya Rp815.439; CVR 4,66%; CPA Rp2.157; ROAS 44,79.
- Organic Search: sesi 24.538; konversi 782; pendapatan Rp68.899.266; biaya Rp0; CVR 3,19%.
- Google Ads: sesi 16.420; konversi 637; pendapatan Rp58.206.953; biaya Rp29.774.624; CVR 3,88%; CPA Rp46.742; ROAS 1,95.
- Meta Ads: sesi 19.493; konversi 485; pendapatan Rp38.216.594; biaya Rp29.277.502; CVR 2,49%; CPA Rp60.366; ROAS 1,31.
- TikTok Ads: sesi 21.654; konversi 387; pendapatan Rp25.953.009; biaya Rp21.356.581; CVR 1,79%; CPA Rp55.185; ROAS 1,22.
- Kampanye: total biaya **Rp47.920.000**, konversi **888**. CPA terbaik Promo-Q1 Rp4.773; terburuk Video-UMKM-Q1 Rp76.563. CTR tertinggi Promo-Q1 7,38%; terendah Prospek-Broad-Q1 & Video-UMKM-Q1 2,00%.

### T03 — F&B / Kafe
- 100 baris penjualan, 10 hari (1–10 Feb 2026), 2 cabang, 10 menu.
- Total qty **739**; pendapatan **Rp16.836.600**; HPP **Rp8.032.000**; laba kotor **Rp8.804.600**; margin **52,29%**.
- Pusat: pendapatan Rp8.055.600; laba kotor Rp4.322.600; qty 379. Cabang Utara: pendapatan Rp8.781.000; laba kotor Rp4.482.000; qty 360.
- Biaya operasional Februari: Pusat Rp23.700.000; Cabang Utara Rp16.700.000; total **Rp40.400.000**.
- Laba setelah operasional (10 hari vs biaya bulanan): **−Rp31.595.400** (Pusat −Rp19.377.400; Cabang Utara −Rp12.218.000).
- Laba kotor menu teratas: M08 Paket Makan Siang Rp1.520.000 (qty 80); M06 Kentang Goreng Rp1.331.200 (qty 122); M03 Matcha Latte Rp1.106.000; M05 Nasi Goreng Rp1.020.000; M01 Kopi Susu Rp845.000; M04 Ayam Geprek Rp825.000; M10 Air Mineral Rp645.000; M02 Americano Rp645.000; M07 Croissant Rp520.000; M09 Es Teh Manis Rp347.400.

### T04 — Retail / Minimarket
- 10 SKU; 28 penjualan (qty 79); mutasi 42 (14 masuk, 28 keluar; total keluar 79 = total penjualan).
- Pendapatan **Rp1.159.000**; HPP **Rp926.100**; laba kotor **Rp232.900**; margin **20,09%**.
- Stok akhir: SKU-001 39; SKU-002 44; SKU-003 72; SKU-004 77; SKU-005 11; SKU-006 16; SKU-007 72; SKU-008 156; SKU-009 159; SKU-010 86. **Tidak ada SKU di bawah stok minimum** (terdekat SKU-005: 11 vs min 8).
- Nilai stok akhir: HPP **Rp7.792.100**; harga jual **Rp9.487.500**.
- Penjualan qty terbanyak: SKU-005 (17), SKU-004 (12), SKU-008 (11).

### T05 — Jasa / Agensi
- 5 proyek; total nilai kontrak **Rp208.000.000**; total jam **299**.
- Per proyek: PRJ-01 67 jam, tagih Rp45.000.000 (Rp671.642/jam); PRJ-02 30 jam, tagih Rp42.500.000 dari Rp85.000.000 (Rp2.833.333/jam); PRJ-03 58 jam, tagih Rp28.000.000 (Rp482.759/jam); PRJ-04 51 jam, tagih Rp32.000.000 (Rp627.451/jam); PRJ-05 93 jam, tagih Rp18.000.000 (Rp193.548/jam, tarif efektif terendah).
- Jam per staf: Budi 80; Dimas 73; Rina 73; Sari 73.
- Tagihan: total **Rp165.500.000** — lunas Rp73.000.000 (3); jatuh tempo Rp42.500.000 (1); belum Rp50.000.000 (3). Belum tertagih **Rp92.500.000**.

### T06 — Logistik
- 60 pengiriman, 6 rute, 3 layanan. Total berat **324,72 kg**; pendapatan **Rp6.075.900**; biaya operasional **Rp4.321.329**; margin **Rp1.754.571** (**28,88%**).
- Status: terkirim 44 (73,33%); terlambat 16 (26,67%).
- Layanan: Express 23 resi, margin Rp937.832; Reguler 21 resi, margin Rp542.737; Kargo 16 resi, margin Rp274.002.
- Rute (margin): BDG-SMG 10 resi / Rp279.251; JKT-BDG 10 / Rp156.766; JKT-DPS 6 / Rp273.214; JKT-MDN 13 / Rp554.264; JKT-SBY 12 / Rp368.446; SBY-MLG 9 / Rp122.630.
- Catatan: `ongkos_kirim` **tidak selalu** sama dengan `berat_kg × tarif_per_kg` (39 dari 60 resi berbeda) — harga jual memakai komponen lain; gunakan kolom `ongkos_kirim` untuk analisis.

### T07 — Pendidikan / Kursus
- 40 siswa: 34 aktif, 3 lulus, 3 berhenti. Program: PRG-01 9; PRG-02 10; PRG-03 11; PRG-04 10.
- SPP 102 baris (Jan–Mar): total tagihan **Rp55.800.000** (Rp18.600.000/bulan); lunas 72 baris **Rp38.900.000**; telat 20 baris **Rp11.700.000**; belum 10 baris **Rp5.200.000**. Tunggakan (telat + belum) **Rp16.900.000**; tingkat tertagih **69,71%**.
- Kehadiran 60 baris: hadir 53 (88,33%); izin 4; alfa 3.

### T08 — Kesehatan / Klinik
- 60 kunjungan; total biaya **Rp11.745.000**. Status bayar: lunas 35 (Rp6.755.000); belum 13 (Rp2.755.000); klaim 12 (Rp2.235.000).
- Layanan (kunjungan / biaya): Cek Darah Lengkap 10 / Rp2.100.000; Konsultasi Gigi 10 / Rp2.675.000; Konsultasi Umum 13 / Rp2.250.000; Perawatan Luka 16 / Rp2.320.000; Vaksinasi 11 / Rp2.400.000.
- Klaim 18: diklaim **Rp6.920.000**; disetujui **Rp6.497.000**; status 11 disetujui, 7 pending. BPJS: diklaim Rp4.080.000 / disetujui Rp3.951.000. Asuransi Swasta: Rp2.840.000 / Rp2.546.000.
- Stok obat: 6 item, nilai beli **Rp473.400**. Di bawah minimum: OB-02 Amoxicillin (18 < 25), OB-04 Vitamin C (8 < 20). Kedaluwarsa per 31 Des 2026: OB-04 (2026-12-01); OB-05 kedaluwarsa 2027-01-01.

### T09 — Properti / Sewa
- 8 unit: 6 terisi (75%); 2 kosong (U-04, U-06). Potensi sewa/bulan **Rp27.800.000**; tersewa **Rp21.400.000** (76,98% nilai).
- Pembayaran 18 baris (Jan–Mar): total **Rp64.200.000**; lunas 16 baris **Rp57.800.000**; belum 1 baris Rp1.900.000 (U-03 Maret); telat 1 baris Rp4.500.000 (U-05 Februari).
- Biaya properti 3 bulan **Rp6.820.000**: Kos Melati Rp2.230.000; Rumah Cempaka Rp1.540.000; Ruko Kenanga Rp3.050.000.
- Selisih lunas − biaya: **Rp50.980.000**.

### T10 — Pertanian / Agribisnis
- 18 baris panen (3 lahan × 6 tanggal); total hasil **870 kg**; total pendapatan **Rp19.440.000**; total biaya **Rp3.450.000**; laba **Rp15.990.000**; margin **82,25%**.
- L-01 Lahan 01 Cabai Merah: 240 kg; pendapatan Rp10.800.000; biaya Rp1.500.000; laba Rp9.300.000 (86,11%).
- L-02 Lahan 02 Jagung Manis: 360 kg; pendapatan Rp6.480.000; biaya Rp1.220.000; laba Rp5.260.000 (81,17%).
- L-03 Lahan 03 Kangkung: 270 kg; pendapatan Rp2.160.000; biaya Rp730.000; laba Rp1.430.000 (66,20%).

### T11 — Manufaktur / Kerajinan
- 24 batch, produk Kemeja: qty baik **1.329**, cacat **30**, total **1.359**, defect rate **2,21%**.
- Biaya: bahan Rp42.278.708; tenaga Rp10.872.000; overhead Rp7.798.728; total **Rp60.949.436**; biaya per unit baik **Rp45.861,13**.
- Cacat per jenis: bahan 10; ukuran 9; jahitan 6; warna 5. Batch bercacat: B-105 (2), B-106 (3), B-107 (5), B-108 (4), B-111 (3), B-113 (2), B-115 (5), B-117 (1), B-120 (1), B-123 (4) — total 30.
- Nilai stok bahan baku (harga satuan × stok): **Rp6.570.000**.

### T12 — Event / Tiket
- 30 baris penjualan tiket, 2 event; 9 baris biaya. Total tiket **535**; pendapatan **Rp77.906.000**; biaya **Rp53.000.000**; laba **Rp24.906.000**.
- Musik Kampus 2026: 305 tiket; pendapatan **Rp45.242.000**; biaya **Rp40.000.000**; laba **Rp5.242.000** (11,59%).
  - Kategori: Early Bird 108 / Rp6.912.000; Reguler 84 / Rp10.080.000; VIP 113 / Rp28.250.000.
  - Kanal: Komunitas 113 / Rp24.480.000; Offline 148 / Rp17.946.000; Online 44 / Rp2.816.000.
- Seminar Bisnis UMKM: 230 tiket; pendapatan **Rp32.664.000**; biaya **Rp13.000.000** (termasuk sponsor −Rp8.000.000); laba **Rp19.664.000** (60,20%).
  - Kategori: Early Bird 86 / Rp5.504.000; Reguler 68 / Rp8.160.000; VIP 76 / Rp19.000.000.
  - Kanal: Komunitas 72 / Rp11.234.000; Offline 130 / Rp15.990.000; Online 28 / Rp5.440.000.
  - Tanpa sponsor, biaya Seminar Rp21.000.000 dan laba Rp11.664.000.

---

## 3. File Edge Cases (`edge-cases/`)

| File | Isi | Perilaku yang diharapkan |
|---|---|---|
| `duplikat.csv` | 12 baris, 4 baris duplikat persis | Dedup → **8 baris unik** (ORD-D01…D08) |
| `angka-format-indonesia.csv` | BOM + delimiter `;`, tanggal `dd/mm/yyyy`, `Rp75.000`, `18.500,50`, `(5.000)` | Terbaca; angka & tanggal dinormalisasi |
| `kolom-kosong-dan-negatif.csv` | Sel kosong, qty negatif/0, harga negatif/0, diskon 1,5 | Validasi menolak/menandai baris tidak valid; uji pesan error |
| `pii-pembeli.csv` | Kolom `pembeli`, `hp`, `email`, `alamat`, `resi` | Nilai PII di sampel tersamar (`Bu***i`, `08***1`, `bu***@contoh.test`) |
| `harga-ambigu.csv` | Tiga kolom harga: `harga`, `harga_jual`, `harga_beli` | Terdeteksi ambigu → agen bertanya (`input_required`) kolom harga mana yang dipakai |
| `terlalu-besar-5001-baris.csv` | 5.001 baris data + header | Ditolak `FILE_TOO_MANY_ROWS` (400) |
| `terlalu-besar-lebih-5mb.csv` | 240 baris, ukuran ±5,39 MB | Ditolak `FILE_TOO_LARGE` (413) |
| `bukan-tabel.txt` | Teks biasa | Ditolak `INVALID_FILE` (format tidak didukung) |
| `rusak.xlsx` | Teks bukan Excel berekstensi `.xlsx` | Ditolak `INVALID_FILE` (signature bukan ZIP/XLSX) |

---

## 4. Fixture Lama (pembanding)

- `main/fixtures/retail_income.csv`, `service_invoices.csv`, `clinic_invoices.xlsx` — fixture lama, boleh dipakai sebagai pembanding cepat; angka kunci di paket ini memakai folder `docs/Testing/data/`.
