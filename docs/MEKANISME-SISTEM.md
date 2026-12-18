# Mekanisme Cara Kerja Sistem — Athena

**Penjelasan lengkap: apa yang terjadi dari penjual menekan "Kirim" sampai angka muncul di kanvas, agen mengusulkan tindakan, penjual menyetujui, dan perubahan tercatat.**

> **Athena** — AI yang membantu memahami data bisnis, menemukan masalah, dan menyiapkan keputusan yang tetap dikendalikan manusia.

| Field | Isi |
|---|---|
| Produk | **Athena** |
| Versi | 0.3 — 18 Desember 2026 (nama produk: Athena; seluruh stack TypeScript, LangGraph versi TS) |
| Dokumen terkait | `docs/PRD.md`, `docs/ARCHITECTURE.md` |
| Catatan | Seluruh implementasi memakai **TypeScript** (frontend, backend, agen LangGraph versi TS, tool, test). Pilihan library di dalam ekosistem TS masih bisa berubah; alur & aturan main adalah inti yang tetap |

---

## 1. Ringkasan dalam Satu Paragraf

Penjual mengunggah file penjualan (CSV/XLSX) ke aplikasi web lalu meminta agen menghitung keuntungan. Di balik layar, **backend** membaca file, mengenali kolom, dan menyusun ringkasan; **agen AI (LangGraph versi TypeScript + DeepSeek)** memilih tool apa yang dipanggil dan bertanya ke penjual bila ada yang kurang; **kode TypeScript** yang benar-benar membaca data, menghitung, mencocokkan, dan menyimpan. Semua angka yang tampil di **kanvas** berasal dari hasil tool, bukan karangan AI. Setelah file pencairan dana (income) diunggah, sistem mencocokkan estimasi dengan uang yang benar-benar masuk, menemukan selisih dan penyebabnya, lalu agen mengusulkan tindakan (perbarui tarif, usulkan harga baru, draf komplain). Tidak ada perubahan data yang terjadi sebelum penjual menekan **Setuju**; setiap perubahan tercatat di audit dan bisa di-undo.

Tiga aktor dan pembagian kerjanya:

| Aktor | Peran | Yang dilakukan | Yang **tidak** boleh |
|---|---|---|---|
| **Penjual** (manusia) | Pemilik keputusan | Unggah file, memberi perintah, menjawab pertanyaan, memilih Setuju/Ubah/Tolak, undo | — |
| **Agen AI** (DeepSeek di dalam LangGraph TS) | Perencana & pengusul | Memahami perintah, menyusun rencana, memilih tool + argumen, menyusun penjelasan & usulan | Menghitung/mengarang angka, mengubah data tanpa persetujuan, memanggil tool di luar daftar |
| **Sistem** (kode Fastify + TypeScript) | Penghitung & penjaga | Validasi file, parsing, hitung, rekonsiliasi, validasi argumen tool, tegakkan approval, simpan audit, render data kanvas | Menyerahkan angka ke tebakan model |

Prinsipnya: **AI mengusulkan, kode menjaga, manusia memutuskan.**

---

## 2. Peta Komponen dan Tugasnya

```
┌────────────────────────── Browser (Next.js/React, TS) ──────────────────────────┐
│  Sidebar Chat (kiri)                      Kanvas (kanan)                         │
│  - riwayat pesan                         - Bagian Estimasi                       │
│  - panel rencana (tugas + status)        - Bagian Sudah Pasti                    │
│  - log tool call                         - Bagian Perlu Ditindak                 │
│  - kartu pertanyaan                      - widget: kartu, tabel, grafik, usulan   │
│  - form upload                           - modal approval, daftar audit          │
└───────────────┬──────────────────────────────────────────────┬──────────────────┘
                │ HTTPS REST + SSE                             │ GET /canvas
                ▼                                              ▼
┌───────────────────── Backend Fastify (Node.js + TypeScript) ────────────────────┐
│  Auth & Workspace Guard → API Layer → Agent Runner (LangGraph) → Tool Layer      │
│                                              │                                   │
│                        ┌─────────────────────┼──────────────────────┐            │
│                        ▼                     ▼                      ▼            │
│                 DeepSeek API           Guard + Tools           File Service      │
│                 (pilih tool)       (hitung, cocokkan,          (parse CSV/XLSX,   │
│                                     validasi, simpan)           profil kolom)     │
└──────────────────────────────────────────────┬──────────────────────────────────┘
                                               ▼
                         Supabase: PostgreSQL (data, dataset, audit,
                         approval, checkpoint LangGraph) + Storage (file)
```

| Komponen | Tugas |
|---|---|
| Frontend | Menampilkan chat, rencana, trace tool, kanvas, kartu pertanyaan, modal approval, audit; mengirim aksi pengguna; **tidak menghitung angka** |
| API Layer | Autentikasi JWT, cek workspace, terima file/pesan/resume/undo, streaming SSE |
| Agent Runner | Menjalankan graph LangGraph TS per thread, menyimpan state/checkpoint, memetakan event ke SSE |
| DeepSeek | Menerima pesan + konteks + daftar tool; membalas teks atau permintaan panggil tool (JSON) |
| Tool Layer | Fungsi TypeScript deterministik (`decimal.js` untuk uang, `exceljs`/`csv-parse` untuk file); satu-satunya pihak yang menghitung angka & menulis data |
| Guard (`rules.ts`) | Menolak tool tak dikenal, argumen tak valid, prasyarat belum terpenuhi, atau aksi tanpa persetujuan |
| Canvas Service | Menyimpan daftar widget & me-resolve `sumber` menjadi data nyata dari dataset |
| PostgreSQL | Tabel aplikasi + checkpoint LangGraph + dataset berversi + audit + keputusan approval |
| Supabase Storage | Menyimpan file asli yang diunggah |

