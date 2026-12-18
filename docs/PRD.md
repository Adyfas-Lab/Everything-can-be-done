# PRD — LabaPasti (nama kerja)

**Agen AI yang menjaga estimasi laba penjual online tetap akurat, dari pesanan masuk sampai dana benar-benar cair.**

| Field | Isi |
|---|---|
| Produk | LabaPasti (nama kerja, bisa diganti) |
| Kompetisi | Tech League 2026/27 — Cabang Software Development |
| Tema | Agentic Era: Human-AI Collaboration in the Digital Economy |
| Tim | Adyfas, Akbar, Ridhan, Satria (4 orang) |
| Tanggal | 18 Desember 2026 |
| Versi | 0.2 — Keputusan: seluruh stack TypeScript, LangGraph versi TS |
| Batas submit Preliminary | 6 Januari 2027, 23.59 WIB (target internal submit: **5 Januari 2027**) |
| Dokumen terkait | `docs/ARCHITECTURE.md` (arsitektur), `docs/MEKANISME-SISTEM.md` (cara kerja lengkap) |
| Catatan tech stack | **Keputusan 18 Des 2026: seluruh arsitektur memakai TypeScript, termasuk LangGraph versi TS.** Pilihan library pendukung di dalam ekosistem TS masih dapat diedit; yang mengikat adalah perilaku & aturan di PRD dan `MEKANISME-SISTEM.md` |

---

## 1. Ringkasan Eksekutif

Penjual online kecil di marketplace sering sudah ramai berjualan tetapi belum tahu keuntungan sebenarnya. Penyebabnya: harga jual dipotong admin, komisi, dan biaya promo platform; uangnya pun baru pasti setelah pesanan selesai dan dana cair. Aplikasi yang ada (Metseller, Labaku, SalesMetriX, Rekapin, Jurnal) sudah bisa menampilkan dashboard laba dari file unggahan, tetapi berhenti di sana: mereka melaporkan angka, bukan menyelidiki selisih dan menyiapkan tindakan.

**LabaPasti** adalah aplikasi web dengan dua area: **chat agen di kiri** dan **kanvas analisis di kanan**. Penjual mengunggah file penjualan dan file income. Agen AI menyusun rencana yang terlihat, memetakan kolom, menanyakan informasi yang kurang (misalnya HPP atau kolom harga yang ambigu), menghitung estimasi laba lewat tool, mencocokkan estimasi dengan uang yang benar-benar masuk, menyelidiki selisih dengan bukti per pesanan, lalu mengusulkan tindakan. **Semua angka dihitung oleh tool, bukan dikarang AI. Semua perubahan data baru dijalankan setelah penjual menyetujui.**

- **Misi:** Membantu penjual online tahu keuntungan yang sebenarnya, kenapa bisa meleset, dan apa yang harus dilakukan.
- **Slogan:** "Omzet bisa ramai, untung harus pasti."
- **Kalimat penutup untuk juri:** "AI yang bekerja, Anda yang memutuskan."
- **Versi pendek untuk tim:** "Dari sudah laku sampai tahu untung."

Tiga pertanyaan yang dijawab produk:

| Pertanyaan penjual | Analisis | Hasil di layar |
|---|---|---|
| "Kira-kira saya untung berapa?" | Estimasi laba dari file penjualan dikurangi HPP, admin, komisi | Kartu & tabel estimasi per produk dan total |
| "Kenapa uang yang masuk beda?" | Cocokkan estimasi dengan file income per nomor pesanan | Daftar pesanan selisih + penyebab + bukti |
| "Terus saya harus apa?" | Cari produk rugi, potongan janggal, dana belum cair | Usulan tindakan yang disetujui penjual dulu |

---

## 2. Latar Belakang Masalah

### 2.1 Masalah

Rangkaian kejadian nyata pada penjual online (divalidasi dari pengalaman kakak Adyfas yang menjual online dan meminta dibuatkan aplikasi penghitung laba):

1. Barang terjual, tetapi penjual belum tahu untung bersihnya karena komisi, admin, dan biaya promo dipotong platform.
2. Uang baru cair setelah pesanan selesai; nilainya bisa berbeda dari perkiraan.
3. Penjual tidak tahu ke mana selisihnya pergi: potongan lebih besar, dana tertahan, retur/batal, atau harga jual produk yang ternyata rugi.
4. Salah ambil keputusan: harga jual terlalu tipis, produk rugi tidak ketahuan, belanja stok salah hitung.

**Batasan ruang lingkup masalah:** penjual online kecil (1 orang pengelola) yang berjualan di marketplace dan mengunduh laporan penjualan serta laporan pencairan dana dalam bentuk CSV/Excel. Fokus MVP hanya pada tiga pertanyaan di atas. Stok, iklan, akuntansi lengkap, dan integrasi API marketplace tidak diselesaikan di MVP.

### 2.2 Target pengguna utama (satu pelanggan utama)

- **Primer:** penjual online kecil–menengah di marketplace (Shopee/Tokopedia/TikTok Shop) yang belum punya pembukuan rapi — diwakili oleh kakak Adyfas sebagai pengguna nyata pertama.
- **Sekunder:** pemilik usaha kecil lain dengan pola "file pesanan + file pencairan dana" yang sama.

