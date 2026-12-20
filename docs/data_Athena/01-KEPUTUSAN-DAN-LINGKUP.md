# 01 — Keputusan, Prinsip, dan Lingkup

Dokumen ini mengunci keputusan arsitektur data Athena dan menjadi rujukan tertinggi ketika ada dokumen lain yang berbeda. Fokus: **lapisan persistensi**; rumus bisnis di `lib/analysis/engine.ts` dan perilaku agen di `lib/agent/` tidak diubah kecuali titik persistensinya.

---

## 1. Konteks saat ini (fakta kode `main/`)

| Aspek | Kondisi sekarang | Target dokumen ini |
|---|---|---|
| Workspace store | `Map<string, WorkspaceData>` di `globalThis.__athenaWorkspaceStore` (`lib/analysis/store.ts`) | Tabel relasional di Postgres, diakses lewat repository |
| State agen | `MemorySaver` di `globalThis.__athenaCheckpointer` (`lib/agent/graph.ts`) | `PostgresSaver` per `thread_id` |
| File mentah | `rawRows` di memori; file asli hanya buffer saat request | Bytes di Supabase Storage privat; metadata di `files`, mapping di `file_mappings` |
| Auth | Tidak ada; `workspaceId` dari body/query, default `"default"` | Supabase Auth; workspace & thread diambil dari sesi |
| Kuota | Tidak ada | `profiles`, `user_limits`, `usage_daily`, `limit_audit_log` |
| API | `/api/agent`, `/api/agent/stream`, `/api/files`, `/api/workspace` | Kontrak sama + sesi + kode error + event `usage_updated` |
| UI | `/workspace` masih presentasional (belum memanggil API) | Halaman `/admin/users` baru; widget kuota opsional |
| Database | Belum ada | Drizzle ORM + drizzle-kit + Postgres Supabase |

**Implikasi penting:** karena Vercel serverless tidak menjamin proses yang sama antar-request/instance, semua state yang harus bertahan (workspace, kuota, checkpoint, percakapan, audit) **wajib** di Postgres. Memori hanya boleh menjadi unit-of-work sementara di dalam satu request.

---

## 2. Keputusan arsitektur final

### 2.1 Model data 4B relasional

- Setiap entitas domain punya tabel sendiri: identitas, kuota, workspace, produk, tarif, file, baris penjualan/income, dataset, kanvas, usulan, keputusan approval, audit, draft, thread, run, trace.
- **JSONB hanya untuk payload turunan/opaque** berikut (daftar tertutup; menambah kolom JSONB baru butuh pembaruan dokumen ini):
  1. `datasets.parameters` dan `datasets.payload` — output engine berversi (estimasi, rekonsiliasi, strategi harga, ringkasan eksekutif).
  2. `canvas_widgets.options` — opsi render bebas.
  3. `files.headers`, `files.column_profile`, `files.masked_sample` — metadata hasil parsing & masking.
  4. `file_mappings.mapping` — peta `field kanonik → nama kolom sumber`.
  5. `pending_actions.parameters`, `final_parameters`, `evidence`.
  6. `approval_decisions.final_parameters`.
  7. `audit_logs.before_value`, `after_value`, `undo_snapshot`.
  8. `limit_audit_log.before_value`, `after_value`.
  9. `user_answers.answer`.
- Semua angka uang disimpan di kolom `NUMERIC(14,2)`; persentase tarif di `NUMERIC(5,2)`; tanggal kalender di `DATE`; waktu di `TIMESTAMPTZ`.
- Alasan memilih 4B: constraint & audit ditegakkan database, update parsial, query lintas data mudah, tiap domain punya pemilik jelas, cocok dengan target arsitektur di `ARCHITECTURE.md`.

### 2.2 Supabase sebagai platform data