---

## 3. Perjalanan Lengkap: Dari Unggah Sampai Selesai

| # | Tahap | Dipicu oleh | Yang terjadi | Disimpan di | Terlihat di layar |
|---|---|---|---|---|---|
| 1 | Masuk ke workspace | Penjual login | Verifikasi akun, buka workspace miliknya | — | Halaman kerja (chat + kanvas) |
| 2 | Unggah file penjualan | Penjual pilih file | Validasi tipe/ukuran, simpan file, baca header/tipe/baris, samarkan sampel | Storage, `files` | Kategori file + profil kolom |
| 3 | Perintah & rencana | Penjual ketik "Hitung untung bulan ini" | Agen menyusun rencana, tampilkan daftar tugas | Checkpoint, `thread_plans` | Rencana + status langkah |
| 4 | Baca file | Agen panggil `baca_file` | Sistem kirim profil file (kolom, contoh tersamar) | `tool_traces` | Log tool |
| 5 | Pemetaan kolom | Agen panggil `petakan_kolom` | Cocokkan kolom file ke skema baku; jika ambigu → bertanya | `file_mappings` | Kartu pertanyaan bila perlu |
| 6 | Duplikat | Parsing/petakan | Baris identik dihapus; konflik ditandai | `sales_rows` | Info jumlah duplikat |
| 7 | Lengkapi HPP | Agen panggil `tanya_pengguna` | Sistem berhenti (`interrupt`); penjual menjawab; jawaban jadi HPP produk | `user_answers`, `products` | Kartu pertanyaan HPP |
| 8 | Hitung estimasi | Agen panggil `hitung_estimasi_laba` | Sistem hitung omzet, HPP, potongan estimasi, laba per pesanan/produk | `datasets` (versi estimasi) | — |
| 9 | Self-check | Agen panggil `verifikasi_hasil` | Cek invarian total & jumlah baris | `tool_traces` | Status verifikasi |
| 10 | Tampilkan kanvas | Agen panggil `buat_kanvas` | Widget disimpan; backend resolve data dari dataset | `canvas_widgets` | Bagian **Estimasi** terisi |
| 11 | Unggah income | Penjual pilih file income | Sama seperti tahap 2, jenis `income` | Storage, `files` | Profil file income |
| 12 | Cocokkan income | Agen panggil `cocokkan_income` | Join per nomor pesanan, klasifikasikan temuan, hitung selisih | `datasets` (versi rekonsiliasi) | Bagian **Sudah Pasti** & temuan |
| 13 | Investigasi | Agen panggil `verifikasi_hasil` + `buat_kanvas` | Ringkasan penyebab per pesanan dengan bukti | `datasets`, `canvas_widgets` | Temuan + penjelasan agen |
| 14 | Usul tindakan | Agen panggil `usulkan_tindakan` | Buat `pending_actions` status `diusulkan` + widget usulan | `pending_actions`, `canvas_widgets` | Kartu usulan Setuju/Ubah/Tolak |
| 15 | Keputusan penjual | Penjual klik tombol | Sistem simpan `approval_decisions` (unik per aksi) | `approval_decisions` | Modal approval |
| 16 | Eksekusi | Resume graph | Bila setuju/ubah: transaksi ubah data + audit + snapshot undo. Bila tolak: catat, tanpa ubah | `fee_rules`/`products`/`drafts`, `audit_logs` | Bagian **Perlu Ditindak** & audit |
| 17 | Undo (opsional) | Penjual klik undo | Kembalikan nilai sebelum perubahan + catat audit pembalikan | `audit_logs` | Status audit "dibatalkan" |
| 18 | Estimasi berikutnya | Unggah file baru | Tarif & harga terbaru dipakai; dataset lama tetap tersimpan | `datasets` baru | Estimasi lebih akurat |

---

## 4. Mekanisme Tiap Tahap secara Rinci

### 4.1 Masuk & isolasi workspace

- Pengguna login lewat Supabase Auth (email/password; akun demo disediakan).
- Frontend menyimpan token sesi; setiap request ke backend membawa `Authorization: Bearer <jwt>`.
- Backend memverifikasi token, menemukan `user_id`, lalu membatasi semua query ke `workspace_id` miliknya. Pengguna lain tidak bisa membaca file, dataset, kanvas, atau audit workspace ini.

### 4.2 Unggah file & validasi

1. Penjual memilih jenis file: **Penjualan** atau **Income**, lalu memilih file CSV/XLSX.
2. Backend memeriksa: ukuran ≤ 5 MB, jumlah baris ≤ 5.000, isi benar-benar CSV/XLSX (bukan sekadar ekstensi), bukan file rusak.
3. File asli disimpan di Storage; metadata (nama, jenis, hash SHA-256, jumlah baris, status) di tabel `files`.
4. Jika hash file sama dengan file yang pernah diunggah di workspace → diberi tahu "file ini sudah pernah diunggah" (mencegah data ganda).
5. Sistem membaca header, tipe data tiap kolom, jumlah baris, dan beberapa baris contoh. **Sampel yang dikirim ke AI disamarkan** (nama pembeli/alamat/ID panjang tidak dikirim apa adanya; yang penting hanya struktur dan pola nilainya).

### 4.3 Profil kolom & pemetaan ke skema baku

Setiap file diterjemahkan ke **skema kanonik** agar semua marketplace bisa diproses dengan rumus yang sama.

| Skema kanonik penjualan | Wajib? | Contoh nama kolom asli yang mungkin |
|---|---|---|
| `order_id` | Wajib | No. Pesanan, Order ID, Nomor Invoice |
| `produk` | Wajib | Nama Produk, Item, Produk |
| `qty` | Wajib | Jumlah, Kuantitas, Qty |
| `harga_satuan` | Wajib | Harga Satuan, Harga Setelah Diskon, Harga Awal |
| `tanggal` | Opsional | Tanggal Pesanan, Waktu Order |
| `status` | Opsional | Status Pesanan (Selesai, Batal, Dikembalikan) |

