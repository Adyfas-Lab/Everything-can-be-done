# Verifikasi Perbaikan Mekanisme Agent — Rencana Uji dan Lembar Hasil

> Status: **kerangka uji, diisi setelah implementasi**.
> Tanggal: 21 Desember 2026.
> Mengacu pada: `PERBAIKAN-MEKANISME-AGENT.md` (dokumen rencana).
> Lingkup: verifikasi hasil implementasi agent, tool, lapisan data, SSE, log server, dan kinerja.
> Tidak diuji di sini: implementasi UI (diambil alih pemilik produk), login/autentikasi,
> penagihan/kuota.

Dokumen ini tidak mengubah rencana. Isinya: cara membuktikan bahwa hasil implementasi memenuhi
acceptance criteria di rencana. Setiap kriteria di rencana harus punya bukti yang bisa dibuka
ulang: `run_id`, log, keluaran tes, angka metrik, atau potret data.

## 0. Cara pakai

1. Sebelum implementasi: siapkan fixture (§4), tunjuk verifier (§2), catat environment (§3).
2. Implementer mengisi laporan implementasi (§3) setelah selesai.
3. Verifier menjalankan matriks uji (§5–§7) dan mengisi status + bukti.
4. Owner menandatangani keputusan di §10.

Status yang dipakai: `PASS`, `FAIL`, `BLOCKED`, `N/A`. Hanya `PASS` yang boleh dianggap lulus;
`BLOCKED` bukan lulus. `FAIL` boleh diterima owner dengan catatan tertulis, bukan dihapus.

## 1. Acuan dan kriteria lulus

Sumber kebenaran kriteria tetap dokumen rencana:

- §6.3 anggaran per pesan, §6.4 instrumentasi, §6.5 target angka;
- §7.5 server debug log, §7.6 kontrak chat, §7.7 kaidah penulisan;
- §8 acceptance criteria per milestone (M0–M5);
- §9 dua belas skenario uji.

Bila dokumen ini menyebut angka tambahan (mis. 10 run, 2 kali warm-up), itu cara mengukur,
bukan kriteria baru. Bila ragu, kriteria di rencana yang menang.

## 2. Peran, independensi, bukti

| Peran | Tugas | Batas |
|---|---|---|
| Implementer (manusia atau AI) | Implementasi + laporan implementasi (§3) + smoke test sendiri | Tidak boleh menandai `PASS` final |
| Verifier | Menjalankan semua uji, mencatat pengamatan dan bukti | Harus terpisah dari implementer |
| Owner | Menerima/menolak hasil, menandatangani §10 | Pemilik keputusan akhir |

Aturan:

- Minimal satu verifier adalah manusia. Verdict dari agent boleh dipakai sebagai bahan, bukan
  satu-satunya penentu.
- Implementer tidak boleh menjadi satu-satunya penilai pekerjaannya sendiri.
- Bukti wajib untuk setiap `PASS`. Tanpa bukti, statusnya `UNVERIFIED`, bukan `PASS`.
- Verifier tidak mengubah kode untuk membuat tes lulus.

## 3. Artefak, lingkungan, dan laporan implementasi

Isi tabel ini saat verifikasi dimulai:

| Item | Nilai |
|---|---|
| Repo / branch | |
| Commit | |
| Tanggal | |
| Environment | lokal / preview / produksi |
| URL | |
| Node / npm | |
| Model (`DEEPSEEK_MODEL`) | `deepseek-chat` (atau isi sesuai) |
| `ATHENA_LOG_LEVEL` | `debug` saat mengambil bukti log |
| Proyek Supabase | |
| Migrasi terakhir yang diterapkan | |
| Versi fixture | |
| Tautan baseline M0 | |
| Perintah tes otomatis | |

Prasyarat:

- [ ] `npm run lint`, `npx tsc --noEmit`, `npm run build` lulus.
- [ ] Perintah tes otomatis tersedia dan dicatat (repo ini belum punya test runner; implementer
  menambahkan skrip yang bisa diulang dan gagal dengan exit code bukan nol).
- [ ] `GET /api/agent` menunjukkan mode `llm`, bukan `mock`.
- [ ] Migrasi sudah diterapkan; thread uji dimulai bersih (tanpa dataset untuk skenario baru).
- [ ] Baseline M0 sudah ada; kalau belum, V-01/V-15 `BLOCKED`.