- **Postgres** untuk semua data relasional.
- **Auth** untuk identitas; aplikasi memakai cookie session (`@supabase/ssr`), bukan token di localStorage.
- **Storage** bucket privat `business-files` untuk file mentah CSV/XLSX.
- Service role key hanya di server; tidak ada tabel yang diakses browser langsung.

### 2.3 Akses data dari Next.js

- Semua query lewat **route handler / server component / server action** menggunakan `lib/db` (Drizzle + driver `postgres`, `prepare: false` pada transaction pooler).
- Tidak ada pemanggilan DB di module scope atau saat build/prerender (ingat `cacheComponents: true`; halaman DB harus dinamis karena membaca cookie sesi).
- Repository adalah satu-satunya lapisan yang menyusun SQL; route dan tools memanggil **service** yang membungkus transaksi.

### 2.4 Pembayaran, angka, dan pembulatan

- DB: `NUMERIC(14,2)`; driver mengembalikan string → dikonversi ke `Decimal` (`decimal.js`), lalu ke `number` hanya di DTO untuk engine (nilai rupiah bulat ≤ 2^53 aman).
- Aritmetika uang di engine wajib `Decimal`; pembulatan hanya di batas output (`toRupiahNumber`, `toDecimalPlaces(0/2)`).
- Dilarang menulis `harga * qty` dengan `number` di kode baru.

### 2.5 Identitas & ID

- PK tabel: `uuid` dengan `gen_random_uuid()`.
- ID yang dikirim ke klien/tool (`workspace_id`, `file_id`, `action_id`, `audit_id`, `thread_id`, `run_id`, `trace_id` untuk tool trace) berupa string UUID (kecuali `trace_id` yang tetap teks pendek `tr_<8 hex>` untuk SSE).
- Kode tidak boleh lagi mem-parse prefix (`act_`, `file_`, `sr_`, `ir_`, `drf_`, `aud_`, `dec_`, `run_`). `run_id` SSE sekarang UUID tanpa prefix.
- `question_id` bebas (text) dari LLM, unik per `(thread_id, question_id)`.

### 2.6 Uang & waktu

- Tanggal kuota memakai **Asia/Jakarta (WIB)**: `day = YYYY-MM-DD` dihitung dari `new Date()` dengan `Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" })`. Batas bulan = `day` dengan tanggal `01`.
- Tanggal bisnis (`sale_date`, `payout_date`) disimpan sebagai `DATE` dan diperlakukan sebagai tanggal kalender WIB, bukan UTC. Bila kolom tanggal file kosong, fallback = tanggal hari ini WIB.
- Timestamp disimpan `timestamptz`, dikirim ke klien sebagai ISO-8601 UTC.

### 2.7 Tanpa Redis (MVP)

Kuota, run lock, idempotensi approval, dan versioning dataset diselesaikan di Postgres dengan:
- `UPDATE ... WHERE` atomik + partial unique index;
- `SELECT ... FOR UPDATE` pada baris `workspaces` untuk serialisasi mutasi workspace;
- `pg_advisory_xact_lock` per user untuk reservasi kuota;
- transaksi singkat; tidak ada lock yang ditahan selama panggilan LLM.

Pemicu untuk meninjau ulang Redis (di luar MVP): butuh rate limit multi-instance bervolume tinggi, queue job async, caching panas, atau pub/sub lintas instance.

### 2.8 Vercel

- Runtime: route handlers & server components Next.js 16. `cacheComponents: true` → route handler tidak mengekspor `runtime`/`dynamic`; halaman yang membaca sesi otomatis dinamis.
- Koneksi: **transaction pooler** Supabase (port 6543) untuk runtime; **direct/session** (5432) untuk migration dan setup.
- Migration dijalankan di CI/pre-deploy (bukan saat build/runtime function).
- Region Supabase dipilih paling dekat dengan region function Vercel.
- Detail di [10-OPERASIONAL-VERCEL-SUPABASE.md](./10-OPERASIONAL-VERCEL-SUPABASE.md).