### 2.3 Solusi eksisting & celahnya

> Catatan proposal: tulis "fitur ini belum umum ditemukan", jangan "belum ada sama sekali".

| Produk eksisting | Yang ditawarkan | Yang belum digarap |
|---|---|---|
| Metseller | Unggah laporan pesanan & penghasilan, laba harian, stok, kasir | Tidak menyelidiki penyebab selisih per pesanan dan tidak mengeksekusi tindakan |
| Labaku | Untung bersih per produk setelah potongan, iklan, modal | Tetap berhenti di angka; tidak ada agen usul tindakan + approval |
| SalesMetriX | Analitik AI dari file Seller Center, cocokkan dana & pesanan | Tidak ada gerbang persetujuan + audit + undo untuk aksi |
| Rekapin | Potongan, dana tertahan, laba rugi, arus kas, retur, stok | Tidak ada loop agen "selidiki → usulkan → setujui → jalankan → perbaiki estimasi" |
| Jurnal | Akuntansi lengkap, rekonsiliasi, analisis AI | Berat untuk penjual kecil; bukan agen yang memecah tugas dan meminta persetujuan |

**Pembeda LabaPasti:**

1. Menyelidiki kenapa estimasi meleset **per pesanan dengan bukti**, bukan hanya memberi dashboard.
2. Menyiapkan **tindakan konkret** (perbarui tarif potongan, usulkan harga baru, draf komplain) yang baru dijalankan setelah disetujui manusia.
3. **Jejak audit dan undo** untuk setiap aksi yang dijalankan.
4. **Hasil koreksi dipakai lagi** agar estimasi berikutnya lebih akurat.
5. Rencana agen terlihat, agen bertanya saat data kurang, dan memeriksa ulang hasilnya sendiri.

"Analisis data apa saja" **bukan** masalah yang ditonjolkan; itu kemampuan bonus/roadmap yang dibangun dari tool yang sama.

### 2.4 Asumsi yang wajib divalidasi ke kakak & 2–3 penjual lain

| Pertanyaan | Untuk apa |
|---|---|
| Berapa hari dari pesanan masuk sampai dana cair? | Angka latar belakang |
| Pernah selisih antara perkiraan dan uang diterima? Kira-kira berapa? | Bukti masalah |
| Pernah ada produk yang ternyata rugi? | Bukti masalah |
| Berapa jam sebulan untuk menghitung & mencocokkan? | Nilai tambah terukur |
| Format file apa yang diunduh (kolom apa saja, marketplace apa)? | Kalibrasi pemetaan kolom |
| Keputusan apa yang salah karena belum tahu angkanya? | Dampak bisnis |

Catat jawabannya sebagai angka untuk proposal (mis. "3 dari 4 penjual pernah salah hitung laba").

---

## 3. Tujuan & Metrik Keberhasilan

### 3.1 Tujuan produk

1. Penjual bisa menyelesaikan alur **unggah file penjualan → estimasi laba → unggah income → laba pasti → tindakan** tanpa pindah aplikasi.
2. Agen bekerja otonom namun dapat diawasi: rencana, langkah, dan tool call terlihat; agen berhenti bertanya bila informasi kurang; berhenti minta persetujuan sebelum mengubah data.
3. Semua angka dapat dipertanggungjawabkan: setiap angka di kanvas berasal dari hasil tool deterministik dan bisa ditelusuri ke baris data.
4. Tidak ada satu pun perubahan data bisnis yang terjadi tanpa persetujuan eksplisit manusia.

### 3.2 Metrik keberhasilan & acceptance kunci

| Area | Metrik / kriteria | Target |
|---|---|---|
| Agen | Tool call nyata terlihat di UI (trace/plan) | Terlihat di semua alur utama |
| Keamanan HITL | Perubahan data tanpa keputusan user | 0 (diuji otomatis) |
| Akurasi angka | Angka kartu/tabel/grafik = hasil tool | 100% identik; tidak ada angka dari LLM |
| Self-check | Invarian total & jumlah baris lulus pada data uji | 100% |
| Interaksi | Pertanyaan agen saat HPP/kolom ambigu | Tepat bertanya, tidak menebak |
| Demonstrasi | Alur penuh dengan data sintetis | ≤ 5 menit, satu sesi |
| Pengujian | Skenario perintah uji (langsung/ambigu/salah ketik) | ≥ 20 skenario tercatat hasilnya |
| Kompetisi | Selaraskan dengan rubrik Preliminary (lihat 3.3) | Semua indikator terpenuhi |

### 3.3 Pemetaan ke rubrik Preliminary

