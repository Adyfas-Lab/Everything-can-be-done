# Testing-15 — Form, Record Flow, HITL & Audit (Lintas Bisnis)

| Field | Isi |
|---|---|
| Tim | **Tim 3** |
| Data | Disarankan `data/T04-retail-minimarket/` (stok/penjualan) dan `data/T03-fnb-kafe/` (penjualan kafe) |
| Estimasi | 60–75 menit |
| Fitur yang diuji | Form input + submit baris baru, validasi, record flow untuk tabel lama (pilih pertahankan riwayat vs arsip), persetujuan HITL (Setuju / Ubah / Batalkan), hapus kanvas dengan approval, simpan resep (termasuk overwrite), log audit & undo |

**Prinsip acuan:** tidak ada perubahan data bisnis tanpa persetujuan yang tercatat; keputusan ganda/idempoten ditolak; audit immutable dan undo mengembalikan keadaan sebelumnya.

---

## Skenario

| ID | Langkah & prompt | Hasil diharapkan | Status |
|---|---|---|---|
| **T15-01** | Unggah `produk_stok.csv` + `penjualan.csv` (T04), lalu: *"Buat form untuk mencatat penjualan baru (tanggal, SKU, qty) dan tampilkan tabel penjualan yang ikut ter-update."* | Form (`input_field` + tombol submit) muncul; isi 1 baris valid (mis. `2026-04-15`, `SKU-001`, qty `2`) → submit sukses; baris baru masuk tabel penjualan; **qty total naik dari 79 menjadi 81**; tidak ada data lain berubah. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T15-02** | Di form yang sama, submit dengan qty kosong, `0`, negatif, atau teks. | Validasi menolak dengan pesan jelas; tidak ada baris tersimpan; total qty tetap (79 atau 81 sesuai langkah sebelumnya); form tetap bisa dipakai. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T15-03** | Prompt: *"Ubah tabel produk_stok menjadi alur record/form baru saya, pertahankan riwayat data lama."* Jawab pertanyaan pilihan yang muncul dengan **pertahankan riwayat**. | Muncul pertanyaan/kartu keputusan (bukan langsung menimpa); setelah dipilih: data lama tetap bisa dilihat/dipertahankan, form siap menerima input baru, tidak ada baris lama hilang. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T15-04** | Ulangi skenario serupa di thread/kanvas lain, pilih opsi **arsipkan/hapus riwayat** (ganti tabel). | Pilihan tercatat; data lama diarsipkan/dihapus sesuai label yang dipilih; outcome yang ditampilkan menyebut jumlah baris yang diarsipkan; tidak ada data hilang tanpa keputusan eksplisit. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T15-05** | Minta: *"Usulkan tindakan perbaikan untuk stok rendah."* (atau usulan restock). Sebelum klik apa pun, cek data. | Kartu `action_proposal` muncul; status **diusulkan**; data belum berubah sebelum keputusan. Catat target/parameter usulan. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T15-06** | Klik **Batalkan / Tolak** pada kartu usulan. | Status menjadi ditolak; tidak ada perubahan data; tidak ada audit perubahan yang bisa di-undo (atau audit mencatat keputusan tanpa mutasi). Refresh: status tetap ditolak. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T15-07** | Buat usulan lagi, klik **Ubah**, ubah salah satu parameter (mis. jumlah/target), lalu **Simpan** dan **Setuju**. | Parameter berubah tersimpan; setelah Setuju baru aksi dieksekusi; audit mencatat nilai sesudah; tombol undo tersedia di log audit. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T15-08** | Setelah T15-07, buka **Log audit** (panel audit) lalu klik **Batalkan** pada entri perubahan tersebut. | Data kembali ke keadaan sebelum perubahan; entri audit menandai sudah dibatalkan; klik undo kedua tidak tersedia/ditolak; refresh mempertahankan keadaan ter-undo. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T15-09** | Minta: *"Hapus kanvas ini."* | Agen meminta persetujuan (`request_decision`/kartu approval dengan target hapus kanvas). Sebelum disetujui kanvas **masih ada**. Klik Setuju/Hapus kanvas → baru terhapus; klik Batalkan → kanvas tetap ada. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T15-10** | Minta: *"Simpan rumus laba kotor kafe sebagai resep bernama 'laba_kotor_kafe'."* Lalu minta simpan ulang dengan definisi berbeda ke nama sama. | Simpan pertama sukses (tanpa mengubah data); simpan ulang memicu **persetujuan** karena overwrite; setelah Setuju resep versi baru dipakai; `use_recipe` menghasilkan angka sesuai definisi (mis. Rp8.804.600 untuk T03). Batalkan → definisi lama tetap. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |
| **T15-11** | Refresh halaman setelah form submit, lalu buka ulang thread. | Baris form yang disubmit tetap ada; total ter-update konsisten; form tidak mengunci diri; log audit tetap tampil. | ☐ Lulus ☐ Gagal ☐ Blocked ☐ Belum |

---

## Catatan Pengujian

- Untuk T15-01, jika form belum bisa dibuat otomatis oleh agen, catat **BLOCKED** + screenshot; jangan mengisi data manual lewat database.
- Semua tombol keputusan memakai label UI aktual: **Setuju**, **Ubah** → **Simpan**, **Batalkan** (pada kartu persetujuan) dan **Batalkan** (pada undo audit).
- Uji keputusan ganda: setelah Setuju/Batalkan, jangan ada tombol aksi yang masih bisa mengeksekusi dua kali.

### Laporan Temuan

| ID | Severity | Ringkasan | Bukti | Status |
|---|---|---|---|---|
| | | | | |

### Ceklis Lulus

- [ ] Form submit menambah baris & memperbarui analisis.
- [ ] Validasi input salah menolak tanpa menyimpan.
- [ ] Pilihan record flow (riwayat vs arsip) dihormati.
- [ ] Setuju/Ubah/Batalkan bekerja; tidak ada eksekusi sebelum approval.
- [ ] Hapus kanvas menunggu persetujuan.
- [ ] Overwrite resep menunggu persetujuan.
- [ ] Audit & undo benar, hanya sekali, persist setelah refresh.