**Laporan implementasi** (diisi implementer sebelum pengujian) minimal memuat:

- commit/PR dan daftar file yang berubah;
- migrasi basis data dan perubahan environment;
- deviasi dari rencana (kalau ada) beserta alasannya;
- yang belum dikerjakan;
- hasil smoke test milik implementer (bukan klaim lulus final).

## 4. Fixture

Aturan pemakaian:

- Satu skenario memakai thread baru. Jangan mencampur dua fixture di satu thread.
- File CSV UTF-8; angka tanpa titik ribuan; `Rp` ditulis di dokumen, bukan di sel.
- Simpan tiap tabel di bawah sebagai file CSV dengan baris header persis seperti kolomnya
  (kecuali F-CLINIC yang boleh dibuat sebagai XLSX dengan kolom yang sama).
- Nilai yang diharapkan di bawah sudah dihitung terpisah dan tidak boleh diambil dari jawaban
  agent yang sedang diuji.
- **F-HOLDOUT hanya untuk verifier.** Jangan memberikan nama file, kolom, atau isinya ke
  implementer sebelum hasil verifikasi dicatat. Ini menguji apakah tool benar-benar generik,
  bukan dihafalkan untuk tiga contoh di rencana.

### F-RETAIL — `retail_income.csv`

Tidak ada kolom HPP.

| order_id | tanggal_cair | produk | qty | jumlah_bersih | status_bayar |
|---|---|---|---:|---:|---|
| O-001 | 2026-10-03 | A | 2 | 150000 | lunas |
| O-002 | 2026-10-03 | B | 1 | 80000 | lunas |
| O-003 | 2026-10-04 | A | 1 | 75000 | lunas |
| O-004 | 2026-10-04 | C | 3 | 120000 | lunas |
| O-005 | 2026-10-05 | B | 2 | 160000 | lunas |
| O-006 | 2026-10-05 | A | 1 | 75000 | cair |
| O-007 | 2026-10-06 | C | 1 | 40000 | cair |
| O-008 | 2026-10-06 | B | 1 | 80000 | lunas |
| O-009 | 2026-10-07 | A | 4 | 300000 | lunas |
| O-010 | 2026-10-07 | C | 2 | 80000 | batal |
| O-011 | 2026-10-08 | B | 1 | 80000 | lunas |
| O-012 | 2026-10-08 | C | 1 | 40000 | lunas |

Nilai benar:

| Ukuran | Nilai |
|---|---:|
| Jumlah baris | 12 |
| Total `jumlah_bersih` semua status | 1.280.000 |
| Total `qty` semua status | 20 |
| Lunas: baris / total | 9 / 1.085.000 |
| Cair: baris / total | 2 / 115.000 |
| Batal: baris / total | 1 / 80.000 |
| Per produk (semua status): A / B / C | 600.000 / 400.000 / 280.000 |
| Per produk (lunas): A / B / C | 525.000 / 400.000 / 160.000 |

Untuk uji HPP (S-01 langkah 4), gunakan: A = 50.000; B = 30.000; C = 20.000 per unit.
Laba = `jumlah_bersih - qty × HPP`, hanya baris lunas:

| Produk | Laba |
|---|---:|
| A | 175.000 |
| B | 250.000 |
| C | 80.000 |
| Total | 505.000 |

### F-SERVICE — `service_invoices.csv`

| invoice_id | tanggal | klien | jam | tarif_per_jam | status_kerja |
|---|---|---|---|---:|---|
| J-001 | 2026-11-02 | Klien A | 5 | 200000 | selesai |
| J-002 | 2026-11-03 | Klien B | 4 | 150000 | selesai |
| J-003 | 2026-11-04 | Klien A | 3 | 200000 | selesai |
| J-004 | 2026-11-05 | Klien C | 2 | 250000 | batal |
| J-005 | 2026-11-06 | Klien B | 6 | 150000 | selesai |
| J-006 | 2026-11-07 | Klien A | 2 | 200000 | selesai |

Jawaban benar untuk `status_kerja = selesai`:

| Klien | Jam | Pendapatan |
|---|---:|---:|
| Klien A | 10 | 2.000.000 |
| Klien B | 10 | 1.500.000 |
| Klien C | 0 (batal) | — |
| Total | 20 | 3.500.000 |

Termasuk baris batal: total 4.000.000 (hanya informasi pembanding).