| Kriteria (bobot) | Fitur/artefak yang menjawab |
|---|---|
| Implementasi Agen AI & Kolaborasi Manusia (25%) | LangGraph tool calling, rencana terlihat, `tanya_pengguna`, self-check, approval gate Setuju/Ubah/Tolak, audit & undo, video demo menampilkan tool call |
| Fungsionalitas & Kualitas Teknis Produk (20%) | Alur end-to-end jalan di deployment, repo publik + README 9 bagian, test & dokumentasi |
| Identifikasi Masalah & Nilai Solusi (20%) | Pelanggan utama nyata (kakak), bukti wawancara, tabel pembanding solusi eksisting, pembeda agen |
| Arsitektur Sistem & Rekayasa Teknis (15%) | `docs/ARCHITECTURE.md`, diagram arsitektur, pemilihan stack, tool terdaftar, guard di kode |
| Rancangan UI/UX & Visual Poster (10%) | Chat + kanvas 3 bagian, template konsisten, poster 1080×1350 + QR |
| Potensi Dampak & Keberlanjutan (10%) | Metrik waktu & akurasi, roadmap pasca-kompetisi |

---

## 4. Ruang Lingkup

### 4.1 Di dalam ruang lingkup — MVP (wajib, P0)

| Kode | Kemampuan |
|---|---|
| F-01 | Unggah file CSV/XLSX (penjualan dan income) + profil kolom otomatis |
| F-02 | Pemetaan kolom ke skema kanonik, dengan pertanyaan bila ambigu & konfirmasi |
| F-03 | Deteksi & penanganan duplikat (identik vs konflik) |
| F-04 | Pertanyaan interaktif agen saat HPP/data kurang; jawaban diingat |
| F-05 | Hitung estimasi laba per pesanan & per produk (omzet − HPP − potongan estimasi) |
| F-06 | Kanvas 3 bagian (Estimasi, Sudah Pasti, Perlu Ditindak) dengan 4 template widget |
| F-07 | Chat agen: rencana terlihat, langkah & status, streaming respons |
| F-08 | Rekonsiliasi file income vs penjualan per nomor pesanan → laba pasti & selisih |
| F-09 | Klasifikasi & investigasi selisih dengan bukti per pesanan |
| F-10 | Usul tindakan: perbarui tarif potongan, usulkan harga baru produk rugi, draf komplain |
| F-11 | Gerbang persetujuan: Setuju / Ubah / Tolak sebelum data diubah |
| F-12 | Eksekusi perubahan, jejak audit, undo |
| F-13 | Self-check / verifikasi hasil sebelum menyajikan hasil final |
| F-14 | Akun demo, data sintetis seed, reset demo, auth |
| F-15 | Penolakan jelas untuk permintaan di luar kemampuan tool; error handling |

### 4.2 Bonus (P1 — dikerjakan hanya jika P0 stabil)

| Kode | Kemampuan |
|---|---|
| B-01 | Permintaan analisis bebas dari data yang sama (mis. "produk mana paling sering diretur?") memakai tool yang ada |
| B-02 | Input penjualan offline lewat chat ("tadi laku 3 kaos, 75 ribu per buah, tunai") → agen ubah jadi tabel → dikonfirmasi sebelum disimpan |
| B-03 | Multi-file penjualan (beberapa kanal/marketplace sekaligus) dengan tarif per kanal |

### 4.3 Di luar ruang lingkup (ditulis di roadmap proposal)

Ekstraksi PDF, canvas bebas drag-and-drop seperti Figma, integrasi API langsung ke marketplace, manajemen stok, data iklan, pembukuan/akuntansi lengkap, multi-pengguna/role, pengiriman komplain otomatis ke platform eksternal, rekomendasi berbasis machine learning.

### 4.4 Bagian proyek lama vs baru (wajib dideklarasikan di proposal)

| Bagian | Status |
|---|---|
| Unggah file penjualan & income, estimasi laba dasar, pencocokan sederhana | **Sudah ada** di aplikasi lama untuk kakak (dasar, belum bernama LabaPasti) |
| Arsitektur agen LangGraph, tool calling, rencana terlihat, tanya pengguna, self-check | **Baru** (dikembangkan 7 Des 2026–6 Jan 2027) |
| Investigasi selisih per pesanan dengan bukti | **Baru** |
| Kanvas template + chat | **Baru** |
| Usul tindakan, approval gate, audit, undo | **Baru** |
| Penggunaan data sintetis & demo | **Baru** |

---

## 5. Pengguna, Peran, dan Hak Akses

| Peran | Deskripsi | Hak |
|---|---|---|
| Penjual (user) | Pemilik akun/workspace | Unggah file, chat, menjawab pertanyaan, menyetujui/mengubah/menolak usulan, melihat audit, undo |
| Agen AI | Pelaksana otonom terbatas | Membaca file, memanggil tool, mengusulkan rencana/tindakan, bertanya — **tidak boleh** mengubah data bisnis tanpa persetujuan |
| Sistem (kode) | Penjaga aturan | Validasi argumen tool, menolak tool tak dikenal, menegakkan approval, menghitung angka, mencatat audit |

MVP: satu pengguna per workspace; akun demo disediakan (`README.md`, kredensial demo).

---

## 6. Alur Utama & Skenario Demo Andalan

### 6.1 Alur end-to-end

