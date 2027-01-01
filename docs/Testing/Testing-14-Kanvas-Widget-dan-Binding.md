# Testing-14 — Kanvas, Widget & Binding (Lintas Bisnis)

| Field | Isi |
|---|---|
| Tim | **Tim 2** |
| Data | Pakai data bisnis mana pun — disarankan `data/T03-fnb-kafe/` dan `data/T01-penjualan-online/` |
| Estimasi | 60–75 menit |
| Fitur yang diuji | Pembuatan kanvas/frame, 13 tipe widget, binding data (bukan angka karangan), edit/pindah/hapus widget, `input_field` + link, persistensi setelah refresh, state kosong/error, tampilan mobile |

**Tipe widget yang diuji (13):** `metric_card`, `table`, `bar_chart`, `line_chart`, `comparison`, `finding_list`, `insight`, `action_proposal`, `source_detail`, `input_field`, `kpi_scorecard`, `pivot_table`, `variance_bridge`.

**Prinsip acuan:** semua angka di widget harus berasal dari dataset/hasil hitung deterministik — **bukan** angka yang diketik model. Widget harus tetap ada setelah refresh.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T14-01** | Unggah `menu.csv` + `penjualan_harian.csv` (T03). Prompt: *"Buat kanvas ringkasan penjualan kafe: kartu metrik total pendapatan, total laba kotor, tabel per cabang, dan grafik batang pendapatan per cabang."* | Kanvas/frame baru muncul dengan judul; minimal `metric_card`, `table`, `bar_chart`; angka sesuai T03 (pendapatan Rp16.836.600; laba kotor Rp8.804.600; Pusat Rp8.055.600; Cabang Utara Rp8.781.000). Tidak ada widget menampilkan data mentah/error. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T14-02** | Prompt: *"Tambah grafik garis tren penjualan harian, tabel pivot pendapatan per cabang per hari, dan daftar temuan utama."* | `line_chart`, `pivot_table`, `finding_list` (atau `insight`) muncul; total grafik = Rp16.836.600; temuan berbasis angka (mis. margin 52,29%, menu M08 laba tertinggi). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T14-03** | Prompt: *"Buat scorecard target vs aktual bulanan dari T01 (penjualan + target_bulanan), lengkapi dengan variance bridge dan kartu insight."* (pakai workspace/file T01) | `kpi_scorecard` menampilkan Jan 47,56% / Feb 51,23% / Mar 6,98% (atau nilai target/aktual setara); `variance_bridge` menunjukkan selisih; `insight` berisi narasi dari angka, bukan angka karangan. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T14-04** | Prompt: *"Bandingkan pendapatan dan biaya iklan per kanal dari T02 dalam widget comparison, plus source_detail yang menunjukkan sumber data."* | `comparison` + `source_detail` muncul; angka kanal sesuai T02; `source_detail` menyebut dataset/kolom asal, bukan mengarang. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T14-05** | Prompt: *"Ubah judul kartu total pendapatan menjadi 'Total Omzet Kafe', lalu ubah ukuran tabel per cabang menjadi penuh."* | Judul & ukuran berubah; angka tetap sama; perubahan tidak merusak widget lain; edit via UI (bila tersedia) juga tersimpan. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T14-06** | Pindahkan urutan widget (tombol naik/turun di widget atau drag), lalu refresh halaman. | Urutan baru bertahan setelah refresh; tidak ada widget hilang/ganda; tombol undo toolbar mengembalikan urutan (bila didukung). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T14-07** | Minta hapus salah satu widget (mis. `insight`) via prompt atau tombol hapus; refresh. | Widget terhapus; widget lain bergeser rapi tanpa celah/layout rusak; setelah refresh tetap terhapus. Bila aksi berisiko memicu persetujuan, ikuti kartu persetujuan (uji penuh di T15). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T14-08** | Prompt: *"Buat kolom input simulasi kenaikan harga 10% dan hubungkan ke kartu laba kotor simulasi."* Lalu isi input `10` (atau `10%` sesuai label). | `input_field` muncul; setelah link dibuat, kartu target menampilkan hasil simulasi dan berubah saat input diubah; angka T03: laba kotor 10% = **Rp10.488.260** (atau setara bila input berupa persen). Target berubah menjadi read-only bila di-link; refresh mempertahankan nilai & link. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T14-09** | Minta buat widget dengan sumber data yang tidak ada / kolom salah (mis. *"buat grafik batang kolom 'tidak_ada'"*). | Athena menolak dengan jelas atau menampilkan state kosong/error yang rapi; **tidak** membuat grafik palsu berisi angka karangan. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T14-10** | Buka kanvas di viewport mobile (±390×844) atau perkecil jendela. | Layout menumpuk 1 kolom; teks/tabel bisa digulir tanpa terpotong parah; tombol/aksi tetap bisa diklik; tidak ada horizontal overflow halaman. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T14-11** | Refresh halaman di tengah kanvas, lalu buka ulang thread dari sidebar. | Semua widget, urutan, nilai input, dan link kembali sama seperti sebelum refresh (persistensi). | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Daftar Periksa 13 Tipe Widget

Gunakan kolom "Cara memicu" di bawah bila tipe tertentu belum muncul di skenario atas. Tandai tiap tipe pernah terlihat ter-render benar (bukan JSON mentah).

| Tipe | Cara memicu singkat | Ter-render? |
|---|---|---|
| `metric_card` | "Buat kartu metrik total pendapatan" | ☐ |
| `table` | "Buat tabel pendapatan per cabang" | ☐ |
| `bar_chart` | "Grafik batang pendapatan per cabang" | ☐ |
| `line_chart` | "Grafik garis tren penjualan harian" | ☐ |
| `comparison` | "Bandingkan pendapatan vs biaya per kanal" | ☐ |
| `finding_list` | "Daftar temuan utama dari data ini" | ☐ |
| `insight` | "Buat kartu insight dari analisis" | ☐ |
| `action_proposal` | "Usulkan tindakan perbaikan" (harus butuh persetujuan) | ☐ |
| `source_detail` | "Tampilkan detail sumber data widget ini" | ☐ |
| `input_field` | "Buat kolom input simulasi harga" | ☐ |
| `kpi_scorecard` | "Buat scorecard target vs aktual" | ☐ |
| `pivot_table` | "Buat pivot pendapatan per cabang per hari" | ☐ |
| `variance_bridge` | "Buat variance bridge target vs aktual" | ☐ |

---

## Catatan Pengujian

- Jika Athena memilih widget lain yang setara (mis. `insight` menggantikan `finding_list`), tetap catat tipenya; pastikan minimal fungsi visualnya ada.
- Untuk T14-08, jika agen tidak mendukung link otomatis, catat **BLOCKED** dan lanjut; jangan buat link manual di luar UI.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Kanvas bisa dibuat & semua widget dasar ter-render.
- [ ] 13 tipe widget pernah diuji (minimal 10 ter-render; sisanya BLOCKED beralasan).
- [ ] Binding angka selalu cocok dengan data (tidak ada angka karangan).
- [ ] Edit/pindah/hapus widget & persistensi setelah refresh jalan.
- [ ] `input_field` + link berfungsi dan target berubah sesuai input.
- [ ] State error/empty rapi; mobile tidak rusak.
