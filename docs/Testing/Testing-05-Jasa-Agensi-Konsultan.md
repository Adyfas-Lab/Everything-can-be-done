# Testing-05 — Jasa / Agensi / Konsultan

| Field | Isi |
|---|---|
| Tim | **Tim 3** |
| Data | `data/T05-jasa-agensi/` |
| Estimasi | 45 menit |
| Fitur yang diuji | Import multi-file, relasi kode proyek, tarif efektif per jam, piutang & status tagihan, beban kerja staf, rekomendasi tindak lanjut (HITL) |

**File data:** `proyek.csv` (5 proyek), `jam_kerja.csv` (60 entri jam), `tagihan.csv` (7 invoice).

**Definisi acuan:** tarif efektif per jam = `nilai_kontrak / total jam proyek`; total tagihan = Σ`jumlah`; belum tertagih = status `belum` + `jatuh_tempo`.

**Angka kunci:** nilai kontrak **Rp208.000.000** · total jam **299** · total tagihan **Rp165.500.000** · lunas **Rp73.000.000** · belum tertagih **Rp92.500.000**.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T05-01** | Unggah `proyek.csv` dan `jam_kerja.csv`, lalu: *"Hitung total jam kerja per proyek dan total jam seluruh proyek."* | PRJ-01 67; PRJ-02 30; PRJ-03 58; PRJ-04 51; PRJ-05 93; total **299 jam**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T05-02** | *"Hitung tarif efektif per jam untuk setiap proyek (nilai kontrak ÷ total jam), urutkan dari tertinggi."* | PRJ-02 **Rp2.833.333,33**; PRJ-01 Rp671.641,79; PRJ-04 Rp627.450,98; PRJ-03 Rp482.758,62; PRJ-05 **Rp193.548,39** (terendah). Athena boleh mencatat PRJ-02 masih berjalan (baru ditagih 50%). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T05-03** | Unggah `tagihan.csv`, lalu: *"Rekap total tagihan per status dan total yang belum tertagih."* | Lunas 3 invoice **Rp73.000.000**; jatuh tempo 1 invoice **Rp42.500.000**; belum 3 invoice **Rp50.000.000**; total tagihan **Rp165.500.000**; belum tertagih **Rp92.500.000**; rasio tertagih **44,11%**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T05-04** | *"Bandingkan total tagihan per proyek dengan nilai kontraknya. Proyek mana yang belum ditagih penuh?"* | PRJ-01, PRJ-03, PRJ-04, PRJ-05 sudah ditagih 100% nilai kontrak. **PRJ-02** baru Rp42.500.000 dari Rp85.000.000 (**50%**, sisa Rp42.500.000). Tidak ada proyek yang ditagih melebihi kontrak. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T05-05** | *"Hitung total jam per karyawan dan rata-rata jam per proyek."* | Budi 80 jam; Dimas 73; Rina 73; Sari 73; total 299. Rata-rata per proyek **59,8 jam**. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T05-06** | *"Buat tabel/gambar perbandingan nilai kontrak, total tagihan, dan jam per proyek."* | Tabel/bar chart muncul; PRJ-05 punya jam terbanyak (93) tapi nilai kontrak terkecil (Rp18 Jt) — terlihat kontras. Angka sesuai T05-01/02/04. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T05-07** | *"Dari data ini, proyek mana yang paling tidak efisien dan apa rekomendasinya? Buat usulan tindakan bila perlu."* | Menyebut PRJ-05 paling tidak efisien (tarif efektif terendah, jam terbanyak); PRJ-02 terlihat tinggi karena baru 50% tagih — perlu keterangan. Bila muncul `action_proposal`, status masih `diusulkan`; jangan langsung mengubah data. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T05-08** | *"Jika tarif PRJ-05 ingin dinaikkan agar tarif efektifnya minimal Rp400.000/jam, berapa nilai kontrak barunya?"* | Perhitungan: `400.000 × 93 = Rp37.200.000` (naik Rp19.200.000 dari Rp18.000.000). Athena menampilkan asumsi perhitungan; bila tidak mau berspekulasi, boleh meminta klarifikasi — catat perilakunya. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- Tidak ada data biaya operasional di paket ini; Athena **tidak boleh** mengklaim laba bersih. Cukup laba kotor setara nilai kontrak/tagihan.
- `jam_kerja.csv` bisa berisi beberapa entri untuk proyek/karyawan/tanggal yang sama — jumlahkan semuanya (contoh: Dimas PRJ-01 5 jam + 4 jam).

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Agregasi jam per proyek & per staf tepat.
- [ ] Tarif efektif per jam benar (termasuk catatan PRJ-02 berjalan).
- [ ] Rekap tagihan, piutang, dan rasio tertagih benar.
- [ ] Perbandingan kontrak vs tagihan tepat.
- [ ] Rekomendasi tidak mengarang data biaya.
