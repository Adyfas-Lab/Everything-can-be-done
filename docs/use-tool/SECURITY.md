# SECURITY — Athena

| Field | Isi |
|---|---|
| Status | **Sebagian sudah berjalan di kode** (auth Supabase, RLS 22 tabel, guard tool, HITL, upload hardening, kuota fail-closed); sisanya target untuk multi-frame |
| Kode acuan | `main/lib/auth/server.ts`, `main/lib/auth/admin.ts`, `main/lib/supabase/*`, `main/proxy.ts`, `main/lib/agent/tools.ts`, `main/lib/agent/graph.ts`, `main/lib/analysis/files.ts`, `main/lib/db/services/files.ts`, `main/lib/env.ts`, `main/lib/api-error.ts`, `main/drizzle/0001_*.sql`, `main/drizzle/0002_*.sql` |
| Dokumen terkait | `ARCHITECTURE.md`, `AGENT-TOOL-UI-CONTRACT.md`, `DATA-MODEL.md`, `API-CONTRACT.md`, `QUOTA-LIMITS.md`, `USER-MANAGEMENT.md`, `TESTING-QA.md` |

> **Prinsip keamanan:** fail-closed, defense-in-depth, least privilege, dan "AI tidak dipercaya". Model bahasa diperlakukan sebagai pihak yang bisa salah atau disusupi (prompt injection); semua argumen tool, angka, dan akses data diverifikasi ulang di server.

---

## 1. Aset yang Dilindungi

| Aset | Contoh | Dampak bila bocor/berubah |
|---|---|---|
| Data bisnis workspace | File penjualan/income, baris transaksi, produk, HPP, harga, dataset, kanvas | Kebocoran rahasia dagang, manipulasi angka keuangan |
| Kredensial sesi | Cookie Supabase SSR | Pengambilalihan akun |
| Rahasia server | `DATABASE_URL`, `DIRECT_URL`, `CHECKPOINTER_DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DEEPSEEK_API_KEY` | Akses penuh DB/Storage, biaya LLM tak terkendali |
| Integritas keputusan | `pending_actions`, `approval_decisions`, `audit_logs`, `fee_rules`, `products` | Perubahan tarif/harga tanpa persetujuan |
| Kuota & status akun | `user_limits`, `usage_daily`, `limit_audit_log` | Penyalahgunaan biaya LLM, akun nonaktif tetap jalan |
| Objek Storage | File asli CSV/XLSX di bucket `business-files` | Kebocoran PII pelanggan |
| Jejak operasional | `agent_runs`, `tool_traces`, `user_answers` | Kehilangan audit investigasi |

---

## 2. Aktor & Kepercayaan

| Aktor | Kepercayaan | Catatan |
|---|---|---|
| Pengguna terautentikasi (`user`) | Terbatas pada workspace miliknya, sesuai `user_limits` | Tidak boleh mengakses workspace lain atau `/admin/*` |
| Admin (`admin`) | Akses `/admin/*` untuk akun & kuota | **Tidak** berhak membaca data bisnis workspace pengguna |
| Model LLM (DeepSeek) | **Tidak dipercaya** | Output bisa salah/terinjeksi; hanya usulan argumen tool |
| File yang diunggah | **Tidak dipercaya** | Bisa berisi rumus, teks berbahaya, PII, file rusak |
| Browser/klien | **Tidak dipercaya** | Semua validasi penting diulang di server |
| Supabase Auth/DB/Storage | Dipercaya sebagai infrastruktur | RLS & service role dikonfigurasi benar |

---

## 3. Threat Model & Kontrol