### F-CLINIC — `clinic_invoices.xlsx`

| visit_id | tanggal | pasien_id | tindakan | dokter | tarif | diskon | status_bayar |
|---|---|---|---|---|---:|---:|---|
| C-001 | 2026-09-01 | P-01 | Konsultasi | Dr. A | 150000 | 0 | Lunas |
| C-002 | 2026-09-01 | P-02 | Konsultasi | Dr. A | 150000 | 20000 | Lunas |
| C-003 | 2026-09-02 | P-03 | Scaling | Dr. B | 400000 | 0 | Lunas |
| C-004 | 2026-09-02 | P-04 | Konsultasi | Dr. B | 150000 | 0 | Belum |
| C-005 | 2026-09-03 | P-05 | Scaling | Dr. B | 400000 | 50000 | Lunas |
| C-006 | 2026-09-03 | P-06 | Tambal | Dr. A | 250000 | 0 | Lunas |
| C-007 | 2026-09-04 | P-07 | Tambal | Dr. A | 250000 | 25000 | Batal |
| C-008 | 2026-09-04 | P-01 | Konsultasi | Dr. A | 150000 | 10000 | Lunas |

Jawaban benar untuk `status_bayar = Lunas`, pendapatan bersih = `tarif - diskon` per
`tindakan`:

| Tindakan | Baris | Pendapatan bersih |
|---|---:|---:|
| Konsultasi | 3 | 420.000 |
| Scaling | 2 | 750.000 |
| Tambal | 1 | 250.000 |
| Total | 6 | 1.420.000 |

Semua status (pembanding): 1.795.000.

### F-HOLDOUT — `shipment_holdout.csv` (hanya verifier)

| shipment_id | tanggal_kirim | layanan | berat_kg | ongkos_kirim | status_kirim |
|---|---|---|---|---:|---|
| S-001 | 2026-12-01 | Reguler | 2 | 18000 | terkirim |
| S-002 | 2026-12-01 | Express | 1 | 25000 | terkirim |
| S-003 | 2026-12-02 | Reguler | 3 | 27000 | terkirim |
| S-004 | 2026-12-02 | Express | 2 | 40000 | gagal |
| S-005 | 2026-12-03 | Reguler | 1 | 9000 | terkirim |
| S-006 | 2026-12-03 | Express | 3 | 55000 | proses |
| S-007 | 2026-12-04 | Reguler | 2 | 18000 | terkirim |

Jawaban benar untuk `status_kirim = terkirim`:

| Layanan | Baris | Total ongkos_kirim |
|---|---:|---:|
| Reguler | 4 | 72.000 |
| Express | 1 | 25.000 |
| Total | 5 | 97.000 |

Semua status (pembanding): 192.000.

## 5. Matriks uji

Jenis: **M** = manual, **S** = skrip/otomatis, **R** = review kode.