```
Penjual unggah file penjualan
  → Agen baca file, rencanakan langkah, tampilkan rencana
  → Agen petakan kolom; jika ambigu bertanya ("Harga Awal atau Harga Setelah Diskon?")
  → HPP belum lengkap? Agen bertanya, penjual menjawab
  → Tool hitung estimasi laba → self-check
  → Kanvas bagian "Estimasi" muncul
Penjual unggah file income
  → Agen petakan kolom, cocokkan per nomor pesanan
  → Self-check → kanvas "Sudah Pasti" diperbarui
  → Ada selisih/dana belum cair/retur/produk rugi?
      → Agen selidiki penyebab dengan bukti per pesanan
      → Agen susun usulan tindakan → kanvas "Perlu Ditindak"
      → Penjual Setuju / Ubah / Tolak
          Setuju/Ubah → tool jalankan aksi + catat audit (bisa di-undo)
          Tolak → tidak ada aksi, alasan dicatat
```

### 6.2 Skenario demo (untuk video & live demo)

Data sintetis: 1 file penjualan (berantakan, ada kolom harga ganda dan duplikat), 1 file income (sebagian pesanan belum cair, satu potongan lebih besar), HPP salah satu produk belum diisi.

1. Penjual: "Hitung untung penjualan bulan ini."
2. Agen menampilkan rencana: baca file → petakan kolom → lengkapi HPP → hitung estimasi → tampilkan kanvas.
3. Agen bertanya kolom mana yang dipakai (`Harga Awal` vs `Harga Setelah Diskon`); penjual memilih.
4. Agen menemukan duplikat & memberi tahu; agen bertanya HPP Topi.
5. Tool menghitung → kartu total estimasi, tabel laba per produk, grafik muncul di kanvas; self-check lulus.
6. Penjual unggah file income. Agen mencocokkan per nomor pesanan.
7. Temuan: estimasi Rp X, laba pasti Rp Y, selisih Rp Z; sebagian besar dari potongan lebih besar di Produk A; ada dana belum cair; Topi ternyata rugi.
8. Agen mengusulkan: perbarui tarif potongan (mis. 8% → 11%), harga baru untuk Topi, draf komplain untuk potongan janggal.
9. Penjual mengubah nominal harga usulan, menyetujui usulan tarif, menolak draf komplain. Hanya yang disetujui dijalankan.
10. Perubahan tercatat di audit; penjual mendemokan undo; estimasi berikutnya memakai tarif terbaru.

> Semua data demo adalah sintetis. Nama pembeli, alamat, dan nomor pesanan asli diganti.

---

## 7. Kebutuhan Fungsional

Prioritas: **P0** wajib MVP, **P1** bonus.

### F-01 — Unggah & profil file (P0)

- Pengguna dapat mengunggah CSV/XLSX sebagai jenis `penjualan` atau `income`.
- Sistem memvalidasi ekstensi/isi (bukan sekadar nama file), batas ukuran (usulan: 5 MB, maks. 5.000 baris), lalu membaca header, tipe, jumlah baris, dan beberapa baris contoh yang disamarkan ke model.
- **Kriteria penerimaan:** file valid terbaca dan profil kolom tampil; file tidak valid/terlalu besar ditolak dengan pesan jelas; isi file tidak pernah dipakai sebagai instruksi ke model.

### F-02 — Pemetaan kolom & konfirmasi (P0)

- Skema kanonik penjualan: `order_id`, `produk`, `qty`, `harga_satuan`, `tanggal`, `status` (opsional: `diskon`, `kanal`).
- Skema kanonik income: `order_id`, `jumlah_bersih`, `potongan_total` (opsional), `tanggal_cair`.
- Agen mengusulkan pemetaan; bila ada kolom ambigu atau wajib hilang, agen bertanya lewat `tanya_pengguna` dengan pilihan, satu pertanyaan per kali.
- **Kriteria:** pemetaan tersimpan setelah jelas; tool hitung menolak berjalan bila kolom wajib belum terpetakan.

### F-03 — Deteksi & penanganan duplikat (P0)

- Baris identik (hash kanonik) → dihapus otomatis, jumlahnya dilaporkan.
- Duplikat konflik (mis. `order_id` + `produk` sama tetapi nominal berbeda) → **tidak** dipilih diam-diam; ditandai dan ditanyakan ke pengguna.
- Pencegahan unggah ganda file yang sama (hash file).

### F-04 — Pertanyaan interaktif & ingatan (P0)

- Agen hanya bertanya untuk hal yang mengubah hasil (HPP kosong, kolom ambigu, duplikat konflik), satu pertanyaan per kali, dengan pilihan bila memungkinkan.
- Jawaban disimpan dan dipakai lagi di sesi berikutnya pada workspace yang sama (mis. HPP tersimpan di master produk).
- **Kriteria:** pada file uji dengan HPP kosong, agen berhenti dan bertanya — tidak menebak; setelah dijawab, perhitungan lanjut tanpa mengulang pertanyaan yang sama.

### F-05 — Hitung estimasi laba (P0)