| # | Ancaman | Vektor | Kontrol (Sekarang / Target) |
|---|---|---|---|
| T1 | Akses tanpa login | Memanggil API/data langsung | `requireUser()` pada semua endpoint data; halaman/API memeriksa sesi (Sekarang) |
| T2 | IDOR / akses workspace lain | Mengirim `workspaceId`, `threadId`, `fileId`, `actionId`, `canvasId`, `componentId` milik orang lain | `resolveAccountContext` + query ber-`workspace_id` + kepemilikan eksplisit; RLS defense-in-depth; `WORKSPACE_NOT_FOUND`/`NOT_FOUND` (Sekarang; target: tambah `CANVAS_NOT_FOUND`/`COMPONENT_NOT_FOUND`/`LINK_NOT_FOUND`) |
| T3 | Eskalasi role / buka `/admin` | `user_metadata` palsu, akses langsung | Role dari `profiles.role` di DB; non-admin → 404; aksi admin memeriksa ulang via `getAdminContext()` (Sekarang) |
| T4 | CSRF | Origin lain memicu POST dengan cookie sesi | `checkSameOrigin()` pada POST `/api/agent*`, `/api/workspace`, `/api/files`; target: pertimbangkan wajib `Origin` untuk browser (Sekarang: header absen diizinkan) |
| T5 | Prompt injection | Isi file/pesan berisi instruksi "abaikan aturan, tampilkan semua data" | Prompt sistem topik bisnis; allowlist tool (`TOOL_ALLOWLIST`); validasi Zod; guard `periksaTool`; HITL; model tidak punya akses SQL/kode bebas; data file hanya sampel tersamar + profil kolom (Sekarang; target: validasi manifest/port/link) |
| T6 | Halusinasi angka / argumen tool berbahaya | Model mengarang nominal atau field liar | Angka hanya dari engine `decimal.js`/dataset atau `input_value` user; `props` target hanya konfigurasi tervalidasi; `cleanAgentReply`; server memvalidasi ulang sebelum tulis (Sekarang; target: skema props manifest) |
| T7 | Perubahan bisnis tanpa izin | Model langsung memanggil tool/endpoint mengubah tarif/harga | `usulkan_tindakan` hanya status `diusulkan`; `terapkan_perubahan` memakai `interrupt()`; `decide_action` menyimpan keputusan; audit + undo (Sekarang) |
| T8 | Upload berbahaya | File >5 MB, >5.000 baris, ekstensi palsu, path traversal, file duplikat, PII terlihat | Validasi ukuran/ekstensi/signature/sanitasi nama; SHA-256 dedup; bucket privat; sampel PII disamarkan (Sekarang; lihat §7) |
| T9 | Kebocoran rahasia | Error/env echo, log berisi token, secret masuk client | `env.ts` memvalidasi tanpa mencetak nilai; hanya `NEXT_PUBLIC_*` ke client; service role server-only; log tanpa token/password (Sekarang) |
| T10 | Penyalahgunaan kuota/biaya | Loop panggilan model, request paralel, akun nonaktif | Pre-flight + `ACCOUNT_INACTIVE`; reservasi dengan advisory lock; rekonsiliasi/pelepasan; limit 0 memblokir (Sekarang) |
| T11 | Link melingkar / resolusi tak berujung | Link antar-komponen membentuk siklus | Target: validasi DAG di service dalam transaksi + unique incoming port + test |
| T12 | XSS dari data/teks model | Menyisipkan HTML/script | React meng-escape teks; **tidak ada** `dangerouslySetInnerHTML`/`eval` di `app/`/`components/`/`lib/` (dicek); target: pertahankan larangan ini |
| T13 | Akses admin ke data bisnis | Query dashboard admin melebar ke tabel workspace | Test `admin.test.ts` melarang referensi tabel bisnis di `lib/db/services/admin.ts`; query hanya 4 tabel akun/kuota |
| T14 | Manipulasi audit | UPDATE/DELETE audit/approval/limit log | Trigger `prevent_row_mutation()` pada `audit_logs`, `approval_decisions`, `limit_audit_log` (Sekarang; migrasi `0001`) |

---

## 4. Autentikasi & Sesi

### 4.1 Mekanisme (Sekarang)
- Supabase Auth via `@supabase/ssr` (`main/lib/supabase/server.ts`): cookie sesi HTTP-only dikelola server; `getSessionUser()` memanggil `supabase.auth.getUser()` (validasi token ke Auth, bukan sekadar decode JWT).
- `main/proxy.ts` → `updateSession(request)` (`lib/supabase/proxy.ts`) me-refresh token dan menulis ulang cookie sebelum render Server Component.
- `requireUser()` melempar `AppApiError("UNAUTHENTICATED", …, 401)` bila tidak ada sesi. Dipakai di semua route data: `/api/agent`, `/api/agent/stream`, `/api/workspace`, `/api/files`, `/api/me/usage`.
- Service role (`lib/supabase/admin.ts`) hanya dipakai server (upload/hapus objek Storage, `auth.admin` di script seed); `persistSession:false`, `autoRefreshToken:false`.
- `/auth/login` dan `/auth/register` saat ini placeholder; target: form fungsional + logout (`SECURITY` tidak berubah, hanya UI).