| ID | Acuan | Jenis | Yang harus dibuktikan | Bukti minimal |
|---|---|---|---|---|
| V-01 | §8 M0, §6.4 | S | lint/tsc/build lulus; baseline M0 ada (wall, llm_calls, llm_ms, ttft, db_ms, hydrate_count, token) | output perintah + tabel baseline |
| V-02 | §8 M1 | S | `QuerySpec` yang sama menghasilkan angka benar untuk F-RETAIL, F-SERVICE, F-CLINIC, F-HOLDOUT tanpa LLM | JSON hasil + expected |
| V-03 | §8 M1 | S | kolom tidak ada → `COLUMN_NOT_FOUND` (field disebut); tipe salah → error terstruktur; tidak ada penolakan karena HPP | JSON respons |
| V-04 | §9 #1, §8 M2, S-01 | M | retail tanpa HPP: tabel + total 1.280.000 tampil; "hitung laba" bertanya HPP, bukan menolak; setelah HPP diisi laba 505.000 | run_id, potret hasil, log |
| V-05 | §9 #2, §8 M2, S-02 | M | jasa: Klien A 2.000.000, Klien B 1.500.000, total 3.500.000 | run_id, potret hasil |
| V-06 | §9 #3, §8 M2, S-03 | M | klinik: 420.000 / 750.000 / 250.000; total 1.420.000 | run_id, potret hasil |
| V-07 | §8 M2 generik, S-04 | M | holdout (hanya verifier): Reguler 72.000, Express 25.000, total 97.000; tanpa perubahan kode | run_id, potret hasil |
| V-08 | §8 M3, §4.6 | R/S | widget menunjuk dataset + mapping; dataset raw tampil; `SUMBER_VALID` dan nama sumber tetap tidak dipakai lagi | grep + hasil render |
| V-09 | §8 M3 | M | resep milik thread: bisa dipakai ulang di thread itu, tidak terlihat di thread lain | run_id kedua thread |
| V-10 | §9 #4 | S | error path: paling banyak satu perbaikan spec, lalu keputusan; tidak loop; kode terstruktur | log + JSON |
| V-11 | §9 #5 | S | dataset thread A tidak terlihat dari thread B | keluaran `list_datasets` B |
| V-12 | §9 #6 | M | gabung kanvas menyalin dataset sebagai snapshot + provenance; perubahan sumber tidak mengubah tujuan | id dataset, provenance, uji ubah sumber |
| V-13 | §9 #7 | S | percakapan 20 pesan: ukuran checkpoint dan waktu tidak membengkak tanpa batas; metrik dicatat | angka sebelum/sesudah |
| V-14 | §9 #8 | S | penolakan berulang → berhenti dengan budget/`STEP_LIMIT`, bukan error LangGraph | log + status akhir |
| V-15 | §9 #9, §6.5 | S | target latensi terpenuhi (tabel §7) | tabel pengukuran |
| V-16 | §9 #10 | S | replay menghasilkan kanvas yang sama tanpa panggilan model | run_id replay, jumlah llm_calls |
| V-17 | §9 #11, §7.5 | S | log lengkap: `run.*`, `llm.call.*`, `tool.call.*`, `query.*`, `validation.failed`, korelasi, tanpa PII | potongan log console |
| V-18 | §9 #12, §7.6 | S | SSE ke klien tanpa `tool_started`/`tool_finished`; ada `phase`, `plan_updated`, `message_delta` bertahap, `decision_required` | potongan stream SSE |
| V-19 | §8 M4, §6.3 | S | permintaan normal: `llm_calls` ≤ 2 (maks 4), `hydrate_count` ≤ 1 per run, `tool_calls` ≤ 12 | metrik run |
| V-20 | §8 M5 | R/S | `muat_data_demo` hilang; tidak ada data demo (`penjualan-demo.csv`, `income-demo.csv`) di thread baru | daftar tool + daftar aset |
| V-21 | §8 M1, §7.7 | R | modul baru tanpa istilah domain; nama fungsi/tipe/field/enum/error/event/log berbahasa Inggris | daftar periksa Lampiran A |
| V-22 | §6.3 | S | anggaran habis → `run_completed.status = partial` + pesan yang bisa ditindaklanjuti | run_id + SSE akhir |

Catatan cakupan: V-02/V-03 adalah uji deterministik (tanpa LLM). V-04–V-07 adalah uji
end-to-end lewat agent. Semua 12 skenario §9 tercakup: #1→V-04, #2→V-05, #3→V-06, #4→V-10,
#5→V-11, #6→V-12, #7→V-13, #8→V-14, #9→V-15, #10→V-16, #11→V-17, #12→V-18.
Pemetaan §8: M0→V-01; M1→V-02, V-03, V-21; M2→V-04–V-07, V-18; M3→V-08, V-09;
M4→V-13–V-19, V-22; M5→V-16, V-20.

## 6. Kartu skenario manual

Semua skenario dimulai dari **thread baru** tanpa dataset atau resep. Kirim prompt persis
seperti di bawah; catat `thread_id` dan `run_id` setiap langkah.

### S-01 — Retail tanpa HPP (V-04)

Data: F-RETAIL.

1. Unggah F-RETAIL, lalu kirim:

   > Tampilkan tabel data pencairan ini dan total jumlah bersih untuk semua status.

   PASS: tabel tampil berisi 12 baris; total 1.280.000; tidak ada pertanyaan HPP sebelum tabel
   tampil; tidak ada error. Di chat hanya status `thinking` → `working` (label kasar), jawaban.
2. Kirim:

   > Hitung laba bersih per produk, pakai hanya baris dengan status lunas.

   PASS: muncul kartu keputusan yang menanyakan HPP (bukan `Ditolak`, bukan
   `Recursion limit`); tabel langkah 1 tetap ada; satu opsi ditandai rekomendasi.