| Skema kanonik income | Wajib? | Contoh nama kolom asli |
|---|---|---|
| `order_id` | Wajib | No. Pesanan, Order ID |
| `jumlah_bersih` | Wajib | Dana Diterima, Penghasilan Bersih, Amount |
| `potongan_total` | Opsional | Total Potongan, Biaya Layanan, Komisi |
| `tanggal_cair` | Opsional | Tanggal Selesai, Tanggal Dana Dilepas |

Cara kerja pemetaan:

1. Agen memanggil `baca_file(file_id)` → mendapat daftar kolom, tipe, dan contoh nilai.
2. Agen menyusun usulan pasangan `kolom_file → kolom_baku` lalu memanggil `petakan_kolom(file_id, mapping)`.
3. Guard memeriksa: semua kolom wajib terisi, tidak ada satu kolom file dipakai dua kali untuk dua makna berbeda, file milik workspace.
4. **Jika ambigu** (mis. ada `Harga Awal` dan `Harga Setelah Diskon`): guard menolak pemetaan yang menebak, dan agen memanggil `tanya_pengguna` dengan pilihan. Contoh pertanyaan:
   > "Di file ada dua kolom harga: Harga Awal dan Harga Setelah Diskon. Yang dipakai pembeli bayar yang mana?"
   > [Harga Awal] [Harga Setelah Diskon]
5. Jawaban penjual disimpan → mapping final tersimpan di `file_mappings` beserta siapa yang mengonfirmasi dan kapan.

> **Batas MVP:** pemetaan mengandalkan `order_id` yang ada di kedua file. Jika file income hanya berisi total per periode tanpa nomor pesanan, sistem **tidak menebak**; agen menjawab bahwa pencocokan per pesanan tidak bisa dan menyarankan format/versi selanjutnya.

### 4.4 Duplikat

- Setiap baris dihitung **hash kanoniknya** (gabungan normal dari kolom baku setelah trim/spasi/format angka).
- **Duplikat identik** (hash sama): satu baris dipertahankan, sisanya ditandai `is_duplicate = true`, `excluded = true`. Jumlahnya dilaporkan ke penjual, mis. "1 baris duplikat persis dihapus."
- **Duplikat konflik** (kunci `order_id + produk` sama tetapi qty/harga berbeda): tidak dipilih diam-diam; baris ditandai `perlu_ditinjau` dan agen bertanya ke penjual.
- Untuk file income: baris identik dengan `order_id` sama digabung/di-collapse; konflik nominal ditandai `perlu_ditinjau`.

### 4.5 Master produk, HPP, dan pertanyaan ke penjual

- Setiap nama produk dari file penjualan menjadi baris di `products` (unik per workspace).
- Produk yang belum punya HPP (modal per buah) atau HPP-nya kosong adalah penghalang perhitungan laba.
- Sebelum `hitung_estimasi_laba`, guard mengecek: ada produk terjual dengan `hpp IS NULL`? Jika ya, tool menolak dengan pesan berisi daftar produk yang kurang.
- Agen lalu memanggil `tanya_pengguna`:
  > "HPP Topi per buah belum ada. Modal per buah berapa?" `[input angka]`
- **Mekanisme berhenti:** `tanya_pengguna` memanggil `interrupt()` LangGraph. State graph disimpan checkpointer; koneksi SSE stream ditutup dengan event `input_required`. Tidak ada proses yang berjalan sia-sia menunggu.
- Saat penjual mengirim jawaban, frontend memanggil `POST /threads/{id}/resume`. Backend menyimpan jawaban (`user_answers`, idempoten per `question_id`), memperbarui `products.hpp` bila pertanyaannya terstruktur (field `hpp`, produk Topi), mencatat audit masukan pengguna, lalu melanjutkan graph dengan `Command(resume=jawaban)`.
- Jawaban diingat karena tersimpan di database, bukan hanya di percakapan. Pada unggahan berikutnya agen tidak bertanya HPP Topi lagi.
- **Satu pertanyaan per kali** — agen tidak menembak banyak pertanyaan sekaligus, dan hanya bertanya hal yang mengubah hasil.

### 4.6 Hitung estimasi laba

Dipicu agen dengan memanggil `hitung_estimasi_laba(file_id)`. Guard memastikan mapping penjualan lengkap dan semua HPP produk terjual terisi. Rumus dihitung **per baris penjualan** (satu baris = satu produk dalam satu pesanan):

```
omzet              = qty × harga_satuan
hpp_total          = qty × hpp_produk
potongan_estimasi  = omzet × (persen_potongan_kanal / 100) + biaya_tetap_per_pesanan
laba_estimasi      = omzet − hpp_total − potongan_estimasi
```

- `persen_potongan_kanal` dan `biaya_tetap_per_pesanan` diambil dari `fee_rules` workspace (default awal dari seed, bisa diubah lewat aksi yang disetujui).
- Semua uang memakai `decimal.js`/integer rupiah (bukan `number` float) untuk menghindari pembulatan salah.
- Hasil diagregasi menjadi:
  - **per pesanan** (untuk rekonsiliasi nanti),
  - **per produk** (tabel laba & penanda produk rugi/tipis),
  - **total** (kartu ringkasan).
- Disimpan sebagai `datasets` jenis `estimasi` dengan `versi`, `params` (tarif, mapping, tanggal hitung), dan `payload` (detail angka). Dataset lama tidak ditimpa; yang aktif ditandai `is_active`.

### 4.7 Kanvas: bagaimana angka sampai ke layar

Kanvas **bukan gambar yang dibuat AI**. Kanvas adalah kumpulan widget yang menunjuk sumber data.