- Rumus per baris penjualan: `omzet = harga_satuan × qty`, `hpp_total = hpp_produk × qty`, `potongan_estimasi = omzet × tarif_kanal` (tarif + biaya tetap dari pengaturan workspace), `laba_estimasi = omzet − hpp_total − potongan_estimasi`.
- Perhitungan memakai presisi uang (`decimal.js` / integer rupiah), bukan `number` float.
- Output: ringkasan total, per produk, per pesanan; daftar produk rugi.
- **Kriteria:** tool menolak berjalan bila HPP produk yang terjual masih kosong dan mengembalikan daftar produk yang perlu dilengkapi.

### F-06 — Kanvas template (P0)

- Tiga bagian tetap: **Estimasi**, **Sudah Pasti**, **Perlu Ditindak**.
- Empat tipe widget awal: `kartu`, `tabel`, `grafik_batang`, `usulan`.
- Widget hanya menunjuk `sumber` data yang dikenal backend; backend yang mengisi angkanya. AI tidak menulis angka.
- **Kriteria:** tipe/sumber tak dikenal ditolak backend; UI merender konsisten; kanvas bertahan saat reload.

### F-07 — Chat agen & rencana terlihat (P0)

- Sidebar chat kiri: riwayat pesan, indikator langkah agen, streaming jawaban.
- Panel rencana menampilkan daftar tugas dan status (`menunggu`, `berjalan`, `selesai`, `gagal`, `butuh_input`).
- Log tool call dapat dilihat (nama tool, ringkasan argumen, status) untuk membuktikan eksekusi nyata.
- **Kriteria:** setiap tool call nyata tercatat & tampil; agen tidak mengklaim sudah melakukan sesuatu tanpa hasil tool.

### F-08 — Rekonsiliasi income (P0)

- Menggabungkan data penjualan dan income berdasarkan `order_id` (agregasi level pesanan bila penjualan berisi multi-produk).
- Menghasilkan laba pasti per pesanan/produk, total estimasi vs total aktual, dan selisih per pesanan.
- **Kriteria:** total yang cocok, belum cair, retur, dan tidak ditemukan menjumlah tepat ke seluruh pesanan (diuji self-check).

### F-09 — Investigasi selisih & temuan (P0)

Klasifikasi temuan (ditentukan aturan deterministik, penjelasan agen merujuk bukti):

| Klasifikasi | Definisi |
|---|---|
| `cocok` | Selisih dalam toleransi pembulatan (mis. ≤ Rp100) |
| `potongan_lebih_besar` | Potongan aktual melebihi estimasi di luar toleransi |
| `dana_belum_cair` | Pesanan ada di penjualan, belum muncul di income, tidak batal |
| `retur_batal` | Pesanan batal/retur/refund |
| `tidak_ditemukan_di_penjualan` | Ada di income, tidak ada di file penjualan |
| `perlu_ditinjau` | Duplikat konflik atau data tidak konsisten |

Setiap temuan memuat: `order_id`, produk, estimasi, aktual, selisih, dugaan penyebab, referensi bukti (baris data). **Kriteria:** setiap angka penjelasan agen bisa dicocokkan ke hasil tool.

### F-10 — Usul tindakan (P0)

| Jenis aksi | Parameter | Efek setelah disetujui | Dapat di-undo |
|---|---|---|---|
| `perbarui_tarif_potongan` | kanal, tarif baru | Tarif workspace diperbarui untuk estimasi berikutnya | Ya (kembalikan tarif lama) |
| `usulkan_harga_baru` | produk, harga baru | Harga jual master produk diperbarui | Ya (kembalikan harga lama) |
| `buat_draf_komplain` | pesanan terkait, isi draf | Draf tersimpan di daftar draf (tidak dikirim otomatis) | Ya (arsipkan draf) |

- Nilai usulan (tarif efektif dari data cocok, harga baru dari rumus margin) dihitung tool; agen memilih aksi dan menyusun alasan + bukti.
- **Kriteria:** `usulkan_tindakan` hanya membuat catatan `pending_action` berstatus `diusulkan`; tidak mengubah data bisnis.

### F-11 — Gerbang persetujuan manusia (P0)

- Setiap `pending_action` tampil sebagai kartu `usulan` dengan tombol **Setuju / Ubah / Tolak**.
- Ubah membuka form parameter tervalidasi; hasil ubahan menjadi parameter final yang disetujui.
- Keputusan berasal dari aksi klik pengguna yang terautentikasi, disimpan sebagai record keputusan; guard di kode menolak eksekusi tanpa record tersebut.
- **Kriteria:** test otomatis membuktikan perubahan data tidak pernah terjadi tanpa keputusan `setuju`; menolak tidak mengubah data dan alasannya tercatat.

### F-12 — Eksekusi, audit, dan undo (P0)

- Eksekusi berjalan dalam transaksi database setelah persetujuan; idempoten (keputusan ganda tidak menerapkan dua kali).
- Audit log mencatat: siapa (agen/user/sistem), apa, target, nilai sebelum, nilai sesudah, waktu, ID terkait.
- Undo tersedia untuk aksi yang dapat dibalik dan mencatat entri audit baru.
- **Kriteria:** riwayat audit tampil di UI; undo mengembalikan nilai sebelumnya.

### F-13 — Verifikasi diri / self-check (P0)