---

## 3. Ruang lingkup MVP

### Termasuk

- Skema 4B lengkap (22 tabel) + tabel checkpointer LangGraph.
- Supabase Auth (email/password), sesi cookie, provisioning akun (`profiles`, `user_limits`, `workspaces`, `fee_rules`, `canvases`).
- Kuota per akun: `daily_tokens`, `monthly_tokens`, `daily_runs`, `max_output_tokens`, `is_active`; penegakan di route agen; pencatatan token dari `usage_metadata`; event SSE `usage_updated`.
- Dashboard admin `/admin/users` + audit perubahan limit.
- Semua endpoint lama (`/api/agent`, `/api/agent/stream`, `/api/files`, `/api/workspace`) dipindah ke DB dengan sesi; tambah `GET /api/me/usage`, `GET /api/health`.
- Storage privat + upload flow + mapping ulang dari Storage.
- `PostgresSaver` + `threads`, `agent_runs`, `tool_traces`, `user_answers`.
- RLS sebagai defense-in-depth, trigger append-only, backup/migration/seeding.

### Tidak termasuk (non-goal MVP)

- Multi-user dalam satu workspace, undangan, atau banyak workspace per akun.
- Kolaborasi realtime, Supabase Realtime, WebSocket.
- Billing/payment gateway, top-up kuota mandiri.
- Antrian job async (BullMQ/QStash) atau background worker terpisah.
- Normalisasi isi payload dataset menjadi kolom (tetap JSONB berversi).
- Pencarian lintas workspace oleh admin; admin **tidak** diberi akses ke isi data bisnis user.
- SSO/OAuth, MFA, manajemen peran lewat UI.
- Multi-file merge untuk file sejenis (perilaku lama dipertahankan: mapping file terbaru mengganti baris sejenis).
- Penghapusan permanen akun/workspace oleh user.
- Redis.

---

## 4. Peran & otorisasi

| Aktor | Boleh | Tidak boleh |
|---|---|---|
| `user` (pemilik workspace) | Baca/tulis workspace miliknya lewat API; upload file; jalankan agen sesuai kuota; decide/undo; lihat kuota sendiri | Mengakses workspace/thread user lain; mengubah limit; melihat data user lain |
| `admin` | Semua yang dilakukan user pada workspace miliknya sendiri; membuka `/admin/users`; melihat agregat pemakaian & limit semua user; mengubah `user_limits`; toggle `is_active` | Mengakses isi workspace/file/percakapan user lain; mengubah role; menonaktifkan akunnya sendiri |
| `service` (server) | Menjalankan query/transaksi, Storage, admin API Supabase | Tidak pernah diekspos ke browser |

Aturan akses objek:
- Resource milik user lain → **404** (bukan 403) agar tidak membocorkan keberadaan.
- Resource milik sendiri tapi akun nonaktif (`is_active=false`) → **403 `ACCOUNT_INACTIVE`** untuk operasi agen/tulis; baca tetap boleh (kecuali admin mencabut akses).
- Endpoint admin: non-admin → **404** (halaman) / **403** (server action).

---

## 5. Glosarium istilah (kode ↔ DB)