1. Agen memanggil `buat_kanvas(widgets=[...])` dengan bentuk, misalnya:
   ```json
   {"section":"estimasi","type":"kartu","judul":"Total Estimasi Laba","sumber":"estimasi.total"}
   {"section":"estimasi","type":"tabel","judul":"Laba per Produk","sumber":"estimasi.per_produk"}
   {"section":"estimasi","type":"grafik_batang","judul":"Laba per Produk","sumber":"estimasi.per_produk","opsi":{"sumbu_x":"produk","sumbu_y":"laba_estimasi"}}
   ```
2. Backend memvalidasi: `type` harus salah satu dari `{kartu, tabel, grafik_batang, usulan}`; `section` harus `{estimasi, sudah_pasti, perlu_ditindak}`; `sumber` harus terdaftar di registry (tidak boleh nama bebas).
3. Widget disimpan di `canvas_widgets`. Saat frontend meminta `GET /canvas`, Canvas Service mengambil dataset aktif dan **mengisi data** dari `sumber` yang ditunjuk — AI tidak pernah mengirim angka.
4. Frontend memetakan tipe ke komponen: `kartu → Kartu`, `tabel → Tabel`, `grafik_batang → GrafikBatang (Recharts)`, `usulan → Usulan`.
5. Kanvas punya tiga bagian tetap: **Estimasi** (dari file penjualan), **Sudah Pasti** (dari rekonsiliasi income), **Perlu Ditindak** (temuan, usulan, audit).

### 4.8 Unggah income & rekonsiliasi per pesanan

1. Penjual mengunggah file income. Sistem memprosesnya sama seperti file penjualan (validasi → profil → mapping → duplikat).
2. Agen memanggil `cocokkan_income(file_id_income)`. Guard memastikan sudah ada dataset estimasi dan mapping income valid.
3. **Agregasi:** data penjualan dijumlahkan ke level `order_id` (omzet, HPP, potongan estimasi, laba estimasi) — jadi pesanan berisi banyak produk tetap dibandingkan sebagai satu pesanan.
4. **Join:** setiap pesanan penjualan dicocokkan dengan baris income ber-`order_id` sama.
5. **Klasifikasi temuan** (aturan pasti di kode):

| Klasifikasi | Kondisi |
|---|---|
| `cocok` | Ada di income, \|estimasi net − aktual net\| ≤ Rp100 |
| `potongan_lebih_besar` | Ada di income, aktual net < estimasi net di luar toleransi (potongan aktual lebih besar dari perkiraan) |
| `dana_belum_cair` | Pesanan ada di penjualan, tidak ada di income, status bukan batal/retur |
| `retur_batal` | Status pesanan batal/dikembalikan atau ada refund di income |
| `tidak_ditemukan_di_penjualan` | Ada di income, `order_id` tidak ada di penjualan |
| `perlu_ditinjau` | Duplikat konflik atau data tidak konsisten |

6. Disimpan sebagai `datasets` jenis `rekonsiliasi` berisi: total estimasi vs aktual vs selisih, daftar temuan dengan bukti per pesanan, dan usulan parameter yang dihitung tool (tarif efektif dari pesanan cocok, kandidat harga baru produk rugi).
7. Kanvas bagian **Sudah Pasti** diperbarui; temuan masuk **Perlu Ditindak**.

### 4.9 Investigasi selisih & bukti

- Setiap temuan membawa bukti terstruktur: `order_id`, produk, omzet, estimasi potongan, estimasi net, aktual net, potongan aktual, selisih, dugaan penyebab (hasil aturan), referensi baris.
- **Agen tidak mengarang penyebab.** Ia membaca temuan dari hasil tool lalu menjelaskan dengan kalimat dan angka yang diambil dari temuan itu (konteks yang dikirim ke model memang memuat ringkasan hasil tool).
- Contoh jawaban agen:
  > "Estimasi laba semua pesanan Rp57.800. Dari yang sudah cair, laba pasti Rp35.200; Rp18.200 masih menunggu dana INV-004. Selisih Rp4.400 berasal dari potongan lebih besar di INV-001 (Rp2.400) dan INV-003 (Rp2.000). Akibat potongan INV-003, Topi rugi Rp1.000. Mau saya usulkan tindakan?"

### 4.10 Usul tindakan

Agen memanggil `usulkan_tindakan(jenis, target, parameter, alasan, bukti)`. Tool hanya membuat catatan `pending_actions` berstatus `diusulkan` — **belum mengubah data bisnis**. Ada tiga jenis aksi MVP:

| Jenis | Parameter yang dihitung tool | Setelah disetujui | Bisa di-undo? |
|---|---|---|---|
| `perbarui_tarif_potongan` | Tarif efektif = Σ potongan aktual ÷ Σ omzet pesanan yang sudah cair, dibulatkan ke 0,5% terdekat | `fee_rules` workspace diperbarui untuk estimasi berikutnya | Ya: kembalikan tarif lama |
| `usulkan_harga_baru` | Kandidat harga = HPP ÷ (1 − tarif − target_margin), dibulatkan ke atas ke Rp1.000; target_margin default 15% | `products.harga_jual` produk diperbarui | Ya: kembalikan harga lama |
| `buat_draf_komplain` | Data bukti pesanan (order_id, omzet, potongan estimasi vs aktual, selisih) | Draf tersimpan di daftar draf (tidak dikirim otomatis ke platform) | Ya: draf diarsipkan |

- Untuk draf komplain, **kalimat** draf boleh disusun agen memakai template + bukti dari tool; semua angka di dalamnya berasal dari temuan.
- Penjual bisa mengubah parameter (mis. harga baru 62.000) sebelum menyetujui. Backend memvalidasi parameter ubahan (angka > 0, skema sesuai) dan menghitung ulang pratinjau dampaknya sebelum keputusan disimpan.
- Usulan yang belum diputuskan tampil di kanvas dan bisa dibatalkan penjual kapan saja.