| Pemeriksaan | Invarian |
|---|---|
| Data penjualan | baris setelah dedup + baris dikecualikan = baris sumber |
| Estimasi | jumlah laba per produk = total = jumlah laba per pesanan |
| Rekonsiliasi | cocok + belum cair + retur + tidak ditemukan + perlu ditinjau = jumlah pesanan |
| Rekonsiliasi | jumlah seluruh selisih per pesanan = selisih total |
| Kewajaran | tidak ada nilai negatif tak wajar (qty/harga), tidak ada HPP kosong |

Bila gagal, agen melaporkan kegagalan dan tidak menyajikan hasil sebagai final. **Kriteria:** hasil self-check tampil/tercatat di trace.

### F-14 — Akun demo, data sintetis, reset (P0)

- Seed data sintetis bermasalah yang disengaja (HPP kosong, duplikat, kolom ambigu, potongan lebih besar, dana belum cair, produk rugi, retur).
- Akun demo dengan kredensial di README; skrip/endpoint reset data demo.
- **Kriteria:** juri bisa mencoba alur penuh memakai akun demo tanpa menyiapkan file sendiri; data uji dapat direset ke kondisi awal.

### F-15 — Batas kemampuan & penanganan error (P0)

- Permintaan yang tidak bisa dikerjakan tool dijawab jujur ("di luar kemampuan saat ini"), bukan dikarang.
- Error tool dikembalikan ke agen sebagai pesan yang bisa ditindaklanjuti; batas langkah agen mencegah loop tak berujung.
- **Kriteria:** permintaan di luar tool (mis. "tebak harga saham") ditolak jelas; kegagalan file/API ditampilkan ramah.

### B-01 / B-02 / B-03 (P1)

Ditunda sampai P0 stabil; tidak boleh mengorbankan kualitas alur utama.

---

## 8. Aturan AI & Human-in-the-Loop

**Prinsip: "AI mengusulkan, kode menjaga, manusia memutuskan."**

| Boleh dilakukan AI (lewat tool) | Tidak boleh |
|---|---|
| Memilih tool & mengisi argumen; menyusun rencana; bertanya | Menghitung/mengarang angka yang tampil di kanvas |
| Menyusun penjelasan & alasan usulan dari hasil tool | Mengubah data bisnis tanpa persetujuan |
| Memilih template widget & sumber data yang terdaftar | Menulis kode tampilan / HTML bebas |
| Menyarankan tindakan | Menjalankan tool di luar allowlist atau memanggil tool dengan argumen tidak valid |
| Mengikuti instruksi pengguna dalam chat | Mengikuti instruksi yang tertulis di dalam isi file |

**Matriks persetujuan:**

| Operasi | Butuh persetujuan? |
|---|---|
| Baca file, profil kolom, hitung estimasi, rekonsiliasi, self-check, buat/ubah kanvas | Tidak (tidak mengubah data bisnis) |
| Menyimpan jawaban pengguna (HPP) atas pertanyaan agen | Aksi pengguna langsung (jawaban itu sendiri adalah keputusan manusia) |
| `usulkan_tindakan` (membuat pending action) | Tidak (belum mengubah data bisnis) |
| `terapkan_perubahan` (tarif, harga, draf) | **Ya — Setuju/Ubah/Tolak** |
| Undo | Aksi pengguna langsung dari audit log |

Penegakan ada di kode TypeScript (`rules.ts`, dengan validasi Zod), bukan hanya prompt: allowlist tool, validasi argumen, prasyarat data, approval dari record keputusan pengguna, validasi tipe & sumber widget, batas langkah.

---

## 9. Kebutuhan Non-Fungsional

| Aspek | Ketentuan |
|---|---|
| Kestabilan | Alur demo dapat diulang tanpa state rusak; reset demo; error tertangani; deploy publik aktif hingga 19 Jan 2027 |
| Performa | Respons chat mulai streaming cepat; file 5.000 baris diproses wajar untuk demo; batas waktu tool & run |
| Keamanan | API key hanya di server; autentikasi wajib; isolasi data per workspace; validasi upload; file content tidak diperlakukan sebagai instruksi |
| Privasi | Data asli tidak dipakai; hanya data sintetis/dummy; isi sampel ke model disamarkan |
| Kegunaan | Bahasa Indonesia; petunjuk jatuh tempo & progres; tombol aksi jelas; layout responsif minimal desktop |
| Aksesibilitas | Kontras cukup, navigasi keyboard untuk chat/tombol approval, label jelas |
| Maintainability | Struktur repo rapi, README 9 bagian, env example, seed & test terdokumentasi |
| Observability | Log terstruktur tiap run/tool, trace dapat dilihat saat demo |

---

## 10. Keputusan yang Sudah Diambil & Pertanyaan Terbuka

### 10.1 Keputusan