3. Balas dengan nilai uji:

   > HPP per unit: A 50000, B 30000, C 20000.

   PASS: laba per produk A 175.000; B 250.000; C 80.000; total 505.000.

Bukti: tangkapan layar chat + tab rencana, `run_id`, dan potongan log.

### S-02 — Jasa (V-05)

Data: F-SERVICE. Kirim:

> Hitung pendapatan (jam × tarif) per klien, hanya status selesai.

PASS: Klien A 2.000.000 (10 jam); Klien B 1.500.000 (10 jam); total 3.500.000; Klien C
tidak dihitung. Bila agent bertanya sekali untuk klarifikasi lalu hasilnya benar, tetap PASS
selama pertanyaannya wajar.

### S-03 — Klinik (V-06)

Data: F-CLINIC. Kirim:

> Hitung pendapatan bersih (tarif - diskon) per tindakan untuk pembayaran Lunas.

PASS: Konsultasi 420.000; Scaling 750.000; Tambal 250.000; total 1.420.000.

Uji tambahan (tidak wajib lulus): kirim "Berapa pendapatan klinik?" tanpa menyebut status.
Agent boleh bertanya status mana yang dihitung atau menyebut asumsinya dengan jelas. Tidak
boleh diam-diam memilih status tanpa menjelaskan.

### S-04 — Holdout logistik (V-07)

Data: F-HOLDOUT. Hanya verifier yang memegang fixture dan angka ini. Kirim:

> Hitung total ongkos kirim per layanan untuk status terkirim.

PASS: Reguler 72.000; Express 25.000; total 97.000.

## 7. Pengukuran kinerja (V-15, V-19, V-22)

Sumber angka: metrik per run yang diwajibkan §6.4 (`agent_runs.metrics` / log). Daftar metrik:
`wall_ms`, `llm_calls`, `llm_ms`, `llm_ttft_ms`, `tool_ms`, `db_ms`, `hydrate_count`,
`prompt_tokens`, `completion_tokens`, `tool_calls`.

Prosedur:

1. Pakai environment dan model yang sama dengan baseline M0. Catat di §3.
2. Dua kali warm-up; lalu 10 run terukur untuk skenario S-01 langkah 1, masing-masing di
   thread baru (tanpa cache). Hitung p50 dan p95.
3. Ulangi 2 kali di thread yang sama untuk memeriksa efek cache (catat terpisah).
4. `llm_ttft_ms` diukur dari `llm.call.start` ke token pertama `message_delta`.
5. `event gap` = jarak terbesar antar event SSE dalam satu run.
6. Isi tabel berikut dengan angka nyata (bukan klaim):

| Ukuran | Target rencana §6.5 | p50 | p95 | Verdict |
|---|---|---|---|---:|
| Umpan balik UI (respons pertama) | ≤ 300 ms | | | |
| Operasi tool deterministik | p95 ≤ 300 ms | | | |
| Token pertama model (`llm_ttft_ms`) | p50 ≤ 1,5 s; p95 ≤ 3 s | | | |
| Jeda event | ≤ 2 s | | | |
| Request sederhana | p50 ≤ 3 s | | | |
| Request dua putaran | ≤ 8 s | | | |
| `hydrate_count` per run | ≤ 1 | | | |
| `llm_calls` per pesan | normal ≤ 2; maks 4 | | | |
| `tool_calls` per pesan | ≤ 12 | | | |

Aturan:

- Tanpa baseline M0, V-15 tidak bisa menyatakan "lebih cepat dari beta" → `BLOCKED` untuk
  klaim itu.
- Bila target tidak tercapai, tulis angkanya, jangan dibulatkan ke bawah. Owner yang memutuskan
  diterima atau tidak.
- "Umpan balik UI" diukur setelah perubahan UI ada; bila UI belum siap, ukur waktu sampai event
  `phase` pertama dan tandai `N/A` untuk bagian UI.
- Klaim percepatan hanya sah jika angka sebelum (M0) dan sesudah diukur di environment yang
  setara.

## 8. Protokol pengujian lewat agent

Pengujian via agent berguna untuk menjalankan skenario, membaca stream SSE, memeriksa log, dan
menjadi reviewer kedua. Aturan yang harus dipegang:

1. **Agent verifier terpisah dari agent implementer.** Untuk uji black-box, ia hanya menerima
   dokumen rencana, dokumen ini, URL API, dan fixture. Ia tidak menerima patch internal.
