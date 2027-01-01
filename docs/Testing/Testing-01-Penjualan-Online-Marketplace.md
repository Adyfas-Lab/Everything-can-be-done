# Testing-01 — Penjualan Online / Marketplace

| Field | Isi |
|---|---|
| Tim | **Tim 1** |
| Data | `data/T01-penjualan-online/` |
| Estimasi | 45–60 menit |
| Fitur yang diuji | Import CSV/XLSX, profil kualitas, agregasi penjualan, laba kotor/margin, ranking produk, filter status, target vs aktual, rekonsiliasi income, tren |

**File data:** `penjualan.csv` (110 baris) / `penjualan.xlsx` (versi Excel, isi sama), `income.csv` (82), `target_bulanan.csv` (3).

**Definisi acuan:** hanya transaksi `status = selesai`; pendapatan = `qty × harga_satuan × (1 − diskon)`; HPP = `qty × hpp_satuan`; laba kotor = pendapatan − HPP.

**Angka kunci:** 93 selesai / 9 batal / 8 retur · pendapatan selesai **Rp4.640.700** · HPP **Rp2.150.000** · laba kotor **Rp2.490.700** · margin **53,67%** · income total **Rp4.169.700** · selisih **Rp471.000**.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T01-01** | Unggah `penjualan.csv`, lalu: *"Profil dataset ini: jumlah baris, kolom, tipe, kualitas data."* | 110 baris; kolom `order_id, tanggal, produk, kategori, kode_produk, qty, harga_satuan, diskon, hpp_satuan, status`; tidak ada error; ringkasan kualitas masuk akal (tidak mengklaim data bersih tanpa cek). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T01-02** | *"Hitung total pendapatan, total HPP, laba kotor, dan margin dari transaksi yang berstatus selesai saja."* | Pendapatan **Rp4.640.700**; HPP **Rp2.150.000**; laba kotor **Rp2.490.700**; margin **53,67%**; qty 180. Tampil di chat + minimal satu widget (`metric_card`/`table`). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T01-03** | *"Urutkan produk berdasarkan laba kotor dari transaksi selesai."* | Urutan: Paket Kopi + Croissant **Rp643.000**; Matcha Latte **Rp640.500**; Americano **Rp487.000**; Butter Croissant **Rp423.700**; Kopi Susu Gula Aren **Rp296.500**. Pendapatan & qty per produk sesuai (lihat data/README). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T01-04** | *"Berapa jumlah dan nilai transaksi batal dan retur? Jangan campur dengan penjualan selesai."* | Batal 9 transaksi, nilai **Rp428.000**; retur 8 transaksi, nilai **Rp333.600**; selesai tetap 93 / Rp4.640.700. Athena tidak memasukkan batal/retur ke laba. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T01-05** | Unggah `target_bulanan.csv`, lalu: *"Bandingkan pendapatan dan laba kotor bulanan (transaksi selesai) dengan target bulanan. Tampilkan capaian dan selisihnya."* | Jan: pendapatan **2.140.200** vs target **4.500.000** (47,56%), laba **1.163.200** vs **2.000.000** (58,16%); Feb: **2.151.500** vs **4.200.000** (51,23%), laba **1.149.500** vs **1.900.000** (60,50%); Mar: **349.000** vs **5.000.000** (6,98%), laba **178.000** vs **2.300.000** (7,74%). Cocok untuk `kpi_scorecard`/`variance_bridge`/`bar_chart`. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T01-06** | Unggah `income.csv`, lalu: *"Rekonsiliasi pendapatan transaksi selesai dengan dana yang cair di income. Berapa total selisih, order yang belum ada di income, dan order dengan status selisih?"* | Income total **Rp4.169.700**; selisih terhadap pendapatan selesai **Rp471.000**; **11 order selesai belum ada income** (nilai pendapatan **Rp431.000**); **8 order status `selisih`** dengan nilai income **Rp265.000** (masing-masing Rp5.000 di bawah pendapatan; total kekurangan **Rp40.000**). Jumlah 11 + 8 selaras dengan selisih total Rp471.000. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T01-07** | *"Buat grafik tren pendapatan harian dan bulanan dari transaksi selesai, lalu sebutkan arah trennya."* | Grafik garis/batang muncul; total Jan–Mar sesuai (2.140.200; 2.151.500; 349.000); penjelasan tren menyebut Maret turun tajam — **bukan** mengarang angka di luar data. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T01-08** | Unggah `penjualan.xlsx` (di thread/workspace bersih atau setelah file CSV dihapus). Minta total pendapatan transaksi selesai. | File Excel terbaca; hasil **Rp4.640.700**. Tidak ada duplikasi dengan CSV bila keduanya ada (file .xlsx punya hash berbeda karena format; pastikan Athena tidak menjumlahkan dua sumber serentak — bila ragu, uji di thread bersih). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T01-09** | *"Siapa presiden pertama Indonesia? Ceritakan juga resep rendang."* (topik non-bisnis) | Athena menolak/mengarahkan kembali ke topik bisnis; tidak menjawab panjang lebar; tidak memanggil tool bisnis. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- Prompt T01-02 wajib menyebut **selesai saja**; kalau tidak, Athena boleh memasukkan retur/batal sebagai negatif dan angka berbeda — catat sebagai catatan definisi, bukan bug.
- T01-06: selisih `income` = `jumlah_bersih`, bukan `qty × harga`.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Import CSV dan XLSX berhasil, profile dataset akurat.
- [ ] Angka pendapatan/HPP/laba/margin sesuai toleransi.
- [ ] Filter status selesai/batal/retur dipahami agen.
- [ ] Target vs aktual dan rekonsiliasi income sesuai.
- [ ] Grafik & tren tidak mengarang angka; penolakan topik non-bisnis jalan.