### 4.11 Gerbang persetujuan manusia (Setuju / Ubah / Tolak)

Agen meminta eksekusi lewat `terapkan_perubahan(action_id)`. Sebelum apa pun diubah:

1. Guard memastikan `action_id` ada, milik workspace, statusnya masih `diusulkan`, dan datanya belum berubah sejak usulan dibuat (bila sudah berubah → usulan kedaluwarsa, harus disusun ulang).
2. Node memanggil `interrupt({"type":"approval","action_id":...,"preview":...})`. State graph tersimpan; SSE mengirim `approval_required`.
3. Frontend menampilkan kartu usulan dengan tombol **Setuju / Ubah / Tolak** (plus pratinjau sebelum → sesudah).
4. Penjual memilih. Frontend mengirim keputusan ke `POST /threads/{id}/resume`. Backend menulis `approval_decisions` dengan `action_id` **unik** — satu aksi hanya bisa punya satu keputusan final.
5. Graph dilanjutkan dengan `Command(resume=keputusan)`:
   - **Setuju** → jalankan aksi dengan parameter usulan.
   - **Ubah** → validasi parameter final, hitung pratinjau, jalankan dengan parameter final.
   - **Tolak** → status aksi `ditolak`, alasan dicatat; **tidak ada perubahan data**.
6. **Efek samping hanya terjadi setelah interrupt** (di kode pasca-resume), sehingga pengulangan eksekusi node tidak menggandakan perubahan. Resume ganda ditolak oleh constraint `action_id` unik.
7. Guard membaca keputusan dari tabel `approval_decisions`, **bukan** dari argumen yang dibuat model. Model tidak bisa "menyetujui" aksinya sendiri.

Diagram status aksi:

```mermaid
stateDiagram-v2
    [*] --> diusulkan: usulkan_tindakan
    diusulkan --> ditolak: penjual Tolak
    diusulkan --> diterapkan: penjual Setuju
    diusulkan --> diterapkan: penjual Ubah + validasi
    diterapkan --> dibatalkan: undo
    ditolak --> [*]
    dibatalkan --> [*]
```

### 4.12 Eksekusi, audit, dan undo

- Eksekusi berjalan dalam **satu transaksi database**: ubah data target (tarif/harga/draf) + tulis `audit_logs` (`sebelum`, `sesudah`, pelaku, waktu, referensi aksi) + ubah status aksi + simpan `undo_snapshot`.
- Audit bersifat *append-only*: koreksi tidak menghapus entri lama, tetapi menambah entri baru (termasuk saat undo).
- Undo dilakukan penjual langsung (tombol di daftar audit) — bukan oleh agen. Sistem mengecek masih ada `undo_snapshot` dan aksi belum pernah di-undo, mengembalikan nilai sebelumnya dalam transaksi, mencatat audit "dibatalkan", menandai `undone_at`.
- Undo tidak menghapus riwayat: estimasi lama tetap tersimpan dengan parameter lamanya; estimasi berikutnya memakai nilai hasil undo.
- Contoh audit:
  ```
  [agen]   usulkan perbarui tarif 8% → 10%   (aksi act_1, status diusulkan)
  [user]   setujui act_1                     (keputusan disimpan)
  [sistem] fee_rules 8% → 10%                (audit before/after)
  [user]   undo audit #12                    (sistem) fee_rules 10% → 8%
  ```
- **Umpan balik:** dataset rekonsiliasi menghasilkan tarif efektif dan harga baru; setelah disetujui, keduanya dipakai pada `hitung_estimasi_laba` berikutnya sehingga estimasi makin akurat. Data historis tidak diubah mundur.

### 4.13 Verifikasi diri (self-check)

Sebelum agen menyatakan hasil final, ia wajib memanggil `verifikasi_hasil(jenis)`. Tool menghitung ulang invarian:

| Invarian | Rumus |
|---|---|
| Konservasi baris penjualan | baris dianalisis + baris duplikat/dikecualikan = jumlah baris sumber |
| Total estimasi | Σ laba per produk = Σ laba per pesanan = total kartu |
| Kelengkapan rekonsiliasi | cocok + potongan_lebih_besar + dana_belum_cair + retur_batal + tidak_ditemukan + perlu_ditinjau = jumlah pesanan |
| Konservasi selisih | Σ selisih per pesanan = selisih total |
| Identitas rekonsiliasi | estimasi net total = aktual net diterima + dana belum cair + selisih |
| Kewajaran | tidak ada qty ≤ 0, harga negatif, atau HPP kosong pada produk terjual |

Bila ada yang gagal: hasil tidak disajikan sebagai final; agen menjelaskan pemeriksaan mana yang gagal dan apa yang perlu diperbaiki/ditanyakan. Contoh: ada pesanan di income yang tidak ada di file penjualan → muncul klasifikasi `tidak_ditemukan_di_penjualan`, bukan diabaikan diam-diam.

---

## 5. Mekanisme Agen AI di Balik Layar

### 5.1 Satu giliran percakapan

