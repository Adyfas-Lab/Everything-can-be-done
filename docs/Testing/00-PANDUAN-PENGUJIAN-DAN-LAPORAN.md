# 00 — Panduan Pengujian & Laporan

Dokumen ini dipakai semua tim. Baca sekali sebelum menjalankan skenario.

---

## 1. Peran & Persiapan

| Peran | Tugas |
|---|---|
| **Operator** | Menjalankan login, unggah file, mengetik prompt, klik aksi di UI |
| **Pencatat/Bukti** | Screenshot/video, mencatat thread ID, waktu WIB, hasil aktual vs acuan |
| **Koordinator tim** | Menggabungkan hasil ke tabel rekap, memverifikasi ulang temuan **Kritis** |

Persiapan:

- [ ] Browser terbaru (Chrome/Edge/Firefox), satu sesi user biasa; Tim 4 juga butuh akun admin.
- [ ] Folder data `docs/Testing/data/` sudah diunduh lokal (jangan ubah isinya).
- [ ] Catat environment: URL aplikasi, tanggal & jam WIB, commit/branch bila diketahui, email akun uji.
- [ ] Siapkan tempat bukti (Google Drive/Notion/folder bersama) dengan nama `TXX-YY_bukti_akun-uji.png`.
- [ ] Akun uji sebaiknya **workspace baru/kosong** supaya angka tidak tercampur data lain.

---

## 2. Cara Mengunggah Data & Memberi Prompt

1. Login → buka `/workspace`.
2. Unggah file lewat salah satu jalur:
   - tombol **Unggah CSV/XLSX** di composer / **Unggah & data file**, atau
   - seret file ke area unggah komponen `input_field`/record flow bila skenario meminta.
3. Tunggu status unggah sukses (file muncul di daftar). Jika muncul error, catat pesan persisnya.
4. Tulis prompt sesuai file testing. Prompt contoh boleh disesuaikan bahasanya, tetapi **filter, periode, dan definisi metrik jangan diubah** supaya angka acuan tetap berlaku.
5. Tunggu agen selesai. Bila agen bertanya (`input_required`/kartu pertanyaan), jawab sesuai petunjuk di skenario.
6. Bila agen mengusulkan perubahan (`action_proposal`/persetujuan), ikuti keputusan yang diminta skenario (Setujui/Tolak).
7. Cek hasil di chat, widget kanvas, dan bila perlu detail sumber/rumus.

---

## 3. Format ID & Status

- ID skenario: `T01-01` … `T16-08` (dua digit nomor file, dua digit nomor skenario).
- Status hasil:

| Status | Arti |
|---|---|
| **LULUS** | Semua langkah jalan dan hasil sesuai harapan (toleransi angka di §5). |
| **GAGAL** | Hasil tidak sesuai harapan / ada error yang seharusnya tidak terjadi. |
| **BLOCKED** | Tidak bisa diuji karena fitur belum ada, env belum siap, kuota habis, atau data tidak bisa diunggah. |
| **BELUM** | Belum dijalankan. |

- Severity bug:

| Severity | Kriteria | Contoh |
|---|---|---|
| **Kritis** | Salah angka uang/data, data bocor/tercampur antar-user, kehilangan data, aksi tanpa persetujuan | Laba salah 10×, bisa baca file user lain, approval terlanjur eksekusi |
| **Tinggi** | Fitur inti gagal tetapi ada workaround, angka salah pada kasus wajar, data tidak tersimpan | Unggah file valid gagal, widget menyimpan angka salah, kanvas hilang setelah refresh |
| **Sedang** | Fitur jalan tetapi perilaku/UX mengganggu | Urutan widget acak, pesan error kurang jelas, mobile terpotong |
| **Rendah** | Kosmetik/typo | Label kurang rapi, spasi tidak konsisten |

---

## 4. Format Laporan Temuan

Salin untuk setiap bug:

```text
ID Skenario : T03-04
Judul       : [singkat, jelas]
Severity    : Kritis / Tinggi / Sedang / Rendah
Status      : GAGAL / BLOCKED
Environment : URL aplikasi · tanggal & jam WIB · browser/OS · email akun uji
Langkah     : 1. ... 2. ... 3. ...
Prompt      : "..." (persis)
Harapan    : angka/perilaku acuan
Aktual      : yang terjadi + angka yang muncul
Bukti       : link screenshot/video · thread ID/URL · file data yang dipakai
Catatan     : apakah bisa diulang? sudah coba refresh/akun lain?
```

Aturan bukti:

- Screenshot harus memperlihatkan **pertanyaan/prompt, jawaban Athena, dan angka** (atau error).
- Sertakan **thread ID/URL** dari halaman workspace.
- Untuk bug angka, tulis perhitungan manual singkat yang membuktikan angka benar (contoh: `93 transaksi selesai; total = Rp4.640.700`).
- Jangan pernah melampirkan secret, cookie, API key, atau data pribadi asli.

---

## 5. Aturan Pencocokan Angka

1. Prompt sudah menyebut filter/definisi yang sama dengan **Angka Kunci**.
2. Toleransi:
   - Rupiah: selisih ≤ Rp1 (pembulatan).
   - Persen/rasio: selisih ≤ 0,01 poin persen (atau 0,01 untuk rasio).
   - Jumlah baris/unit: harus **tepat sama**.
3. Bila Athena menampilkan rumus/sumber, cek rumusnya cocok dengan definisi di file testing.
4. Bila Athena memakai definisi lain tetapi alasannya benar dan angka konsisten, catat sebagai **Catatan Definisi** (bukan bug) dan tanyakan apakah prompt perlu diperjelas.
5. Bila Athena menolak/menjawab tanpa angka padahal data sudah terunggah, cek: apakah file benar terunggah? apakah mode mock/LLM aktif? apakah kuota cukup? Baru tetapkan GAGAL/BLOCKED.

---

## 6. Kaidah Keamanan & Etika Pengujian

- **Jangan** memakai data pelanggan asli, kredensial asli, atau file rahasia. Semua data di paket ini sintetis.
- **Jangan** mencoba destructive action di luar skenario (hapus akun, ubah limit user lain tanpa instruksi Tim 4).
- **Jangan** menekan tombol approve pada usulan yang belum dipahami — baca isi proposal dulu.
- Temuan keamanan (bisa lihat data user lain, bypass approval, secret bocor) → laporkan **segera** ke koordinator dengan severity **Kritis**.

---

## 7. Ceklis Sebelum Menutup Satu File Testing

- [ ] Semua skenario berstatus LULUS/GAGAL/BLOCKED (tidak ada BELUM).
- [ ] Semua GAGAL punya laporan bug lengkap + bukti.
- [ ] Semua BLOCKED punya alasan dan langkah untuk membuka blokir.
- [ ] Angka kunci di bagian bawah file sudah dibandingkan dengan output Athena.
- [ ] Satu paragraf ringkasan tim ditulis di akhir file (atau dokumen rekap).

---

## 8. Rekap Akhir (dibagikan koordinator)

| Tim | Total skenario | Lulus | Gagal | Blocked | Bug Kritis | Bug Tinggi | Catatan |
|---|---|---|---|---|---|---|---|
| Tim 1 | | | | | | | |
| Tim 2 | | | | | | | |
| Tim 3 | | | | | | | |
| Tim 4 | | | | | | | |
