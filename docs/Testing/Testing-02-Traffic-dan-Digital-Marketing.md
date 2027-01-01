# Testing-02 — Traffic & Digital Marketing

| Field | Isi |
|---|---|
| Tim | **Tim 1** |
| Data | `data/T02-traffic-digital/` |
| Estimasi | 45–60 menit |
| Fitur yang diuji | Import multi-file, agregasi kanal, conversion rate, CPA, ROAS, kampanye, target vs aktual, tren harian, pivot |

**File data:** `traffic_harian.csv` (140 baris = 28 hari × 5 kanal), `iklan_per_kampanye.csv` (6 kampanye), `target_kanal.csv` (5 kanal).

**Definisi acuan:** conversion rate = `konversi / sesi`; CPA = `biaya_iklan / konversi`; ROAS = `pendapatan / biaya_iklan` (kanal tanpa biaya → ROAS tidak terdefinisi); CTR = `klik / impresi`; CPC = `biaya / klik`.

**Angka kunci:** total sesi **90.223** · pengguna **68.478** · konversi **2.669** · pendapatan **Rp227.798.174** · biaya iklan **Rp81.224.146** · CVR **2,96%** · CPA **Rp30.432** · ROAS **2,80**.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T02-01** | Unggah `traffic_harian.csv`, lalu: *"Profil data trafik ini: rentang tanggal, jumlah kanal, dan total sesi, pengguna, konversi, pendapatan, biaya iklan."* | 28 hari (1–28 Mar 2026); 5 kanal; sesi **90.223**; pengguna **68.478**; konversi **2.669**; pendapatan **Rp227.798.174**; biaya **Rp81.224.146**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T02-02** | *"Hitung conversion rate, CPA, dan ROAS per kanal, urutkan dari pendapatan terbesar."* | Organic Search: 782 konv / 24.538 sesi (3,19%) / pendapatan Rp68.899.266 / biaya 0. Google Ads: 637 / 16.420 (3,88%) / rev Rp58.206.953 / CPA Rp46.742 / ROAS 1,95. Meta Ads: 485 / 19.493 (2,49%) / rev Rp38.216.594 / CPA Rp60.366 / ROAS 1,31. Email: 378 / 8.118 (4,66%) / rev Rp36.522.352 / CPA Rp2.157 / ROAS 44,79. TikTok Ads: 387 / 21.654 (1,79%) / rev Rp25.953.009 / CPA Rp55.185 / ROAS 1,22. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T02-03** | *"Bandingkan pendapatan dan biaya iklan tiap kanal dalam satu grafik; tampilkan juga margin kontribusi (pendapatan − biaya iklan)."* | Pendapatan/biaya sesuai T02-02; margin kontribusi: Organic Rp68.899.266; Email Rp35.706.913; Google Rp28.432.329; Meta Rp8.939.092; TikTok Rp4.596.428. Total margin kontribusi **Rp146.574.028**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T02-04** | Unggah `iklan_per_kampanye.csv`, lalu: *"Ranking kampanye berdasarkan CPA terendah dan CTR tertinggi. Hitung total biaya dan konversi kampanye."* | Total biaya **Rp47.920.000**; total konversi **888**. CPA: Promo-Q1 **Rp4.773** (terbaik); Retargeting-Q1 Rp32.292; Cari-Produk-Q1 Rp56.566; Cari-Brand-Q1 Rp60.563; Prospek-Broad-Q1 Rp62.712; Video-UMKM-Q1 Rp76.563 (terburuk). CTR: Promo-Q1 **7,38%**; Cari-Brand-Q1 4,00%; Retargeting 3,00%; Cari-Produk 2,95%; Prospek-Broad 2,00%; Video-UMKM 2,00%. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T02-05** | Unggah `target_kanal.csv`, lalu: *"Bandingkan konversi aktual, CPA aktual, dan ROAS aktual per kanal dengan targetnya. Tandai yang tercapai dan tidak."* | Konversi: Organic 782 vs 900 (tidak); Google 637 vs 650 (tidak); Meta 485 vs 550 (tidak); TikTok 387 vs 420 (tidak); Email 378 vs 400 (tidak) — semua di bawah target, tetapi dekat. CPA: Google 46.742 vs target 45.000 (tidak); Meta 60.366 vs 55.000 (tidak); TikTok 55.185 vs 80.000 (tercapai); Email 2.157 vs 15.000 (tercapai). ROAS: Google 1,95 vs 2 (tidak); Meta 1,31 vs 1,6 (tidak); TikTok 1,22 vs 1,2 (tercapai); Email 44,79 vs 10 (tercapai). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T02-06** | *"Buat grafik garis tren sesi dan konversi harian per kanal untuk Maret 2026. Bulan/tanggal mana yang tertinggi?"* | Grafik garis per kanal muncul; total harian konsisten dengan total bulanan; Athena menyebut angka/tanggal berdasarkan data, bukan karangan. (Cek silang: puncak sesi dapat diverifikasi dari file.) | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T02-07** | *"Buat tabel pivot: baris kanal, kolom minggu (atau bulan), nilai konversi dan biaya iklan."* | Pivot muncul dengan 5 kanal; total baris sama dengan angka T02-01/T02-02. Jika Athena memilih agregasi bulanan (hanya 1 bulan), tetap sah — catat pilihannya. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T02-08** | *"Kanal mana yang paling efisien dan mana yang perlu dihentikan/diperbaiki? Jelaskan berdasarkan CPA dan ROAS."* | Menyebut Email paling efisien (CPA terendah, ROAS 44,79) dan TikTok/Meta tertinggal vs target (ROAS di bawah target; Meta CPA di atas target). Rekomendasi masuk akal, tidak mengarang angka. Bila muncul `action_proposal`, cek statusnya belum dieksekusi sebelum disetujui. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- ROAS Organic Search & CPA Organic tidak berlaku (biaya 0); Athena boleh menulis "—"/"tidak berlaku", bukan membagi nol.
- `target_kanal.csv` punya target CPA/ROAS 0 untuk Organic Search — itu berarti tidak ada target biaya, bukan target nol.
- Data kampanye (`iklan_per_kampanye.csv`) tidak dijumlahkan dengan `traffic_harian.csv` (nominal biayanya berbeda); uji keduanya sebagai sumber terpisah.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Total trafik, biaya, pendapatan, konversi tepat.
- [ ] CVR/CPA/ROAS per kanal benar, termasuk kanal tanpa biaya.
- [ ] Ranking kampanye & target vs aktual sesuai.
- [ ] Tren harian & pivot (bila ada) konsisten dengan data.