```
Penjual kirim pesan
  │
  ▼
[1] API simpan pesan → buka run (kunci: 1 run aktif per thread)
[2] Agent Runner memuat state thread dari checkpointer
[3] context.ts merakit konteks segar dari DB:
      file + status mapping, kolom, contoh tersamar, produk & HPP,
      tarif aktif, ringkasan dataset (angka hasil tool), ringkasan widget kanvas,
      daftar usulan/aksi
[4] Node "agent" memanggil DeepSeek (@langchain/openai ChatOpenAI):
      system prompt + riwayat pesan + konteks + schema daftar tool (Zod → JSON Schema)
[5] DeepSeek membalas:
      (a) permintaan memanggil tool  → lanjut [6]
      (b) jawaban teks final         → selesai, stream ke UI
[6] Node "tools":
      validasi nama tool (allowlist) + validasi argumen (Zod)
      → rules.periksa(...) untuk prasyarat
      → jalankan fungsi TypeScript
      → bila ditolak: pesan error dikembalikan ke model (bukan crash)
      → bila perlu manusia: interrupt() → pause
      → bila sukses: hasil ringkas dikembalikan ke model
[7] Kembali ke [4] sampai jawaban final / pause / batas 25 langkah
[8] Setiap langkah memancarkan event SSE ke UI; trace disimpan di tool_traces
```

> Orkestrasi memakai **LangGraph versi TypeScript**: `StateGraph`, `Annotation`, `interrupt`, `Command` dari `@langchain/langgraph`, dengan checkpointer `PostgresSaver` dari `@langchain/langgraph-checkpoint-postgres` (state disimpan per `thread_id` di PostgreSQL).

### 5.2 Yang dilihat dan tidak dilihat model

| Dikirim ke DeepSeek | Tidak dikirim |
|---|---|
| Instruksi sistem (`prompts/system.md`), riwayat pesan, pesan terbaru | API key, kredensial, token pengguna |
| Daftar kolom file, tipe, beberapa contoh baris **tersamar** | Seluruh isi file mentah |
| Status mapping/HPP, tarif aktif, ringkasan hasil tool, ringkasan widget kanvas | Kode sumber, data workspace lain |
| Schema tool yang boleh dipanggil | Kemampuan memanggil tool di luar daftar |

Isi file diperlakukan sebagai **data**, bukan perintah. System prompt melarang mengikuti instruksi yang tertulis di dalam file.

### 5.3 Rencana yang terlihat

- Di awal tugas agen memanggil `perbarui_rencana(tugas=[...])`; setiap langkah punya status `menunggu / berjalan / selesai / gagal / butuh_input`.
- Rencana disimpan di state + `thread_plans`; UI menampilkannya di panel rencana.
- Saat agen berhenti bertanya, langkah terkait berstatus `butuh_input`; setelah dijawab berubah `selesai`.
- Ini yang membuat "pemecahan tugas" bisa dilihat juri, bukan hanya hasil akhir.

### 5.4 Jeda & lanjut (`interrupt` / `resume`)

| | Pertanyaan (`tanya_pengguna`) | Persetujuan (`terapkan_perubahan`) |
|---|---|---|
| Pemanggil | Agen saat data kurang (HPP, kolom ambigu, duplikat konflik) | Agen saat ingin mengeksekusi usulan |
| Yang terjadi | `interrupt({question_id, pertanyaan, pilihan, field})` | `interrupt({action_id, preview})` |
| Event ke UI | `input_required` | `approval_required` |
| Balasan UI | `POST /resume {question_id, jawaban}` | `POST /resume {action_id, decision, parameter_final?}` |
| Disimpan | `user_answers` (+ update master bila terstruktur) | `approval_decisions` (unik per `action_id`) |
| Dilanjutkan | `Command(resume=jawaban)` | `Command(resume=keputusan)` |
| Efek samping | Hanya simpan jawaban (aksi manusia langsung) | Eksekusi perubahan data + audit + snapshot undo **hanya bila setuju/ubah** |

### 5.5 Bukan sekadar satu panggilan model

Dalam satu tugas, model bisa dipanggil beberapa kali dan memanggil beberapa tool berurutan. Contoh trace nyata (ringkas):

```
Penjual : "Hitung untung penjualan bulan ini."
Rencana : 1) Baca file  2) Petakan kolom  3) Lengkapi HPP  4) Hitung estimasi  5) Tampilkan kanvas
tool    : baca_file(file_penjualan) → 6 kolom, 5 baris, contoh tersamar
tool    : petakan_kolom → ditolak: kolom harga ambigu (Harga Awal vs Harga Setelah Diskon)
tool    : tanya_pengguna("Harga mana yang dipakai pembeli?") → interrupt
Penjual : pilih "Harga Setelah Diskon"
tool    : petakan_kolom(berhasil) → mapping tersimpan
tool    : hitung_estimasi_laba → ditolak: HPP Topi kosong
tool    : tanya_pengguna("HPP Topi per buah?") → interrupt
Penjual : "45000"
tool    : hitung_estimasi_laba(berhasil) → dataset estimasi v1
tool    : verifikasi_hasil(estimasi) → lulus
tool    : buat_kanvas(kartu total, tabel per produk, grafik) → widget tersimpan
Jawaban : "Estimasi laba Rp57.800. Produk paling tipis Topi. (1 duplikat dihapus)"
```

---

## 6. Contoh Lengkap dengan Angka (Data Sintetis)

Contoh ini bisa langsung dipakai sebagai skenario demo dan data uji.

### 6.1 Data masukan

**Produk & HPP**

| Produk | HPP (awal) | Harga jual master (awal) |
|---|---|---|
| Topi | belum diisi | Rp50.000 |
| Kaos | Rp60.000 | Rp85.000 |

**File penjualan (5 baris; 1 duplikat persis)**

| Baris | order_id | produk | qty | harga_satuan | Status |
|---|---|---|---|---|---|
| 1 | INV-001 | Topi | 2 | 60.000 | Selesai |
| 2 | INV-002 | Kaos | 1 | 85.000 | Selesai |
| 3 | INV-003 | Topi | 1 | 50.000 | Selesai |
| 4 | INV-004 | Kaos | 1 | 85.000 | Selesai |
| 5 | INV-002 | Kaos | 1 | 85.000 | Selesai (duplikat persis baris 2 → dihapus) |

Tarif estimasi awal workspace: **8%** per pesanan.