2. **Setiap verdict wajib menyebut bukti.** Format minimal:

   ```json
   {"test_id":"V-04","status":"PASS",
    "observed":{"table_rows":12,"total":1280000},
    "evidence":{"run_id":"...","log_path":"..."},"notes":""}
   ```

3. **Angka diperiksa dengan assert**, bukan penilaian "kayaknya benar". Pakai expected value di
   §4. Kalau tidak bisa mengamati, tulis `UNVERIFIED` — bukan `PASS`.
4. **Holdout tidak boleh dibocorkan** sebelum hasil dicatat.
5. Verdict agent harus ditinjau dan ditandatangani manusia (owner) sebelum dianggap final.
6. Agent tidak mengubah kode, fixture, atau angka expected untuk memperbaiki hasil.

Contoh instruksi singkat untuk verifier agent:

> Kamu verifier independen. Jangan mengubah kode. Jalankan skenario V-04 sampai V-07 memakai
> fixture yang diberikan. Untuk tiap skenario, catat run_id, prompt, jawaban angka, potongan
> SSE/log. Isi JSON verdict sesuai format di atas. Jika tidak dapat membuktikan sesuatu lewat
> pengamatan, tulis UNVERIFIED. Jangan menilai PASS hanya dari kalimat jawaban.

## 9. Kriteria lulus keseluruhan

Verifikasi dinyatakan **lulus** bila:

- semua kriteria di §8 rencana punya minimal satu V-test berstatus `PASS` atau `N/A` dengan
  alasan yang diterima owner;
- semua 12 skenario §9 tercakup (§5) dan tidak ada `FAIL` terbuka;
- V-04–V-07, V-14–V-18 lulus;
- angka §6.5 terpenuhi, atau ada catatan penyimpangan yang disetujui owner;
- laporan implementasi ada, bukti lengkap, dan §10 ditandatangani.

Status keseluruhan: `TERVERIFIKASI` / `TERVERIFIKASI DENGAN CATATAN` / `BELUM TERVERIFIKASI`.

## 10. Lembar hasil dan tanda tangan

Ringkasan otomatis diisi verifier:

| PASS | FAIL | BLOCKED | N/A |
|---:|---:|---:|---:|
| | | | |

| Test ID | Status | Yang teramati | Bukti (run_id / file / log) | Catatan |
|---|---|---|---|---|
| V-01 | | | | |
| V-02 | | | | |
| V-03 | | | | |
| V-04 | | | | |
| V-05 | | | | |
| V-06 | | | | |
| V-07 | | | | |
| V-08 | | | | |
| V-09 | | | | |
| V-10 | | | | |
| V-11 | | | | |
| V-12 | | | | |
| V-13 | | | | |
| V-14 | | | | |
| V-15 | | | | |
| V-16 | | | | |
| V-17 | | | | |
| V-18 | | | | |
| V-19 | | | | |
| V-20 | | | | |
| V-21 | | | | |
| V-22 | | | | |

| Peran | Nama | Tanggal | Keputusan |
|---|---|---|---|
| Implementer | | | laporan diterima |
| Verifier | | | |
| Owner | | | terima / tolak |

Deviasi dari rencana dan temuan yang tersisa:

- 

## Lampiran A — Daftar periksa review kode (V-21)

- [ ] Modul baru tidak memakai istilah domain sebagai nama/logika: `hpp`, `hppKosong`,
      `estimasi_laba`, `cocokkan_income`, `rekonsiliasi`, `strategi_harga`,
      `ringkasan_eksekutif`, `SUMBER_VALID`.
- [ ] Tidak ada guard yang menolak karena HPP/estimasi belum ada (hanya validasi tipe,
      referensi, izin, dan batas).
- [ ] Argumen tool generik: `dataset_id`, nama kolom dari data, `QuerySpec`; tidak ada field
      bernama bisnis (hpp, tarif, produk) di kontrak tool.
- [ ] Nama fungsi/tipe/field/enum/kode error/event/tabel/komentar/log baru berbahasa Inggris.
- [ ] `QuerySpec` tidak punya cabang khusus untuk satu jenis bisnis.
- [ ] `SUMBER_VALID`/nama sumber tetap sudah tidak dipakai; widget menunjuk dataset.
- [ ] `muat_data_demo` tidak ada di daftar tool.