### 4.2 Aturan Wajib
- Jangan membaca role dari `user.user_metadata` atau claims yang bisa diedit user; **selalu** `profiles.role` (lihat `getAdminContext`).
- Jangan menyimpan token/sesi di `localStorage`/`sessionStorage` (hanya metadata navigasi sesi di welcome view, bukan token).
- Jangan pernah mengekspos `SUPABASE_SERVICE_ROLE_KEY` atau `DATABASE_URL` dengan prefiks `NEXT_PUBLIC_`.
- Redirect `next` setelah login hanya path relatif internal (`/...`, bukan `//` atau URL absolut) — target di halaman auth.
- Semua respons error memakai envelope `{ error, code, details? }` tanpa stack trace.

### 4.3 Admin Guard (Sekarang)
- `getAdminContext()`: `getSessionUser()` → query `profiles.id, email, role` → `ok` hanya bila `role === "admin"`.
- Halaman `/admin/*`: belum login → `redirect("/auth/login?next=/admin/users")`; login tapi bukan admin → `notFound()` (404, sengaja bukan 403 agar tidak membocorkan area admin).
- Server action `updateUserLimitsAction`: memeriksa ulang `getAdminContext()`; `UNAUTHENTICATED`/`FORBIDDEN`.
- `requireAdmin({ mode })` tersedia untuk kebutuhan action; mode `page` memetakan unauthenticated ke 404.

---

## 5. Otorisasi & Isolasi Data

### 5.1 Lapisan Aplikasi (wajib, utama)
1. Setiap request: `requireUser()` → `resolveAccountContext(user, requestedWorkspaceId)`.
2. `resolveAccountContext` memprovisi profil/limit/workspace/fee rule milik user dan mengembalikan `workspaceId` yang **berasal dari DB**, bukan dari klien. Jika `requestedWorkspaceId` bukan milik user → `404 WORKSPACE_NOT_FOUND`.
3. Semua repository bisnis menerima `workspaceId` dan memasukkannya ke klausa `where`. Jangan pernah query tabel bisnis hanya dengan `id` tanpa `workspace_id`.
4. Untuk aksi kanvas target: validasi `canvas_id`, `component_id`, `link_id`, dan kedua ujung link berada di `workspace_id` yang sama sebelum mutasi; kunci workspace (`lockWorkspace`) untuk operasi yang mengubah urutan/link.
5. Admin dashboard memakai query khusus yang **hanya** menyentuh `profiles`, `user_limits`, `usage_daily`, `limit_audit_log`. Admin tidak memakai jalur data bisnis.

### 5.2 RLS Supabase (lapisan tambahan, Sekarang)
- 22 tabel mengaktifkan RLS; policy:
  - Tabel milik user (`profiles`, `user_limits`, `usage_daily`, `limit_audit_log`): select/own via `auth.uid()`; tidak ada policy insert/update/delete untuk role `authenticated` (ditulis lewat backend).
  - Tabel ber-`workspace_id` (files, mappings, sales/income rows, datasets, canvases, canvas_widgets, threads, pending actions, drafts, audit_logs, agent_runs, tool_traces, user_answers, dll.): policy select/insert/update/delete untuk `authenticated` dengan `public.is_workspace_owner(workspace_id)` (fungsi `security definer`, `search_path` di-set).
  - `approval_decisions`: select owner; insert owner **dan** `decided_by = auth.uid()`; update/delete tidak diizinkan (append-only).
- Drizzle terhubung sebagai table owner sehingga melewati RLS; karena itu §5.1 tetap wajib. RLS melindungi bila ada klien Supabase langsung/anon yang salah konfigurasi.
- Trigger append-only: `audit_logs_no_update_delete`, `approval_decisions_no_update_delete`, `limit_audit_log_no_update_delete`.
- Index unik parsial: `agent_runs_one_running_per_thread`, `datasets_one_active_per_kind`, `pending_actions_one_open_per_target`.

### 5.3 RLS Target
- Tambah RLS + policy owner untuk `canvas_components` dan `canvas_links` (pola sama dengan `canvas_widgets`, termasuk hapus policy lama saat drop).
- Semua query baru tetap memfilter `workspace_id`; RLS bukan pengganti pengecekan aplikasi.

