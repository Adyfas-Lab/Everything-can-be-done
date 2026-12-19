# 12 — Risiko, Keputusan Tertunda, dan Pertanyaan Terbuka

Dokumen ini mencatat hal-hal yang **belum selesai** atau **sengaja diterima** oleh desain data layer Athena. Setiap risiko punya mitigasi; setiap keputusan tertunda punya pemicu untuk ditinjau ulang. Bila implementasi menyimpang dari kontrak 01–11, catat di sini dan perbarui dokumen terkait.

---

## 1. Risiko & mitigasi

Skala: **Dampak** (Tinggi/Sedang/Rendah) × **Peluang** (Tinggi/Sedang/Rendah).

| ID | Risiko | Dampak | Peluang | Mitigasi / perilaku saat ini | Status |
|---|---|---|---|---|---|
| R-01 | **Reservasi kuota bocor** bila proses Vercel mati setelah reserve sebelum reconcile (token terpotong konservatif sampai hari/bulan berganti) | Sedang | Sedang | Reserve & reconcile dalam transaksi pendek; `try/finally` release saat error; log `reserve`/`reconcile`/`release`; batas harian/bulanan mereset alami; runbook koreksi manual terdokumentasi (10 §11.3). Tidak ada job pembersih otomatis di MVP | Diterima |
| R-02 | **Run panjang terputus batas durasi Vercel** → `agent_runs` yatim `running`, thread terkunci `RUN_IN_PROGRESS`, stream putus tanpa `run_completed` | Tinggi | Sedang | Set `maxDuration` sesuai paket; timeout LLM per panggilan (60 dtk di 06; turunkan ke 25–35 dtk bila paket Hobby) + retry maks 1; `recursionLimit 25`; query pembersih orphan > 15 menit (07 §6.1, 10 §11.3); tidak ada retry otomatis stream yang putus | Terbuka — verifikasi di Tahap 7 |
| R-03 | **Latensi Vercel ↔ Supabase** membuat hidrasi (±10 query) + reserve lambat | Sedang | Sedang | Region function = region Supabase (10 §1); pool kecil & koneksi dipertahankan; query berindeks; ukur di Tahap 4/7 | Terbuka — konfirmasi region |
| R-04 | **Transaction pooler tidak cocok dengan prepared statement checkpointer** (`@langchain/langgraph-checkpoint-postgres` memakai `pg`) | Tinggi | Sedang | Drizzle `prepare:false`; checkpointer diuji pada pooler `:6543` di Tahap 5 lebih awal; fallback `CHECKPOINTER_DATABASE_URL` ke session pooler `:5432`; batas koneksi dipantau | Terbuka — spike Tahap 5 |
| R-05 | **Estimasi token tidak akurat**: `ceil(chars/3)+32` bisa lebih kecil dari aktual input sehingga pemakaian melewati limit sedikit setelah reconcile; atau lebih besar sehingga menolak terlalu awal | Sedang | Sedang | Rekonsiliasi memakai `usage_metadata` aktual; selisih input positif dicatat; `reserveOutput = min(max_output_tokens, remaining - inputEstimate)` dan minimal 16; error kuota ditampilkan jelas; perbaiki estimator di iterasi berikut (mis. tokenizer/provider count) | Diterima sementara |
| R-06 | **Tabel checkpointer terekspos via PostgREST** bila `setup()` menaruhnya di schema `public` dan anon key dipakai | Tinggi | Sedang | Setelah setup, `enable row level security` + `revoke all ... from anon, authenticated` untuk 4 tabel (07 §2.2); test DB-07 memverifikasi anon/authenticated gagal SELECT; bila library mendukung schema terpisah, gunakan itu | Mitigasi wajib Tahap 5/7 |
| R-07 | **RLS dilewati koneksi Drizzle (owner/service)** sehingga isolasi bergantung pada kode server | Tinggi | Sedang | Setiap query/service wajib filter `workspace_id` dari sesi; review kode; test E2E-C & DB-08; RLS hanya defense-in-depth. Jangan memberi user akses tulis langsung via PostgREST | Diterima dengan kontrol kode |
| R-08 | **Objek Storage yatim** (upload sukses, insert DB gagal & kompensasi ikut gagal) atau **objek hilang** (bytes tidak ada saat mapping) | Sedang | Rendah | Kompensasi best-effort + log `STORAGE_ORPHAN`; runbook pembersihan (10 §11.5); mapping gagal tanpa mutasi DB; tidak ada hapus otomatis | Diterima + runbook |
| R-09 | **Project Supabase free tier pause** setelah periode tanpa aktivitas → aplikasi mati total (DB + Storage) | Tinggi | Sedang | Untuk demo/produksi gunakan paket berbayar atau uptime monitor yang melakukan ping berkala; prosedur unpause di 10 §11.1; data tidak hilang saat pause | Terbuka — tergantung paket |
| R-10 | **Backup tidak mencakup Storage** dan retensi backup project terbatas; kehilangan data bila insiden | Tinggi | Rendah | Backup manual sebelum perubahan besar; restore drill; file dapat diunggah ulang; aktifkan PITR bila paket mendukung; catat kebijakan retensi aktual di checklist deploy | Terbuka — konfirmasi paket |
| R-11 | **Kredensial demo/admin bocor** (dibagikan di chat/screenshot) | Tinggi | Sedang | Password hanya di env seed, tidak di repo/dokumen; rotasi sebelum produksi & setelah demo; akun demo dibatasi kuota; admin panel tidak dapat diakses tanpa `profiles.role='admin'`; audit `limit_audit_log` | Mitigasi operasional |
| R-12 | **Perubahan parser di masa depan** membuat file lama di-parse berbeda saat mapping ulang (bytes asli tetap) | Sedang | Rendah | Parser diperlakukan sebagai kontrak stabil berversi (perubahan perilaku wajib test + catat di changelog); parser version column dapat ditambahkan nanti (migration add column) tanpa mengubah alur | Diterima |
| R-13 | **Akses langsung Storage/DB oleh admin platform Supabase** (di luar aplikasi) tidak bisa dibatasi oleh desain ini | Sedang | Rendah | Kebijakan akses anggota project Supabase (least privilege), MFA akun Supabase; rotasi key; bukan risiko yang bisa diselesaikan di kode | Diterima |
| R-14 | **Data pribadi di file** (nama/email/telepon pelanggan) ikut tersimpan di objek Storage; sampel tersamar hanya masking terbatas regex `PII_COLUMN_PATTERN` | Sedang | Sedang | Bytes asli tidak masuk DB & tidak dikirim ke LLM; `sampleTersamar` dimasking; log tanpa isi; akses bucket privat server-only; perluasan masker/retensi di keputusan tertunda | Diterima untuk MVP |
| R-15 | **Lock workspace menyerialkan semua mutasi**; bila satu transaksi lambat (mis. recompute 5.000 baris + latensi DB), request lain menunggu | Rendah | Sedang | Transaksi tanpa network; parser/transformasi di luar tx; ukuran data diverifikasi di test performa Tahap 4; bila perlu pisahkan recompute dengan compare-and-swap versi (ditunda) | Diterima |
| R-16 | **Recompute di dalam transaksi approval** membuat latensi keputusan lebih tinggi | Rendah | Sedang | Hanya 4 dataset deterministik dari ≤ 5.000 baris (target < 100 ms CPU); diukur di test; tidak memanggil LLM | Diterima |
| R-17 | **Drift skema / trigger manual** tidak ter-generate Drizzle | Sedang | Sedang | Trigger/RLS ditambahkan sebagai SQL manual yang di-review; test DB-01/02/05; CI `drizzle-kit check`; larangan mengedit migration yang sudah diterapkan | Mitigasi proses |
| R-18 | **Pemetaan error constraint rapuh** bila nama constraint berubah (Drizzle generate nama otomatis) | Sedang | Rendah | Nama constraint eksplisit di migration (`approval_decisions_action_id_key` dll.) dan test TX-11; fallback cek kode SQL + pesan domain | Mitigasi |
| R-19 | **Duplikat lintas jenis**: bytes identik tidak bisa diunggah sebagai `penjualan` dan `income` dalam workspace sama | Rendah | Rendah | Disengaja (dedup sha256 per workspace); belum ada endpoint hapus file; catat di §2 | Diterima |
| R-20 | **Perubahan validasi mapping** (qty ≤ 0 ditolak, tanggal harus valid) bisa menolak file yang dulu lolos | Sedang | Sedang | Diuji & didokumentasikan (08 §6.3); pesan error jelas per baris; file uji dari lapangan dicek di Tahap 4 sebelum rilis | Terbuka — validasi dengan data contoh nyata (anonim) |
| R-21 | **Kepatuhan privasi/ketentuan DeepSeek**: prompt & ringkasan bisnis dikirim ke API pihak ketiga | Sedang | Sedang | Hanya konteks ringkas & sampel tersamar dikirim; tidak ada file mentah/baris lengkap; `maxTokens` dibatasi; kunci hanya server; kebijakan data pihak ketiga dicatat di proposal | Diterima |
| R-22 | **Kebocoran `DATABASE_URL`/service role key** lewat log/error/bundle | Tinggi | Rendah | Tidak ada vars berprefix `NEXT_PUBLIC_` untuk rahasia; error generik; test OPS-02; rotasi insiden (10 §11.6) | Mitigasi wajib |

