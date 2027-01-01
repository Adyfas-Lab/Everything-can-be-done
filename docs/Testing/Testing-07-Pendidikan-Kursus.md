# Testing-07 — Pendidikan & Kursus

| Field | Isi |
|---|---|
| Tim | **Tim 4** |
| Data | `data/T07-pendidikan-kursus/` |
| Estimasi | 45 menit |
| Fitur yang diuji | Import 3 file, rekap SPP per status/bulan, tunggakan per siswa, kehadiran, proporsi program, rekomendasi penagihan |

**File data:** `siswa.csv` (40 siswa), `pembayaran_spp.csv` (102 baris = 3 bulan), `kehadiran.csv` (60 baris).

**Definisi acuan:** total tagihan = Σ`jumlah`; tertagih = Σ`jumlah` status `lunas`; tunggakan = `telat` + `belum`; tingkat kehadiran = baris `hadir` ÷ total baris kehadiran.

**Angka kunci:** 40 siswa (34 aktif, 3 lulus, 3 berhenti) · SPP total **Rp55.800.000** · lunas **Rp38.900.000** · tunggakan **Rp16.900.000** · kehadiran **88,33%**.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T07-01** | Unggah `siswa.csv`, lalu: *"Rekap jumlah siswa per status dan per program."* | Status: aktif 34; lulus 3; berhenti 3. Program: PRG-01 9; PRG-02 10; PRG-03 11; PRG-04 10. Total 40. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T07-02** | Unggah `pembayaran_spp.csv`, lalu: *"Rekap jumlah baris dan nominal SPP per status (lunas, telat, belum). Berapa total tunggakan?"* | Lunas 72 baris **Rp38.900.000**; telat 20 baris **Rp11.700.000**; belum 10 baris **Rp5.200.000**; total tagihan **Rp55.800.000**; tunggakan **Rp16.900.000**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T07-03** | *"Berapa total tagihan SPP per bulan? Apakah konsisten?"* | Januari Rp18.600.000; Februari Rp18.600.000; Maret Rp18.600.000 → konsisten. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T07-04** | *"Siapa siswa dengan tunggakan terbesar? Tampilkan 5 teratas beserta nominalnya."* | S002 **Rp1.500.000**; S010 **Rp1.500.000**; S007 Rp1.100.000; S020 Rp1.100.000; S026 Rp1.100.000. Ada **23 siswa** dengan tunggakan > 0. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T07-05** | Unggah `kehadiran.csv`, lalu: *"Hitung tingkat kehadiran keseluruhan dan jumlah hadir/izin/alfa."* | Total 60 baris; hadir 53; izin 4; alfa 3; tingkat kehadiran **88,33%**. Siswa dengan alfa: S016, S015, S013 (masing-masing 1). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T07-06** | *"Gabungkan siswa dan pembayaran: tampilkan siswa aktif dengan tunggakan, beserta program dan kelasnya."* | Jumlah siswa dengan tunggakan tetap 23 (semua yang berstatus aktif; boleh dicek). Tabel memuat nama/kelas/program + nominal tunggakan; tidak ada siswa ganda. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T07-07** | *"Buat grafik proporsi siswa per program dan grafik pendapatan SPP lunas vs tunggakan per bulan."* | Grafik/tabel muncul; angka per program & per bulan sesuai T07-01/T07-03; total lunas vs tunggakan sesuai T07-02. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T07-08** | *"Berikan rekomendasi prioritas penagihan untuk sekolah ini."* | Prioritas berbasis data (tunggakan terbesar S002/S010; 23 siswa menunggak; tingkat kehadiran 88,33%). Bila mengusulkan tindakan, status `action_proposal` belum tereksekusi sebelum disetujui. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- `pembayaran_spp.csv` punya 34 NIS × 3 bulan = 102 baris; `siswa.csv` 40 siswa (6 siswa lulus/berhenti tidak punya tagihan SPP pada periode ini). Jangan menghitung 40 × 3 = 120.
- Kolom `tanggal_bayar` kosong untuk status `belum` — bukan data hilang yang aneh.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Rekap siswa, program, dan SPP tepat.
- [ ] Tunggakan per siswa & total benar.
- [ ] Kehadiran benar (53/60).
- [ ] Join siswa–SPP tidak menggandakan baris.
- [ ] Rekomendasi berbasis angka, bukan karangan.