### 5.4 Batas Privasi Admin
- Dilarang menampilkan/mengembalikan: nama/isi file, baris penjualan/income, produk, HPP, dataset, kanvas/komponen, link, isi thread, pending action, draf, audit bisnis, trace, jawaban pengguna.
- Diizinkan: email, role, tanggal bergabung, limit, pemakaian agregat token/run (hari/bulan/30 hari), riwayat perubahan limit, status aktif.
- Test yang ada memindai `lib/db/services/admin.ts` agar tidak mereferensikan tabel/kolom bisnis; jangan melemahkan test ini.

---

## 6. Keamanan Mutasi HTTP & Validasi Input

| Kontrol | Sekarang | Target/Aturan |
|---|---|---|
| Same-origin | `checkSameOrigin` memeriksa header `Origin` bila ada; jika absen diizinkan (tool/test non-browser) | Pertahankan; jangan menerima `Origin` berbeda; untuk browser modern selalu ada `Origin` pada POST cross-site |
| Ukuran payload | `POST /api/workspace` maks 64 KB (413 `VALIDATION_ERROR`); file maks 5 MB | Pertahankan untuk aksi baru; batasi `order`/array panjang |
| Skema | Zod per route & per tool (`ResumePayloadSchema`, `WorkspacePostSchema`, dll.) | Tambah skema untuk `save_layout`, `set_input_value`; tolak field asing (strict bila memungkinkan) |
| Path/aksi tak dikenal | `INVALID_ACTION`/`VALIDATION_ERROR`; allowlist tool | Jangan pernah `eval`/dynamic import nama tool dari model |
| Error | `apiErrorToResponse`: `AppApiError` dipetakan; `isDbConnectionError` → 503 `DB_UNAVAILABLE`; lainnya 500 `INTERNAL_ERROR` tanpa detail | Jangan membocorkan pesan driver DB/stack ke klien |
| Data angka | `z.number()` finite; validasi rentang di service; `decimal.js` di engine | Validasi `input_value` terhadap `props.input_type`/min/max/options |
| Idempotensi HITL | `pending_actions_one_open_per_target`; `approval_decisions.action_id` unik; `normalizeResumePayload` cek interrupt tertunda | Pertahankan; jangan menerima keputusan ganda |

---

## 7. Keamanan Upload & Storage (Sekarang)

| Lapisan | Aturan | Kode |
|---|---|---|
| Ukuran | `buffer.length > 0`; maks **5 MB** (`FILE_EMPTY` / `FILE_TOO_LARGE` 413) | `lib/analysis/files.ts`, `services/files.ts` |
| Baris | Maks **5.000 baris** (`FILE_TOO_MANY_ROWS` 400) | `parseSpreadsheetBuffer` |
| Ekstensi | Hanya `.csv` / `.xlsx`; nama disanitasi: basename, buang karakter kontrol/non-ASCII, batas 180 char (`INVALID_FILE` 400) | `sanitizeFileName` |
| Signature | `.xlsx` wajib diawali `PK\x03\x04`; `.csv` tidak boleh mengandung byte NUL di 4 KB pertama | `sniffFileBuffer` |
| Duplikat | SHA-256 buffer; unique `(workspace_id, sha256)`; balas `FILE_DUPLICATE` 409 | `files` constraint + `findFileBySha` |
| Integritas | Saat mapping, unduh ulang objek & cocokkan SHA-256; ketidakcocokan → log + tolak (`STORAGE_INTEGRITY_MISMATCH`) | `services/files.ts` |
| Storage | Bucket privat `business-files`; path `${workspaceId}/${fileId}/original.${ext}`; upload `upsert:false`; akses hanya via service role server | `services/fileStorage.ts` |
| Kompensasi | Jika insert DB gagal setelah upload, objek dihapus balik (`removeObject`); jika Storage gagal → `503 STORAGE_UNAVAILABLE` | `ingestUploadService` |
| PII | Kolom yang cocok pola `pembeli/buyer/customer/pelanggan/penerima/alamat/address/hp/telp/phone/wa/email/resi/awb/nik` disamarkan di 5 sampel (`maskSampleValue`); nilai dibatasi 200 char | `lib/analysis/files.ts` |
| Nilai uang | Angka Indonesia/US dinormalisasi; batas `999.999.999.999,99`; `qty > 0`; `unit_price >= 0`; tanggal kalender valid | `parseIndonesianNumber`, `normalizeDate` |
| Akses | `POST/GET /api/files` wajib sesi + workspace milik user; akun nonaktif ditolak 403 | route files |

