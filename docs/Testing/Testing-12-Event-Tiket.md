# Testing-12 — Event & Tiket

| Field | Isi |
|---|---|
| Tim | **Tim 4** |
| Data | `data/T12-event-tiket/` |
| Estimasi | 45 menit |
| Fitur yang diuji | Import penjualan tiket + biaya event, pendapatan bersih diskon, laba per event, kategori/kanal tiket, perlakuan sponsor (biaya negatif), titik impas (break-even) |

**File data:** `tiket_terjual.csv` (30 baris, 2 event), `biaya_event.csv` (9 baris, 2 event).

**Definisi acuan:** pendapatan tiket = `harga × qty × (1 − diskon)`; biaya event = Σ`jumlah` (nilai negatif seperti sponsor mengurangi biaya); laba = pendapatan − biaya.

**Angka kunci:** 535 tiket · pendapatan **Rp77.906.000** · biaya **Rp53.000.000** · laba **Rp24.906.000**. Musik Kampus 2026: 305 tiket, rev Rp45.242.000, biaya Rp40.000.000, laba Rp5.242.000. Seminar Bisnis UMKM: 230 tiket, rev Rp32.664.000, biaya Rp13.000.000, laba Rp19.664.000.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T12-01** | Unggah `tiket_terjual.csv` dan `biaya_event.csv`, lalu: *"Hitung pendapatan, total biaya, laba, dan margin untuk setiap event."* | Musik Kampus 2026: pendapatan **Rp45.242.000**; biaya **Rp40.000.000**; laba **Rp5.242.000**; margin **11,59%**. Seminar Bisnis UMKM: **Rp32.664.000**; **Rp13.000.000**; laba **Rp19.664.000**; margin **60,20%**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T12-02** | *"Rekap jumlah tiket terjual per event dan total keseluruhan."* | Musik Kampus 2026 **305**; Seminar Bisnis UMKM **230**; total **535** tiket. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T12-03** | *"Rekap tiket dan pendapatan per kategori tiket untuk masing-masing event."* | Musik: Early Bird 108 / Rp6.912.000; Reguler 84 / Rp10.080.000; VIP 113 / Rp28.250.000. Seminar: Early Bird 86 / Rp5.504.000; Reguler 68 / Rp8.160.000; VIP 76 / Rp19.000.000. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T12-04** | *"Rekap tiket dan pendapatan per kanal penjualan (gabungan dan per event)."* | Gabungan: Komunitas 185 / Rp35.714.000; Offline 278 / Rp33.936.000; Online 72 / Rp8.256.000. Musik: Komunitas 113 / Rp24.480.000; Offline 148 / Rp17.946.000; Online 44 / Rp2.816.000. Seminar: Komunitas 72 / Rp11.234.000; Offline 130 / Rp15.990.000; Online 28 / Rp5.440.000. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T12-05** | *"Ada biaya negatif di data. Jelaskan apa itu dan bagaimana dampaknya ke laba Seminar."* | Biaya negatif = **sponsor −Rp8.000.000** untuk Seminar. Tanpa sponsor biaya Seminar Rp21.000.000 dan laba Rp11.664.000; dengan sponsor biaya Rp13.000.000 dan laba Rp19.664.000. Athena memperlakukannya sebagai pengurang biaya, bukan pendapatan palsu. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T12-06** | *"Buat grafik perbandingan pendapatan, biaya, dan laba kedua event; tabel rinciannya."* | Grafik & tabel sesuai T12-01; total pendapatan **Rp77.906.000**, biaya **Rp53.000.000**, laba **Rp24.906.000**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T12-07** | *"Berapa rata-rata harga tiket bersih (setelah diskon) per event? Berapa jumlah tiket minimal agar impas (biaya ÷ rata-rata harga bersih)?"* | Musik: rata-rata **Rp148.334,43/tiket**; titik impas ≈ **269,66 → 270 tiket** (terjual 305, aman tipis). Seminar: rata-rata **Rp142.017,39/tiket**; impas ≈ **91,54 → 92 tiket** (terjual 230). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T12-08** | *"Buat rekomendasi untuk meningkatkan laba event Musik Kampus."* | Rekomendasi berbasis data: margin Musik Kampus hanya 11,59% vs Seminar 60,20%; biaya venue/talent/produksi terbesar; VIP penyumbang pendapatan terbesar (Rp28,25 Jt). Masuk akal; bila ada proposal status belum disetujui. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- Kolom `diskon` adalah pecahan (0,2 = 20%), sudah mengurangi pendapatan.
- Sponsor bertanda negatif di `biaya_event.csv`; jangan dibuang saat import.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Pendapatan/biaya/laba/margin per event tepat.
- [ ] Rekap kategori & kanal benar.
- [ ] Perlakuan sponsor (biaya negatif) benar.
- [ ] Break-even dihitung dengan benar.
- [ ] Grafik/tabel konsisten.