---

## 2. Keputusan yang sengaja ditunda (di luar MVP)

| # | Topik | Keputusan saat ini | Alasan ditunda | Pemicu tinjau ulang |
|---|---|---|---|---|
| D-01 | Multi-workspace / anggota tim / undangan | Satu akun = satu workspace (`workspaces.owner_id UNIQUE`); tidak ada `workspace_members` | Alur MVP single-user; otorisasi & UI sederhana | Ada kebutuhan kolaborasi; tambah tabel member + RLS + UI role workspace |
| D-02 | Banyak kanvas per workspace | Satu canvas (`canvases.workspace_id UNIQUE`) | Kode kini satu `activeTemplateId` + satu daftar widget | Kebutuhan beberapa skenario tersimpan |
| D-03 | Multi-file merge / beberapa file aktif per jenis | Mapping file terbaru mengganti seluruh baris jenis terkait | Perilaku lama dipertahankan | Kebutuhan menggabungkan beberapa bulan data; butuh kolom sumber per baris & aturan konflik |
| D-04 | Endpoint hapus/arsip file | Tidak ada; objek & baris `files` persisten | Tidak ada UI/kebutuhan MVP; dedup sha256 | Kebutuhan ganti file / koreksi salah unggah / hak penghapusan data |
| D-05 | Redis (rate limit, cache, queue) | Tidak dipakai; semua lewat Postgres | Volume MVP rendah; menghindari komponen infra tambahan | Traffic tinggi multi-instance, butuh job async/background, atau cache panas |
| D-06 | Tabel `messages` / `thread_plans` | Tidak dibuat; riwayat di checkpoint, rencana di state graph | Menghindari duplikasi sumber kebenaran | Kebutuhan pencarian riwayat/fitur berbagi percakapan |
| D-07 | Realtime / WebSocket / kolaborasi | Tidak ada | Di luar lingkup MVP | Kebutuhan kolaborasi langsung |
| D-08 | Billing/top-up kuota mandiri | Tidak ada; kuota diubah admin | MVP internal | Model komersialisasi |
| D-09 | Per-run token limit / kuota per template | Hanya limit per akun harian/bulanan & `max_output_tokens` per panggilan | Menambah kompleksitas kebijakan | Penyalahgunaan atau kebutuhan paket berjenjang |
| D-10 | Penghapusan akun / retensi PII otomatis | Tidak ada auto-purge; retensi manual | Kebijakan privasi belum final | Permintaan penghapusan data / audit kepatuhan |
| D-11 | Akses admin ke data bisnis user (impersonate) | Dilarang keras; admin hanya agregat & limit | Privasi & kepercayaan pengguna | Dukungan pelanggan terkelola (butuh consent + audit khusus) |
| D-12 | Paginasi / pencarian daftar admin | Semua akun tanpa paginasi (MVP) | Jumlah akun kecil | Akun > 200 |
| D-13 | Parser versioning di DB | Tidak ada kolom versi parser | Semua file baru di-parse parser saat ini | Perubahan perilaku parser signifikan |
| D-14 | Notifikasi email / reset password mandiri | Tidak ada di dokumen data; login & reset mengikuti fitur Supabase Auth yang diaktifkan nanti | UI auth belum menjadi lingkup dokumen ini | Pembuatan halaman login/akun |
| D-15 | Backup objek Storage & lifecycle | Tidak ada salinan otomatis; objek persisten | Biaya/kompleksitas MVP | Kebutuhan retensi file penting |
| D-16 | Job pembersih orphan run/reservasi/checkpoint | Manual via runbook SQL | Tidak ada worker/cron di MVP | Insiden berulang atau volume naik |
| D-17 | Penyesuaian kuota otomatis/refund | Tidak ada refund; token aktual yang terpakai tetap dihitung | Kesederhanaan & anti-abuse | Keluhan pengguna / analisis biaya |
| D-18 | Dukungan lebih dari satu region / DR multi-region | Satu project Supabase satu region | Biaya & kompleksitas | SLA produksi lebih tinggi |
| D-19 | Normalisasi payload dataset menjadi kolom | Tetap JSONB berversi | Engine sudah menghasilkan objek utuh; berversi untuk audit | Kebutuhan query metrik lintas workspace/BI |
| D-20 | Peran admin lebih dari satu tingkat / super-admin | `role` ∈ `user`/`admin`; admin tidak bisa menonaktifkan diri sendiri; role tidak bisa diubah dari UI | MVP | Kebutuhan tata kelola multi-admin |
| D-21 | Sesi Auth dicabut saat akun dinonaktifkan | `is_active=false` hanya memblokir operasi agen/tulis di aplikasi; sesi Supabase tidak dicabut | Cukup untuk MVP; butuh Admin API signOut | Kebutuhan keamanan lebih ketat |
| D-22 | TLS/SSL mode & rotasi connection pooler | String standar Supabase `sslmode=require` | Cukup | Kebijakan jaringan/keamanan khusus |