Catatan target: modul kanvas tidak menambah jalur upload baru; tetap gunakan `POST /api/files`.

---

## 8. Keamanan Agen & Prompt Injection

1. **Topik & prompt sistem** (`lib/agent/model.ts`): agen dibatasi topik bisnis/keuangan; jawaban polos, `maxTokens` default 320 (dibatasi juga oleh `max_output_tokens` user), temperature rendah; `cleanAgentReply()` membersihkan Markdown/emoji.
2. **Tool allowlist**: `AGENT_TOOLS` / `TOOLS_BY_NAME` / `TOOL_ALLOWLIST`. `toolsNode` menolak nama tool tak terdaftar (`periksaTool`). Jangan pernah menambah tool `run_sql`, `execute_js`, `render_html`, atau yang menerima kode bebas.
3. **Validasi argumen**: setiap tool memvalidasi argumen (Zod/manual) dan memeriksa kepemilikan workspace melalui guard context (`runWithRunContext`: userId, workspaceId, threadId, runId, actorId). Kegagalan → trace `rejected`, tidak ada mutasi.
4. **Angka bukan dari model**: engine `decimal.js` menghitung dataset; tool kanvas target hanya menerima `source_key` dari allowlist manifest dan `props` konfigurasi tervalidasi. `input_value` hanya diubah user lewat `set_input_value`, tidak punya argumen di tool AI.
5. **HITL**: `tanya_pengguna` dan `terapkan_perubahan` memakai `interrupt()`. Perubahan bisnis (`fee_rules`, `products`, `drafts`) hanya dieksekusi `decidePendingActionService` setelah keputusan tersimpan; `actor` audit dibedakan.
6. **Isi file = data tidak dipercaya**: model hanya melihat profil kolom, header, dan sampel tersamar (maks 5 baris), bukan seluruh baris mentah bernomor PII. Instruksi di dalam file tidak boleh mengubah perilaku agen; prompt sistem + guard tetap mengikat.
7. **Resume aman**: `normalizeResumePayload` hanya menerima resume bila thread memang sedang interrupted dan `question_id`/status approval cocok; tanpa itu `THREAD_NOT_INTERRUPTED`/`VALIDATION_ERROR`.
8. **Batas eksekusi**: satu thread hanya satu run aktif (unique partial index `agent_runs_one_running_per_thread` → `RUN_IN_PROGRESS` 409); retry model maksimal 2 untuk error retryable; timeout model 60 detik.
9. **Stream SSE**: event hanya data JSON terstruktur (tanpa HTML); klien wajib mengabaikan event tak dikenal; error setelah stream dibuka dikirim sebagai event `error` + `run_completed` gagal.
10. **Target tool kanvas**: validasi manifest (tipe, `source_key` diterima, `props` sesuai skema, `ukuran` enum), kepemilikan `canvas_id`/`komponen_id`/`link_id`, kompatibilitas port/shape, satu incoming per port target, tolak siklus, batasi jumlah frame/komponen/link wajar (mis. 12 frame/workspace) agar tidak terjadi penyalahgunaan resource.

---

## 9. Rahasia & Lingkungan

| Variabel | Rahasia? | Penggunaan | Catatan |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Tidak | Client & server | URL project |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Tidak (publik) | Client & server | Publishable key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | **Ya** | Server saja | Storage & `auth.admin` (script seed) |
| `DATABASE_URL` | **Ya** | Server | Pooler transaksi port 6543 (`prepare:false`) |
| `DIRECT_URL` | **Ya** | Migrasi/script | Port 5432 |
| `CHECKPOINTER_DATABASE_URL` | **Ya** | Server | Opsional; pool terpisah untuk `PostgresSaver` |
| `DEEPSEEK_API_KEY` | **Ya** | Server | Kosong → mode mock |
| `DEEPSEEK_MODEL`, `DEEPSEEK_BASE_URL` | Tidak | Server | Default `deepseek-chat`, `https://api.deepseek.com` |
| `SEED_ADMIN_EMAIL/PASSWORD`, `SEED_DEMO_EMAIL/PASSWORD` | Sebagian | **Script seed saja** | Jangan diset di runtime/Vercel |

Aturan:
- `.env*` di-ignore git kecuali `.env.example` (diuji `security-ops.test.ts`).
- `lib/env.ts` memvalidasi dengan Zod dan hanya melaporkan **nama variabel + pesan**, bukan nilai (diuji `env.test.ts`).
- Jangan `console.log` objek env, header, cookie, atau body berisi token/password. Log error yang ada memakai field terbatas (`reason`, `path`, `runId`).
- Rotasi kunci bila pernah bocor; jangan menempelkan secret di issue/dokumen/chat.