| Istilah di kode (`WorkspaceData`) | Kolom/tabel DB | Catatan |
|---|---|---|
| `workspaceId` | `workspaces.id` | UUID; tidak ada `"default"` |
| `feeRule.kanal` | `fee_rules.channel` | Default `"Marketplace Default"` |
| `feeRule.persenPotongan` | `fee_rules.fee_percent` | 0–80 |
| `feeRule.biayaTetap` | `fee_rules.fixed_fee` | Rupiah |
| `products` (Map by nama) | `products` | Unik `(workspace_id, name)` |
| `produk` (di baris) | `sales_rows.product` | Teks nama produk |
| `hargaSatuan` | `sales_rows.unit_price` | NUMERIC |
| `tanggal` | `sales_rows.sale_date` | DATE |
| `orderId` | `order_id` | Teks |
| `qty` | `qty` | Integer > 0 |
| `status` baris penjualan | `sales_rows.status` | `selesai/diproses/batal/retur` |
| `rowHash` / `isDuplicate` / `excluded` | `row_hash` / `is_duplicate` / `excluded` | Dedup penjualan |
| `jumlahBersih` | `income_rows.net_amount` | NUMERIC |
| `potonganTotal` | `income_rows.total_deduction` | NUMERIC NULL |
| `tanggalCair` | `income_rows.payout_date` | DATE |
| `isRefund` | `income_rows.is_refund` | Boolean |
| `files[].jenis` | `files.kind` | `penjualan/income` |
| `files[].nama` | `files.name` | Nama tampilan tersanitasi |
| `files[].ukuran` | `files.size_bytes` | ≤ 5 MB |
| `files[].status` | `files.status` | `terunggah/terpetakan` (sama dengan DTO) |
| `files[].kolomProfil` | `files.column_profile` | JSONB |
| `files[].sampleTersamar` | `files.masked_sample` | JSONB |
| `files[].mapping` | `file_mappings.mapping` | Tabel terpisah |
| `files[].rawRows` | **tidak ada di DB** | Bytes di Storage; dibaca ulang saat mapping |
| `activeTemplateId` + `canvasWidgets` | `canvases.template_id` + `canvas_widgets` | Satu canvas per workspace MVP |
| `datasets.{estimasi,rekonsiliasi,strategiHarga,ringkasanEksekutif}` | `datasets.kind` = `estimasi`, `rekonsiliasi`, `strategi_harga`, `ringkasan_eksekutif` | Versi aktif via `is_active` |
| `pendingActions[].jenis` | `pending_actions.kind` | Tiga jenis aksi |
| `pendingActions[].parameter` | `pending_actions.parameters` | JSONB |
| `pendingActions[].parameterFinal` | `pending_actions.final_parameters` | JSONB |
| `pendingActions[].alasan` | `pending_actions.reason` | Teks |
| `pendingActions[].bukti` | `pending_actions.evidence` | JSONB |
| `pendingActions[].catatan` | `pending_actions.note` | Teks |
| `approvalDecisions` (Map by actionId) | `approval_decisions` | Unik per `action_id` |
| `auditLogs[].aksi` | `audit_logs.action` | Teks |
| `auditLogs[].sebelum` / `sesudah` | `before_value` / `after_value` | JSONB |
| `auditLogs[].refActionId` | `audit_logs.ref_action_id` | FK ke `pending_actions` |
| `auditLogs[].undoSnapshot` | `audit_logs.undo_snapshot` | JSONB camelCase |
| `auditLogs[].undoneAt` | diturunkan dari baris undo (`undo_of_audit_id`) | Tidak ada kolom `undone_at`; audit tetap insert-only |
| `drafts[].isi` | `drafts.content` | Teks |
| `drafts[].archived` | `drafts.archived` | Boolean |

**Aturan JSONB:** isi kolom JSONB mempertahankan bentuk camelCase tipe TypeScript (mis. `undoSnapshot.previousValue`, `payload.perProduk`) agar bisa langsung dipakai engine/DTO; hanya kolom relasional yang memakai snake_case.

---

## 6. Rekonsiliasi dengan dokumen lama