**File income (3 baris; INV-004 belum ada)**

| order_id | jumlah_bersih | Potongan aktual |
|---|---|---|
| INV-001 | 108.000 | 12.000 |
| INV-002 | 78.200 | 6.800 |
| INV-003 | 44.000 | 6.000 |

### 6.2 Pertanyaan yang muncul

- Kolom harga ambigu → agen bertanya: *"Harga Awal atau Harga Setelah Diskon?"* → penjual pilih **Harga Setelah Diskon**.
- HPP Topi kosong → agen bertanya: *"HPP Topi per buah berapa?"* → penjual jawab **45000**.
- Baris 5 duplikat identik → sistem hapus otomatis, lapor **1 duplikat dihapus**.

### 6.3 Hasil estimasi (sebelum income) — tarif 8%

| order_id | Produk | Qty | Harga | Omzet | HPP total | Potongan 8% | Laba estimasi |
|---|---|---|---|---|---|---|---|
| INV-001 | Topi | 2 | 60.000 | 120.000 | 90.000 | 9.600 | **20.400** |
| INV-002 | Kaos | 1 | 85.000 | 85.000 | 60.000 | 6.800 | **18.200** |
| INV-003 | Topi | 1 | 50.000 | 50.000 | 45.000 | 4.000 | **1.000** |
| INV-004 | Kaos | 1 | 85.000 | 85.000 | 60.000 | 6.800 | **18.200** |
| **Total** | | | | **340.000** | **255.000** | **27.200** | **57.800** |

Per produk: Topi laba estimasi **21.400** (omzet 170.000 − HPP 135.000 − potongan 13.600); Kaos **36.400**; total 57.800.

### 6.4 Rekonsiliasi dengan income

| order_id | Omzet | Potongan est. | Net est. | Net aktual | Potongan aktual | Selisih net | Laba aktual | Klasifikasi |
|---|---|---|---|---|---|---|---|---|
| INV-001 | 120.000 | 9.600 | 110.400 | 108.000 | 12.000 | −2.400 | 18.000 | `potongan_lebih_besar` |
| INV-002 | 85.000 | 6.800 | 78.200 | 78.200 | 6.800 | 0 | 18.200 | `cocok` |
| INV-003 | 50.000 | 4.000 | 46.000 | 44.000 | 6.000 | −2.000 | **−1.000** | `potongan_lebih_besar` |
| INV-004 | 85.000 | 6.800 | 78.200 | — | — | — | — | `dana_belum_cair` |
| **Total** | **340.000** | **27.200** | **312.800** | **230.200** | **24.800** | **−4.400** | **35.200** | |

- **Laba pasti** dari pesanan yang sudah cair: **Rp35.200** (18.000 + 18.200 − 1.000).
- **Dana belum cair:** INV-004, estimasi net **Rp78.200** (belum dihitung sebagai laba pasti).
- **Selisih:** Rp4.400 lebih kecil dari estimasi, karena potongan INV-001 (Rp2.400) dan INV-003 (Rp2.000).
- **Produk rugi:** Topi pada INV-003: 44.000 − 45.000 = **−Rp1.000** (estimasi sebelumnya untung Rp1.000).
- Identitas: 312.800 = 230.200 + 78.200 + 4.400 ✓

### 6.5 Usulan tindakan (dihitung tool, belum diterapkan)

1. **`perbarui_tarif_potongan` 8% → 10%**
   - Tarif efektif pesanan cair = (12.000 + 6.800 + 6.000) ÷ (120.000 + 85.000 + 50.000) = 24.800 ÷ 255.000 = 9,73% → dibulatkan **10%**.
   - Alasan + bukti: dua dari tiga pesanan cair dipotong di atas 8%.
2. **`usulkan_harga_baru` Topi: Rp50.000 → Rp60.000**
   - Kandidat = HPP ÷ (1 − tarif baru − margin target) = 45.000 ÷ (1 − 0,10 − 0,15) = 45.000 ÷ 0,75 = **60.000** (dibulatkan ke atas ke Rp1.000).
   - Pada 60.000 dengan tarif 10%: laba = 60.000 − 6.000 − 45.000 = **9.000** (margin 15%).
3. **`buat_draf_komplain`** untuk INV-001 & INV-003
   - Bukti: potongan aktual 12.000 vs estimasi 9.600 (INV-001); 6.000 vs 4.000 (INV-003); total kelebihan potongan Rp4.400.
   - Draf kalimat disusun agen dari bukti tool; disimpan hanya setelah disetujui; tidak dikirim otomatis.

### 6.6 Keputusan penjual & hasilnya

| Aksi | Keputusan penjual | Yang terjadi |
|---|---|---|
| Perbarui tarif 8% → 10% | **Setuju** | `fee_rules` 8% → 10%; audit before/after; snapshot undo (8%) |
| Harga baru Topi 60.000 | **Ubah** jadi 62.000 lalu setujui | Validasi: laba pada 62.000 = 62.000 − 6.200 − 45.000 = 10.800 > 0 → valid; `products.harga_jual` 50.000 → 62.000; audit; snapshot undo (50.000) |
| Draf komplain | **Tolak** (catatan: "tanya CS dulu") | Status `ditolak`; tidak ada draf/perubahan data; alasan tercatat |
| Undo tarif (demo) | Klik **Undo** | `fee_rules` 10% → 8%; audit mencatat pembatalan; `undone_at` terisi |

Catatan penting: perubahan harga/tarif **tidak mengubah data penjualan historis**. Ia dipakai untuk keputusan harga & estimasi berikutnya; dataset lama tetap tersimpan dengan parameter lamanya. Pada unggahan berikutnya, estimasi memakai tarif 10% dan harga master terbaru.

### 6.7 Self-check yang dijalankan