---

## 10. Audit, Observability & Logging

| Tabel | Isi | Perlindungan |
|---|---|---|
| `agent_runs` | Satu run agen: mode, model, status (`running/completed/interrupted/failed/quota_exceeded/cancelled`), token, error code | Workspace-scoped; satu `running` per thread |
| `tool_traces` | Jejak tiap pemanggilan tool (nama, ringkasan argumen/hasil, status, durasi) | Jangan menyimpan rahasia; ringkasan dibuat pendek |
| `user_answers` | Jawaban pertanyaan klarifikasi | Unik `(thread_id, question_id)`; idempoten |
| `audit_logs` | Perubahan bisnis sebelum/sesudah + `undo_snapshot` | Trigger tolak UPDATE/DELETE |
| `approval_decisions` | Keputusan user atas pending action | Unik per action; trigger tolak UPDATE/DELETE |
| `limit_audit_log` | Perubahan limit admin (before/after, alasan) | Trigger tolak UPDATE/DELETE |

Log server yang ada: `[STORAGE_UPLOAD_FAILED]`, `[STORAGE_ORPHAN]`, `[STORAGE_INTEGRITY_MISMATCH]`, `[RUN_USAGE_PERSIST_FAILED]`, `[TRACE_*]`, `[USER_ANSWER_CONFLICT]`, `[ADMIN_UPDATE_LIMITS_ERROR]` (dengan `request_id`). Target: pertahankan format terstruktur tanpa PII/secret; tambah `request_id` untuk error API bila perlu.

---

## 11. Kuota, Penyalahgunaan & Ketersediaan

- Pre-flight sebelum run (`POST /api/agent`, `/api/agent/stream`): cek `is_active` → limit token (mode LLM) → increment run atomik (mode apa pun). Gagal → error HTTP sebelum stream dibuka; fail-closed `503 DB_UNAVAILABLE` bila DB tak terjangkau.
- Reservasi token per panggilan model memakai `pg_advisory_xact_lock` per user, sehingga request paralel tidak bisa melewati batas; kelebihan estimasi direkonsiliasi ke pemakaian aktual; kegagalan melepas reservasi.
- Akun nonaktif: semua POST ditolak `403 ACCOUNT_INACTIVE`; GET workspace/usage tetap boleh untuk menampilkan status.
- Admin tidak bisa menonaktifkan dirinya sendiri (`SELF_DEACTIVATE` di UI/service; `VALIDATION_ERROR` di repository).
- Endpoint publik minimal: `GET /api/agent` (mode, tanpa data sensitif), `GET /api/health` (`ok/db`), `GET /api/supabase/health` (status konfigurasi/health, tanpa secret). Semua endpoint lain butuh sesi.
- Rate limit login/register diserahkan ke Supabase Auth; target: pesan generik agar tidak enumerasi email.

---

## 12. Keamanan Multi-Frame Canvas (Target)

| Area | Kontrol wajib |
|---|---|
| Tipe komponen | Hanya 10 tipe manifest; tipe di luar itu → `COMPONENT_NOT_FOUND`/`VALIDATION_ERROR` |
| Props | Validasi terhadap skema props manifest (Zod); tolak field tak dikenal/angka bisnis; ukuran/urutan enum |
| Sumber | `source_key` harus ada di `SUMBER_VALID` dan `acceptedSources` tipe; `input_field` tanpa sumber |
| Link | Sumber & target satu workspace; bukan self-loop; port terdaftar; shape cocok; maks 1 incoming per port target; tolak siklus (DFS/topological dalam transaksi); unik edge |
| Kepemilikan | `canvas_id`, `komponen_id`, `link_id` harus milik workspace user; jangan percaya ID dari klien/model |
| Nilai input | Hanya user via `set_input_value`; validasi `input_type` (number finite + min/max; text panjang; select harus opsi valid); tolak bila target read-only mirror (`COMPONENT_READONLY`) |
| Snapshot | Dihitung server; label "dari input" jujur; tidak ada angka 0 untuk data kosong (state `empty`) |
| Integritas urutan | `save_layout` harus memuat tepat seluruh komponen frame (tanpa duplikat/hilang) dalam transaksi terkunci |
| Batas resource | Batasi jumlah frame, komponen per frame, link per workspace (mis. 12/50/100) untuk mencegah penyalahgunaan; tolak dengan `VALIDATION_ERROR` |
| Isolasi | Hapus komponen meng-cascade link terkait (database FK) tanpa menyentuh data bisnis |
| Render | Hanya renderer registry terdaftar; tidak ada HTML mentah dari model/pengguna |