---

## 3. Pertanyaan terbuka (butuh keputusan pemilik produk/teknis)

| # | Pertanyaan | Mengapa penting | Default sementara di dokumen |
|---|---|---|---|
| Q-01 | Paket & region Supabase serta region function Vercel apa? | Menentukan batas koneksi, backup/PITR, pause free tier, latensi, timeout | Region Singapore `sin1`; asumsi paket mendukung backup dasar |
| Q-02 | Paket Vercel (Hobby/Pro) dan durasi maksimum function? | Menentukan `maxDuration` SSE & timeout LLM 60 dtk (06) | `maxDuration` disesuaikan paket; timeout LLM diturunkan ke 25–35 dtk bila Hobby |
| Q-03 | **Halaman login & alur auth UI**: dokumen 09 mengasumsikan `/login` (email/password Supabase). Apakah halaman login, logout, dan reset password dibuat di MVP? | Tanpa halaman login, admin/user tidak bisa masuk di produksi | `/login` dianggap ada sebelum Tahap 6 diuji E2E; minimal form email/password + logout |
| Q-04 | Nilai default kuota: `daily_tokens=20000`, `monthly_tokens=200000`, `daily_runs=50`, `max_output_tokens=320`? | Menentukan pengalaman demo & biaya API | Nilai tersebut di 03/06 |
| Q-05 | Apakah admin boleh mengubah limit sesama admin? | Kebijakan tata kelola | Boleh (kecuali menonaktifkan diri sendiri); role tidak diubah |
| Q-06 | Apakah perlu endpoint hapus file (koreksi unggah / privasi) di MVP? | Dedup sha256 saat ini membuat file yang salah tidak bisa diganti dengan bytes sama; penghapusan data sulit | Tidak ada; diusulkan ditambah sebelum rilis produksi bila diperlukan |
| Q-07 | Apakah objek Storage perlu backup/salinan berkala? | Backup DB tidak mencakup Storage | Tidak; file dapat diunggah ulang |
| Q-08 | Apakah validasi baru `qty > 0` & tanggal wajib valid diterima untuk file pengguna nyata? | Bisa menolak file lama yang dulu lolos | Diterima; validasi dengan sampel file anonim sebelum rilis |
| Q-09 | Kebijakan retensi data (berapa lama file, baris, checkpoint, run trace disimpan)? | Privasi & ukuran DB | Tidak ada auto-purge; checkpoint/trace > 90 hari dibersihkan manual |
| Q-10 | Apakah perlu enkripsi tingkat kolom untuk email/PII atau cukup enkripsi at-rest Supabase? | Kepatuhan privasi | Enkripsi at-rest Supabase; sampel file dimasking |
| Q-11 | Siapa yang memegang & merotasi kredensial akun demo/admin? | Keamanan demo | Env seed; rotasi sebelum produksi & setelah demo |
| Q-12 | Apakah `is_active=false` harus mencabut sesi Supabase user? | Keamanan akun nonaktif | Tidak di MVP; blokir di aplikasi (403) |
| Q-13 | Skema checkpointer di `public` (dengan revoke/RLS) atau schema terpisah bila didukung versi library? | Keamanan & kerapian schema | Ikuti dukungan versi library; default `public` + revoke/RLS |
| Q-14 | Apakah perlu dukungan LLM selain DeepSeek (usage metadata berbeda)? | Akuntansi token & fallback estimasi | Hanya DeepSeek; fallback estimasi sudah ada |