- Fokus utama: penjual online marketplace, alur estimasi laba → cocokkan income → tindak lanjuti selisih.
- Produk berbentuk aplikasi web; kombinasi chat (kiri) + kanvas (kanan) 3 bagian; kanvas template tetap, bukan drag-and-drop bebas.
- Stack: **TypeScript end-to-end** — Next.js/React (web) + Node.js/Fastify (API) + LangGraph versi TS (`@langchain/langgraph`) + DeepSeek API (`@langchain/openai`) + PostgreSQL/Supabase + Drizzle + Zod + `decimal.js` + Recharts, dikelola sebagai monorepo pnpm; detail di `ARCHITECTURE.md`.
- AI tidak menghitung dan tidak menggambar kanvas; angka dari tool.
- 4 widget awal, 6 tool inti + tanya pengguna, approval `interrupt()/resume` dengan checkpointer.
- Deliverable preliminary sesuai guidebook; target submit 5 Januari 2027.

### 10.2 Pertanyaan terbuka (perlu jawaban tim/kakak/narahubung)

| # | Pertanyaan | Pemilik | Dampak |
|---|---|---|---|
| 1 | Nama produk final — **pilihan tersedia di §10.3**, tinggal dipilih | Tim | Branding dokumen & UI |
| 2 | Nama kolom asli file penjualan & income kakak + marketplace apa | Adyfas (tanya kakak) | Skema pemetaan & tarif default |
| 3 | Kode aplikasi lama: bagian mana yang bisa dipakai ulang & bagaimana deklarasinya | Adyfas | Kecepatan & orisinalitas |
| 4 | Apakah pembuatan kode inti memakai bantuan AI? Tanyakan ke narahubung (guidebook hal. 20) | Ketua | Risiko diskualifikasi |
| 5 | Pembagian peran final 4 anggota | Tim | Jadwal paralel |
| 6 | Tarif admin/komisi default per kanal untuk seed & estimasi | Tim + kakak | Realisme demo |
| 7 | Akun hosting (Vercel, Railway/Render, Supabase) & API key DeepSeek | Tim | Deploy |
| 8 | Pilihan library pendukung TS (Fastify vs Hono/NestJS, Drizzle vs Prisma, dll.) — stack inti sudah TS + LangGraph TS | Tim | Detail implementasi, tidak mengubah arsitektur inti |

### 10.3 Pilihan nama produk (menunggu keputusan tim)

Pengecekan awal 17 Des 2026: domain `.com`, `.id`, dan `.app` untuk nama-nama berikut **belum terdaftar/tidak resolve**, dan tidak ditemukan hasil jelas di GitHub/pencarian web. Ini **bukan** jaminan bebas merek terdaftar (DJKI) — cek merek sebelum dikunci. Domain sebaiknya segera didaftarkan setelah nama dipilih.

| Kandidat | Arti / kesan | Tagline | Domain .com/.id/.app |
|---|---|---|---|
| **LabaPasti** (rekomendasi) | Laba yang pasti, dari estimasi ke kepastian | "Omzet bisa ramai, untung harus pasti." | belum terdaftar |
| **LabaNyata** | Laba nyata (uang yang benar-benar cair) vs perkiraan | "Dari perkiraan ke laba nyata." | belum terdaftar |
| **LabaTuntas** | Hitung tuntas sampai dana cair | "Hitung tuntas sampai untung cair." | belum terdaftar |
| **LabaCair** | Fokus pada laba yang sudah benar-benar cair | "Estimasi hari ini, laba cair nanti." | belum terdaftar |
| **UntungNyata** | Bahasa sehari-hari "untung", terasa jujur | "Untungnya nyata, bukan kira-kira." | belum terdaftar |
| **LabaTerang** | Membuat laba terang benderang | "Laba terang, keputusan tenang." | belum terdaftar |

Catatan: `UntungPasti`, `PastiUntung`, `CekUntung`, `LabaJelas`, `LabaKita`, `HitungUntung` **dihindari** karena domainnya sudah terdaftar (kemungkinan sudah dipakai). Setelah tim memilih, ganti "LabaPasti (nama kerja)" di seluruh dokumen dan daftarkan domain.

---

## 11. Timeline, Peran, dan Deliverable

### 11.1 Timeline (dari 17 Des 2026)

| Periode | Target |
|---|---|
| 17–18 Des | Finalisasi PRD & arsitektur; tanya kakak (kolom file, cerita masalah, angka); cek narahubung soal deklarasi AI; simpan bukti wawancara |
| 19–22 Des | Fondasi repo, DB, upload + parse + mapping + HPP + estimasi + kanvas dasar (jalan ujung ke ujung tanpa agen penuh) |
| 23–26 Des | LangGraph TS + DeepSeek + tool loop + rencana terlihat + `tanya_pengguna` + streaming chat + trace |
| 27–29 Des | Rekonsiliasi income, klasifikasi temuan, `usulkan_tindakan`, approval Setuju/Ubah/Tolak, audit & undo |
| 30 Des–2 Jan | Data sintetis, ≥ 20 skenario uji agen, unit/integration test, deploy publik, perbaikan bug, polish UI |
| 3–4 Jan | Proposal final, poster 1080×1350 + QR, README, video demo 90 detik–3 menit satu take, surat orisinalitas, deklarasi AI |
| 5 Jan | **Submit internal** ke Dashboard Peserta; cek ulang tautan repo, deployment, video |
| 6 Jan | Batas resmi 23.59 WIB — hanya cadangan darurat |

### 11.2 Usulan pembagian peran (sesuaikan dengan kemampuan)