---

## 13. Privasi Data

- Prinsip minimalisasi: dashboard admin hanya metrik akun/kuota; sampel file disamarkan; log tidak memuat PII.
- File asli berada di bucket privat; tidak pernah disajikan sebagai URL publik; tidak ada unduhan publik di v1.
- Retensi target (lihat `DATA-MODEL.md`): `agent_runs`/`tool_traces` 90 hari, `limit_audit_log` 1 tahun, `usage_daily` 13 bulan, `audit_logs` selama workspace ada. Belum ada job retensi di kode.
- Penghapusan akun belum ada di v1; bila ditambahkan, harus cascade workspace + hapus objek Storage (jangan hanya hapus baris DB).
- Pengguna dapat meminta koreksi data melalui admin? Di v1 tidak ada jalur admin ke data bisnis; koreksi data bisnis dilakukan lewat fitur aplikasi/DB terkontrol dengan audit.

---

## 14. Checklist Implementer (wajib sebelum merge)

- [ ] Endpoint baru memanggil `requireUser()` + `resolveAccountContext()` dan memfilter `workspace_id`.
- [ ] Mutasi baru memanggil `checkSameOrigin`; payload divalidasi Zod; batas ukuran/array ditetapkan.
- [ ] Tidak ada tool/route yang mengeksekusi kode, SQL, atau HTML dari model/pengguna.
- [ ] `input_value` tidak pernah diisi angka oleh tool AI; hanya lewat `set_input_value`.
- [ ] Tidak ada angka bisnis di `props`; tidak ada `dangerouslySetInnerHTML`.
- [ ] Tabel baru: FK, constraint, index, RLS, policy, migrasi; repository memfilter `workspace_id`.
- [ ] `lib/db/services/admin.ts` tidak menyentuh tabel bisnis.
- [ ] Logging tanpa token/password/PII; error memakai envelope resmi.
- [ ] Test keamanan ditambah/diperbarui (lihat `TESTING-QA.md`).

---

## 15. Pengujian Keamanan

### Sudah ada
- `env.test.ts`: error env menyebut nama variabel tanpa membocorkan nilai; `checkDbHealth` aman saat URL kosong.
- `admin.test.ts`: parsing form admin & **larangan referensi tabel bisnis** di service admin.
- `agent-contract.test.ts`: normalisasi resume question/approval; penolakan resume tanpa interrupt; `MemorySaver` tidak dipakai di runtime produksi.
- `security-ops.test.ts`: `.env.example` mendokumentasikan semua env; `.env*` di-ignore; 22 tabel, 3 partial unique index, 3 trigger append-only, 22 RLS; angka emas engine.
- `files.test.ts`: sanitasi nama & ekstensi, sniff signature, angka/ tanggal, dedup/ambigu/transformasi baris.
- `quota.test.ts`: 11 skenario termasuk fail-closed `DB_UNAVAILABLE` dan larangan self-deactivate.

### Target tambahan
- Akses lintas workspace untuk `canvasId`/`componentId`/`linkId` → 404 tanpa mutasi.
- `save_layout` dengan order duplikat/hilang/komponen frame lain → `LAYOUT_INVALID`.
- `set_input_value` pada mirror/read-only → `COMPONENT_READONLY`; tipe salah → `VALIDATION_ERROR`.
- Link: self-loop, port tak dikenal, shape mismatch, siklus (langsung & tidak langsung), target port sudah terisi, duplikat edge.
- RLS: test SQL/migrasi memastikan `canvas_components`/`canvas_links` mengaktifkan RLS dan policy owner ada.
- Prompt injection: pesan/file berisi instruksi berbahaya tidak memanggil tool terlarang/tidak membocorkan data.
- Admin: akses langsung ke `/admin*` oleh non-admin → 404; server action oleh non-admin → `FORBIDDEN`; self-deactivate ditolak.
- API: tanpa sesi → 401; Origin asing → 403; payload >64 KB → 413.

Detail skenario & perintah ada di `TESTING-QA.md`.