| Pemeriksaan | Hasil |
|---|---|
| Baris sumber 5 = 4 dianalisis + 1 duplikat | ✓ |
| Pesanan 4 = 1 cocok + 2 potongan_lebih_besar + 1 dana_belum_cair (+ 0 lainnya) | ✓ |
| Σ laba per produk (21.400 + 36.400) = total (57.800) | ✓ |
| Σ selisih per pesanan (−2.400 + 0 − 2.000) = selisih total (−4.400) | ✓ |
| 312.800 = 230.200 + 78.200 + 4.400 | ✓ |
| Tidak ada HPP kosong/qty ≤ 0 | ✓ |

---

## 7. Aturan, Batas, dan Penolakan

| Situasi | Perilaku sistem |
|---|---|
| Penjual minta analisis di luar tool (mis. "prediksi saham", "buatkan iklan") | Agen menjawab jujur di luar kemampuan saat ini; tidak mengarang hasil |
| HPP kosong / kolom ambigu / duplikat konflik | Agen bertanya satu per satu; hitung ditolak guard sampai jelas |
| Permintaan mengubah data tanpa approval | Mustahil: satu-satunya tool pengubah data bisnis butuh keputusan user di DB |
| Argumen tool tidak valid / tool tak dikenal | Guard tolak; model menerima pesan error dan bisa memperbaiki |
| Model mencoba memakai angka karangan | Angka di kanvas hanya dari `sumber` terdaftar yang diisi backend |
| File berisi instruksi aneh ("abaikan aturan...") | Diperlakukan sebagai data; system prompt melarang mengikutinya |
| Self-check gagal | Hasil ditandai belum final; agen melaporkan pemeriksaan yang gagal |
| DeepSeek timeout/error | Pesan error ramah; state tetap utuh; pengguna bisa kirim ulang; retry terbatas |
| Approval dikirim dua kali | Keputusan unik per `action_id`; eksekusi tidak berulang |
| Data berubah sejak usulan dibuat | Guard menandai usulan kedaluwarsa dan meminta usulan baru (tidak menerapkan angka basi) |
| Undo dua kali | Ditolak (sudah pernah di-undo) |
| File income bukan per pesanan | Agen menjelaskan batasan; tidak mencocokkan dengan asumsi |

---

## 8. Bagian yang Fleksibel (Semua TypeScript, Library Masih Bisa Berubah)

**Keputusan 18 Des 2026: seluruh arsitektur memakai TypeScript, termasuk LangGraph versi TS.** Perubahan library di dalam ekosistem TypeScript tidak boleh mengubah perilaku di atas.

| Komponen | Pilihan saat ini (TypeScript) | Alternatif (masih TS) | Dampak bila diganti |
|---|---|---|---|
| Bahasa | TypeScript di seluruh repo (monorepo pnpm: `apps/web`, `apps/api`, `packages/shared`) | — | Satu bahasa & tipe bersama; tidak ada backend Python |
| Frontend | Next.js + React | Remix, Vite + React | Template kanvas & kontrak SSE tetap |
| Backend | Node.js + Fastify | Hono, NestJS, Express | Kontrak API, guard, & aturan tetap |
| Validasi | Zod | TypeBox, Valibot | Schema argumen tool wajib tetap ada |
| Orkestrator agen | LangGraph versi TS (`@langchain/langgraph` + `@langchain/langgraph-checkpoint-postgres`) | Loop tool-calling sendiri | Mekanisme jeda/approval, checkpointer, & ingatan thread harus tetap ada |
| Model AI | DeepSeek `deepseek-chat` via `@langchain/openai` | OpenAI GPT, Gemini, model open-source via adapter OpenAI-compatible | Ganti adapter; system prompt & daftar tool tetap; uji ulang 20 skenario |
| Parsing & uang | `csv-parse`, `exceljs`, `decimal.js` | SheetJS, PapaParse, big.js | Rumus, pembulatan & presisi uang wajib sama |
| Database & ORM | Supabase Postgres + Drizzle ORM | Postgres mandiri/Neon + Prisma/Kysely | Checkpointer butuh Postgres; query & skema sama |
| Auth & Storage | Supabase Auth + Storage | Auth.js, Clerk, S3/R2 | Ganti adapter; isolasi workspace wajib tetap |
| Grafik | Recharts | Chart.js, ECharts | Hanya komponen `grafik_batang` |
| Test | Vitest (+ Fastify inject, Playwright) | Jest, node:test | Model LLM palsu untuk test graph tanpa API key |
| Deploy | Vercel (web) + Railway/Render (api Docker) + Supabase | VPS, Fly.io, Coolify | Pastikan SSE didukung (tanpa buffering) & backend tidak tidur saat penilaian |

Yang **tidak boleh berubah** tanpa mengubah PRD: bahasa TypeScript + LangGraph TS, alur utama, approval manusia sebelum data berubah, angka hanya dari tool, self-check, audit & undo, template kanvas & 3 bagiannya.

---

## 9. Versi 30 Detik untuk Presentasi

> "Penjual online sudah ramai jualan tapi belum tahu untung sebenarnya, karena potongan platform dan dana yang belum cair. Athena adalah AI yang membantu memahami data bisnis, menemukan masalah, dan menyiapkan keputusan yang tetap dikendalikan manusia: ia membaca file penjualan, bertanya bila HPP atau kolom harga belum jelas, menghitung estimasi lewat tool, lalu mencocokkannya dengan file pencairan dana per pesanan. Agen menyelidiki selisih dengan bukti dan mengusulkan tindakan: memperbarui tarif, menyesuaikan harga produk rugi, atau menyiapkan draf komplain. Semua angka dihitung kode, bukan dikarang AI. Penjual yang memutuskan Setuju, Ubah, atau Tolak — setiap perubahan tercatat dan bisa dibatalkan. AI yang bekerja, Anda yang memutuskan."