| Anggota | Peran usulan | Tanggung jawab |
|---|---|---|
| Adyfas | Tech lead / product | Koordinasi, backend agen (LangGraph, tools, guard), arah produk |
| Akbar | Frontend | Chat, kanvas template, kartu approval, integrasi SSE |
| Ridhan | Data/backend | Parsing & mapping file, hitung estimasi, rekonsiliasi, QA data |
| Satria | UI/UX & ops | Desain tampilan, deploy, seed demo, poster, video, dokumentasi |

### 11.3 Deliverable Preliminary (checklist)

- [ ] Proposal PDF ≤ 10 halaman isi (+ lampiran ≤ 5 halaman, daftar pustaka ≤ 1 halaman) sesuai format guidebook
- [ ] Poster 1080×1350 px dengan QR ke preview yang bisa diakses tanpa login
- [ ] Surat Pernyataan Orisinalitas bermeterai
- [ ] Repositori publik + README 9 bagian (project header, key features, tech stack, prerequisites, env vars, getting started, usage example, demo credentials, license & acknowledgments)
- [ ] Aplikasi live + akun demo, aktif hingga minimal 19 Jan 2027
- [ ] Video demonstrasi 90 detik–3 menit, satu take, menampilkan tool calling nyata & gerbang persetujuan
- [ ] Deklarasi penggunaan AI & daftar library/dependency beserta lisensi
- [ ] Seluruh data adalah sintetis/dummy

---

## 12. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Scope creep (fitur bonus/analisis bebas) | P0 tidak selesai | Kunci P0 dulu; P1 hanya setelah alur utama stabil; tolak fitur yang tidak menjawab 3 pertanyaan |
| Keandalan tool calling DeepSeek | Agen salah pilih tool/argumen | Prompt jelas, deskripsi tool ketat, validasi argumen + pesan error yang bisa ditindaklanjuti, batas langkah, uji ≥ 20 skenario |
| Bug interrupt/resume LangGraph (efek samping terulang) | Data ganda | Efek samping hanya setelah interrupt; transaksi idempoten dengan ID keputusan unik; uji approve ganda |
| AI mengarang angka | Kehilangan kepercayaan juri | Angka hanya dari registry `sumber` tool; validasi server menolak sumber tak dikenal |
| Waktu mepet & bentrok jadwal anggota | Deadline terlewat | Milestone per 3–4 hari, submit internal 5 Jan, porsi tersulit dimulai lebih awal |
| Aturan deklarasi AI belum jelas | Risiko diskualifikasi | Konfirmasi ke narahubung segera; catat semua penggunaan AI; utamakan penulisan kode sendiri |
| Data asli terbawa ke demo | Pelanggaran privasi | Seed sintetis saja; masking sampel; larangan unggah data asli di tujuan publik |
| Demo gagal saat penilaian | Nilai turun | Seed + reset, test E2E, batas waktu API, pesan error ramah, latihan demo |

---

## 13. Definisi Selesai (Definition of Done) MVP

1. Pengguna demo dapat login, mengunggah file penjualan sintetis berantakan, menjawab pertanyaan agen, melihat kanvas Estimasi, mengunggah income, melihat selisih + temuan, menerima usulan, menyetujui/mengubah/menolak, melihat audit, dan melakukan undo — semuanya di deployment publik.
2. Seluruh angka di kanvas identik dengan output tool; self-check lulus.
3. Test otomatis membuktikan tidak ada perubahan data tanpa persetujuan, dan keputusan ganda tidak menggandakan aksi.
4. Trace tool call dan rencana terlihat di UI dan terekam di log.
5. README, `.env.example`, skrip seed/reset, dan dokumentasi arsitektur tersedia.
6. Semua deliverable Preliminary di 11.3 lengkap.

---

## 14. Glosarium

| Istilah | Arti |
|---|---|
| Estimasi laba | Laba yang diperkirakan dari file penjualan setelah HPP & potongan estimasi |
| Laba pasti | Laba berdasarkan uang bersih yang benar-benar dicairkan (file income) |
| Income | Laporan pencairan dana / penghasilan dari marketplace |
| HPP | Harga Pokok Penjualan (modal per produk) |
| Kanal | Marketplace/toko tempat penjualan terjadi |
| Tool calling | Pemanggilan fungsi backend oleh agen AI |
| HITL | Human-in-the-loop — gerbang persetujuan manusia |
| Interrupt/resume | Mekanisme LangGraph menjeda agen menunggu input manusia lalu melanjutkan |
| Checkpointer | Penyimpan state percakapan/agen agar jeda bisa dilanjutkan |
| Widget | Komponen kanvas dari template (kartu, tabel, grafik_batang, usulan) |
| Sumber | Referensi data terdaftar yang diisi backend ke widget |

## 15. Referensi

- Guidebook Tech League 2026 — Software Development (`software-development.pdf` di root proyek).
- Percakapan eksplorasi ide dengan Claude (17 Des 2026) — dasar PRD ini.
- Produk pembanding (berdasarkan klaim situs, belum diuji): Metseller, Labaku, SalesMetriX, Rekapin, Jurnal.