---

## 4. Catatan rekonsiliasi & changelog keputusan

| Tanggal | Perubahan | Alasan |
|---|---|---|
| 19 Des 2026 | Versi awal dokumen data layer 4B (13 file) | Keputusan pengguna: Supabase, Supabase Auth, Storage, Vercel, 4B, tanpa Redis |
| 19 Des 2026 | `canvas_widgets.source_key` + `widget_key`/`title`/`options` menggantikan `source jsonb` di kontrak lama | Selaras dengan `resolveCanvas` & allowlist `SUMBER_VALID`; mencegah widget menunjuk dataset lintas workspace |
| 19 Des 2026 | `tool_traces` memakai ringkasan teks (`args_summary`, `result_summary`), bukan JSONB | Menghindari penyimpanan argumen/hasil mentah berpotensi PII; sesuai `summarizeToolArgs/Result` |
| 19 Des 2026 | `audit_logs` tanpa `undone_at`; undo = baris baru dengan `undo_of_audit_id UNIQUE` | Audit benar-benar append-only (trigger menolak UPDATE/DELETE) |
| 19 Des 2026 | `thread_plans` tidak dibuat; `user_answers` dibuat | Rencana sudah ada di state graph/checkpoint; jawaban klarifikasi perlu persisten & idempoten |
| 19 Des 2026 | Status `files` di DB = `terunggah`/`terpetakan` (bukan `uploaded/mapped/failed`) | Menyamakan enum dengan DTO `UploadedFileSummary` yang sudah ada; tidak ada status `failed` karena upload/mapping yang gagal tidak meninggalkan baris |
| 19 Des 2026 | Event SSE `usage_updated` + `run_completed` selalu terkirim (termasuk `failed`); `run_id` UUID | Kontrak kuota & observability |
| 19 Des 2026 | Kode error `STORAGE_UNAVAILABLE` (503) ditambahkan | Membedakan kegagalan Storage dari DB; keduanya fail-closed |
| 19 Des 2026 | Validasi mapping: qty harus > 0, tanggal harus valid, field mapping harus sesuai jenis | Menjaga check constraint DB (`qty > 0`, `DATE` valid) dan integritas data; perubahan dari perilaku lama dicatat di 08 |
| 19 Des 2026 | Default `income` fallback tanggal memakai WIB (`jakartaDay()`) bukan UTC | Konsisten dengan tanggal bisnis WIB (01 §2.6) |
| 19 Des 2026 | `undo_snapshot` produk tidak mengubah `previous_price` (mengikuti kode lama) | Mempertahankan perilaku engine/undo yang ada; dicatat untuk ditinjau bila perlu |
| 19 Des 2026 | Admin dapat mengubah limit semua akun (termasuk admin lain), tidak dapat menonaktifkan diri sendiri, tidak dapat mengubah role | Kebijakan MVP; pertanyaan Q-05 |

**Penyimpangan yang ditemukan saat implementasi wajib ditambahkan ke tabel ini** dan memperbarui dokumen kontrak terkait dalam PR yang sama.

---

## 5. Risiko residual yang diterima secara sadar

1. Kuota dapat terpotong konservatif atau sedikit melebihi batas akibat estimasi token & crash setelah reserve (R-01, R-05) — diterima demi kesederhanaan tanpa Redis/worker.
2. Run yang terputus paksa platform meninggalkan `agent_runs` `running` sampai dibersihkan manual (R-02) — diterima untuk MVP.
3. Isolasi data bergantung pada pengecekan `workspace_id` di kode server; RLS bukan lapisan utama karena koneksi Drizzle (R-07) — diterima dengan review & test.
4. File mentah pengguna tersimpan di Storage tanpa enkripsi aplikasi tambahan dan tanpa retensi otomatis (R-14, D-10) — diterima untuk MVP; ditinjau untuk produksi.
5. Tidak ada jaminan ketersediaan SLA multi-region; downtime Supabase = aplikasi fail-closed (R-09, R-10, D-18) — diterima untuk MVP.
6. Performa optimal bergantung pada region Vercel = region Supabase (R-03) — dicek di checklist deploy.