| Dokumen | Isi lama | Keputusan di dokumen ini |
|---|---|---|
| `AGENT-TOOL-UI-CONTRACT.md` §12 | Tabel `workspaces`, `files`, `datasets`, `canvases`, `canvas_widgets`, `tool_traces`, `pending_actions`, `approval_decisions`, `audit_logs`; kolom Inggris snake_case; UUID | **Nama tabel dipertahankan** dan diperluas. Kolom disesuaikan ke kontrak ini bila berbeda (lihat bawah) |
| `AGENT-TOOL-UI-CONTRACT.md` §12 `canvas_widgets.source jsonb` | Referensi `{dataset_id, path}` | Diganti `source_key text` (allowlist `SUMBER_VALID`, mis. `"estimasi.per_produk"`) + `widget_key`; resolver membaca dataset aktif. Alasan: cocok dengan `resolveCanvas()` yang sudah ada dan tidak memungkinkan widget menunjuk dataset milik workspace lain |
| `AGENT-TOOL-UI-CONTRACT.md` §12 `tool_traces.arguments_summary jsonb`, `result_summary jsonb` | JSONB | Diganti teks ringkasan (`args_summary`, `result_summary`) agar argumen/hasil mentah (berpotensi PII) tidak tersimpan; sesuai `summarizeToolArgs/Result` |
| `ARCHITECTURE.md` §8.2 | `thread_plans`, `user_answers`, `fee_rules.sebelumnya`, `files` tanpa kolom profil | `thread_plans` **tidak dibuat** (rencana sudah ada di checkpoint graph); `user_answers` dibuat; `fee_rules` tanpa kolom `sebelumnya` (snapshot undo ada di `audit_logs.undo_snapshot`); metadata profil file ditambahkan ke `files` |
| `ARCHITECTURE.md` §9 | Bearer JWT di header; base `/api/v1`, Fastify terpisah | Aplikasi tetap satu Next.js app; sesi cookie Supabase untuk route `/api/*` yang sudah ada; tidak membuat Fastify di MVP |
| `store.ts` | `auditLogs.undoneAt` diupdate saat undo; `pendingActions` dihapus saat mapping ulang; ID prefix | Audit dibuat append-only (undo = baris baru + `undo_of_audit_id`); usulan terbuka dibatalkan (tidak dihapus) saat mapping ulang; ID UUID |
| `files.ts` | `rawRows` ikut di objek file; `ws.files` di-reset saat seed | `rawRows` di Storage; `files` historis dipertahankan; `seed_demo` hanya untuk workspace kosong |
| `types.ts` `IncomeRow` | Tidak punya `rowHash` | Ditambah `row_hash` di DB untuk audit/dedup |

Perbedaan lain yang muncul saat implementasi harus ditulis di [12-RISIKO-DAN-KEPUTUSAN-TERTUNDA.md](./12-RISIKO-DAN-KEPUTUSAN-TERTUNDA.md) dan memperbarui tabel ini.

---

## 7. Prinsip operasional yang tidak boleh dilanggar

1. **DB adalah sumber kebenaran.** Tidak ada fallback ke Map/`MemorySaver` di produksi.
2. **Fail-closed untuk kuota & auth.** Jika DB/limit tidak bisa dibaca, tolak operasi agen (`503 DB_UNAVAILABLE`), jangan lanjut tanpa cek.
3. **Satu transaksi untuk satu aksi bisnis.** Contoh: keputusan approval = update aksi + insert keputusan + efek data + audit append + dataset baru dalam satu transaksi.
4. **Kunci baris workspace dulu.** Setiap transaksi yang memutasi data workspace diawali `SELECT id FROM workspaces WHERE id = $1 FOR UPDATE` untuk serialisasi.
5. **Jangan menahan lock saat memanggil LLM atau Storage.** Lock hanya di transaksi pendek; panggilan jaringan dilakukan di luar transaksi.
6. **Tidak ada delete pada audit/approval.** `audit_logs` dan `approval_decisions` dilindungi trigger; `pending_actions` yang sudah diputuskan tidak bisa dihapus (`on delete restrict`).
7. **Data mentah tidak dikirim ke LLM.** Hanya konteks ringkas; sampel file dimasking; trace hanya ringkasan.
8. **Rahasia hanya di server.** `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DEEPSEEK_API_KEY` tidak boleh berprefix `NEXT_PUBLIC_`.
