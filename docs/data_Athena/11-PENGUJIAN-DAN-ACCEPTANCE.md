# 11 — Pengujian & Acceptance

Dokumen ini menetapkan lingkungan uji, lapisan test, matriks skenario wajib, kriteria acceptance per tahap, dan Definition of Done rilis. Fokusnya membuktikan invariant data: **satu keputusan final, audit append-only, isolasi workspace, kuota atomik, persistence lintas restart, dan angka engine tidak berubah**.

---

## 1. Prinsip pengujian

1. **Data sintetis saja.** Tidak ada nama/email/transaksi pelanggan nyata di fixture, test, screenshot, atau dokumen. Email uji memakai domain contoh (`*@test.athena.local`).
2. **Uji invariant di lapisan yang memilikinya.** Constraint/trigger diuji lewat SQL langsung; transaksi & konkurensi lewat service dengan koneksi nyata; kontrak HTTP/SSE lewat route handler; alur HITL lewat graph + checkpointer nyata.
3. **Jangan menguji ulang rumus engine dengan angka baru.** Engine sudah ada; test baru membuktikan output engine terhadap `WorkspaceData` hasil hidrasi DB **identik** dengan output terhadap `WorkspaceData` in-memory lama untuk fixture yang sama (golden comparison).
4. **Test konkurensi wajib memakai koneksi berbeda** (dua `db.transaction` paralel), bukan satu transaksi; rollback-per-test tidak cocok untuk ini — gunakan data unik per test + pembersihan.
5. **RLS diuji lewat Supabase client (anon/authenticated)**, bukan koneksi owner Drizzle yang memang melewati RLS.
6. **Clock WIB diuji sebagai fungsi murni** dengan tanggal tetap; jangan bergantung pada jam dinding atau `now()` database untuk batas hari/bulan.
7. **Tidak ada test yang memanggil DeepSeek API sungguhan di CI.** Mode `llm` diuji dengan model palsu; mode `mock` diuji apa adanya.

---

## 2. Lingkungan & tooling

| Lapisan | Tooling | Lingkungan |
|---|---|---|
| Unit murni | Vitest | Tanpa DB |
| Integrasi DB/service | Vitest + `postgres`/Drizzle | Supabase lokal (`supabase start`) atau project test khusus; `TEST_DATABASE_URL` (direct/session), bucket `business-files` |
| Kontrak HTTP/SSE | Vitest + route handler dipanggil langsung (Request/Response) + cookie sesi test | DB test + Supabase Auth test |
| Graph/checkpointer | Vitest + `PostgresSaver` nyata + model palsu | DB test |
| UI admin | Vitest + Testing Library (komponen form) atau Playwright opsional | Browser/SSR test |
| Smoke deploy | Checklist manual (10 §10) | Vercel preview/production |

Script `package.json` yang disepakati:

```json
{
  "scripts": {
    "test": "vitest run",
    "test:unit": "vitest run --project unit",
    "test:integration": "vitest run --project integration",
    "test:watch": "vitest"
  }
}
```

Setup test:

- **DB test:** migrasi Drizzle + `PostgresSaver.setup()` dijalankan sekali sebelum suite integrasi; tiap test memakai user/workspace UUID baru (dibuat lewat helper `createTestAccount()`) sehingga aman berjalan paralel; test yang menguji hitungan global (mis. daftar admin) membersihkan data sebelumnya atau memakai assertion terfilter.
- **Reset:** helper `truncateAppTables()` (kecuali `auth.users`, atau hapus user test via Admin API) hanya untuk test yang membutuhkan DB bersih; **tidak pernah** dijalankan pada DB non-test (guard `TEST_DATABASE_URL` wajib berbeda dari `DATABASE_URL` produksi).
- **Storage test:** gunakan bucket test privat dengan nama sama di project test/lokal; helper `clearBucket()` memanggil Storage API. Test kompensasi memakai double Storage yang dapat disuntik (gagal di langkah tertentu) atau mocking modul Storage — service harus punya titik injeksi (`deps.storage`) agar deterministik.
- **Auth test:** helper `createTestUser({ email, role })` membuat user via Supabase Admin API + `provisionAccount`, lalu `signInWithPassword` untuk mendapatkan cookie `@supabase/ssr`. Untuk test route handler, cookie ditempel ke `Request`. helper `setRole(userId, 'admin')` untuk test admin (atau seed role saat provisioning test).
- **Fake model:** graph menerima `modelFactory` (default produksi `createAgentModel`); test menyuntik model palsu yang mengembalikan `AIMessage` dengan urutan tool call deterministik dan `usage_metadata: { input_tokens, output_tokens }`. Kontrak ini ditambahkan di Tahap 5 dan hanya dipakai test (default produksi tidak berubah).
- **Clock:** helper WIB menerima parameter `now: Date`; test memanggil dengan tanggal tetap. Untuk alur DB yang memakai `jakartaDay()`, test dapat menyuntik `clock` ke service (default `new Date()`) agar rollover dapat diuji tanpa mengubah jam server.
- **Env test:** `TEST_DATABASE_URL`, `DIRECT_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `DEEPSEEK_API_KEY` kosong. CI memakai secrets terpisah dari production.

---

## 3. Matriks test

Prioritas: **P0** = wajib lulus sebelum deploy production; **P1** = wajib untuk menerima tahap; **P2** = disarankan (dapat ditunda ke backlog bila waktu mepet, dicatat di 12).

### 3.1 Database, constraint, trigger, RLS

| ID | Skenario | Level | Prioritas |
|---|---|---|---|
| DB-01 | Migration dari DB kosong menerapkan 22 tabel + index + constraint + trigger tanpa error | Integrasi | P0 |
| DB-02 | `drizzle-kit generate` setelah migration tidak menghasilkan perubahan (no drift) | CI | P0 |
| DB-03 | Semua partial unique bekerja: 1 dataset aktif/kind; 1 usulan terbuka `(workspace_id,kind,target)`; 1 `approval_decisions.action_id`; 1 run `running`/thread; 1 undo/entry | SQL integrasi | P0 |
| DB-04 | FK restrict: hapus `pending_actions` yang sudah diputuskan ditolak; hapus `workspaces` yang punya `audit_logs` ditolak; hapus `profiles` yang direferensikan `approval_decisions` ditolak | SQL integrasi | P0 |
| DB-05 | Trigger `prevent_row_mutation`: UPDATE dan DELETE pada `audit_logs`, `approval_decisions`, `limit_audit_log` ditolak (semua role uji, termasuk owner lewat koneksi biasa) | SQL integrasi | P0 |
| DB-06 | Check constraint: `fee_percent` <0/>80 ditolak; `qty <= 0` ditolak; `unit_price < 0` ditolak; enum status/kind salah ditolak; `max_output_tokens` di luar 16–4096 ditolak; `size_bytes > 5 MB` ditolak; `sha256`/`row_hash` format salah ditolak | SQL integrasi | P0 |
| DB-07 | Checkpointer tables (dari `setup()`) ada; tidak dikelola Drizzle; `anon`/`authenticated` tidak dapat SELECT tabel checkpointer; RLS aktif | SQL + Supabase client | P0 |
| DB-08 | RLS: user A via Supabase client (anon key + JWT) hanya melihat baris workspace A di setiap tabel ber-`workspace_id`; user B tidak dapat SELECT/INSERT/UPDATE/DELETE data A; `approval_decisions`/`audit_logs` menolak UPDATE/DELETE; `profiles`/`user_limits`/`usage_daily` hanya baris sendiri; tidak ada policy tulis untuk `profiles/user_limits/usage_daily/limit_audit_log` | Supabase client | P0 |
| DB-09 | RLS helper `is_workspace_owner` tidak bocor (SECURITY DEFINER, search_path aman, hanya execute authenticated) | SQL | P1 |
| DB-10 | Insert `usage_daily` negatif/check melanggar ditolak | SQL | P1 |

### 3.2 Engine & read model (regression)

| ID | Skenario | Level | Prioritas |
|---|---|---|---|
| ENG-01 | Golden fixture seed demo: angka estimasi, rekonsiliasi, strategi harga, ringkasan eksekutif dari `WorkspaceData` hasil hidrasi DB == angka dari fixture in-memory lama (total, per produk, per baris; uang dibandingkan persis) | Integrasi | P0 |
| ENG-02 | Semua perhitungan uang memakai `Decimal`; tidak ada perkalian float di jalur baru (test `0.1+0.2`-style angka desimal + review kode) | Unit | P0 |
| ENG-03 | Pembulatan hanya di output boundary: nilai internal tidak terpotong; `toRupiahNumber` konsisten | Unit | P1 |
| ENG-04 | `SUMBER_VALID`, `WIDGET_TYPES`, `CANVAS_SECTIONS` allowlist; widget dengan sumber/tipe tak dikenal ditolak; resolver membaca dataset aktif saja | Unit | P0 |
| ENG-05 | `resolveCanvas` dari hidrasi DB (widget → dataset aktif) menghasilkan bentuk sama dengan resolver lama; setelah dataset dinonaktifkan, sumber tidak tersedia ditangani seperti perilaku lama | Integrasi | P0 |
| ENG-06 | Hidrasi memetakan `version`/`created_at` ke `versi`/`createdAt`; `datasets.payload` tidak boleh menimpa kolom kanonik | Integrasi | P0 |
| ENG-07 | Urutan baris deterministik (`source_row_index`, `uploaded_at`); urutan audit desc; urutan widget `position` | Integrasi | P1 |
| ENG-08 | Tanggal `DATE` dikembalikan `YYYY-MM-DD` tanpa pergeseran timezone; `timestamptz` ISO UTC | Integrasi | P0 |

### 3.3 Kontrak API & error

| ID | Skenario | Level | Prioritas |
|---|---|---|---|
| API-01 | Tanpa sesi: `GET/POST /api/workspace`, `/api/files`, `/api/agent`, `/api/agent/stream`, `/api/me/usage` → `401 { code:"UNAUTHENTICATED" }`; `/api/health` tetap `200` | HTTP | P0 |
| API-02 | `workspaceId` body/query milik orang lain → `404 WORKSPACE_NOT_FOUND`; tidak dikirim → workspace sesi; bukan UUID → `400 VALIDATION_ERROR`/`404` sesuai kontrak | HTTP | P0 |
| API-03 | Akun `is_active=false`: operasi agen/upload/tulis → `403 ACCOUNT_INACTIVE`; baca `GET /api/workspace` & `/api/me/usage` tetap `200` | HTTP | P0 |
| API-04 | `POST /api/workspace {action:"seed_demo"}` sukses pada workspace kosong; dipanggil lagi / saat ada data → `409 WORKSPACE_NOT_EMPTY`; `GET /api/workspace?seed=1` tidak melakukan seed | HTTP | P0 |
| API-05 | `apply_template` untuk 4 template: dataset/dibutuhkan dihitung, versi naik 1, widget diganti, `template_id` tersimpan; `targetMarginPersen` di luar 1–70 → `400` | HTTP | P0 |
| API-06 | `decide_action` setuju/ubah/tolak: efek benar, audit bertambah, dataset recompute hanya non-tolak; `actionId` user lain → `404`; keputusan kedua → `409 ACTION_ALREADY_DECIDED` tanpa efek/audit tambahan | HTTP | P0 |
| API-07 | `undo_audit`: sukses menambah baris audit baru `undo_of_audit_id`, tidak mengubah baris lama; kedua kali → `409 AUDIT_ALREADY_UNDONE`; entri tanpa snapshot/baris undo → `400 AUDIT_NOT_UNDOABLE`; audit user lain → `404` | HTTP | P0 |
| API-08 | Upload: `201` dengan `file` tanpa `rawRows` + `kolomAmbigu`; error `400 FILE_EMPTY`, `413 FILE_TOO_LARGE`, `400 FILE_TOO_MANY_ROWS`, `400 INVALID_FILE`, `409 FILE_DUPLICATE` sesuai 08 | HTTP | P0 |
| API-09 | `GET /api/files` hanya file workspace sendiri, ringkasan tanpa `rawRows`, urut terbaru | HTTP | P1 |
| API-10 | `GET /api/me/usage` mengembalikan limit, usage hari/bulan WIB, remaining ≥ 0; data akun lain tidak pernah ikut | HTTP | P0 |
| API-11 | `GET /api/health`: DB sehat `200 {ok:true,db:"ok"}`; DB mati/disconnect → `503 {ok:false,db:"down"}` tanpa detail internal | HTTP | P0 |
| API-12 | Envelope error konsisten `{ error, code, details? }`; pesan tidak memuat SQL/stack/env/rahasia; JSON invalid → `400 INVALID_JSON`; action tak dikenal → `400 INVALID_ACTION` | HTTP | P0 |
| API-13 | CSRF/origin: POST dengan `Origin` asing ditolak `403 FORBIDDEN`; body > 64 KB untuk `/api/workspace` ditolak `413` | HTTP | P1 |
| API-14 | Resume payload: `ResumePayload` tervalidasi; `kind:"question"` tanpa `answer`/`kind:"approval"` tanpa `decision` valid → `400 VALIDATION_ERROR` | HTTP | P0 |

### 3.4 Repository, transaksi, konkurensi mutasi

| ID | Skenario | Level | Prioritas |
|---|---|---|---|
| TX-01 | Hidrasi `loadWorkspaceData` konsisten (`repeatable read`): penulisan paralel di tengah hidrasi tidak menghasilkan snapshot campuran | Integrasi | P1 |
| TX-02 | Dua `decide_action` paralel untuk aksi sama dengan keputusan sama: satu `200`, satu `409 ACTION_ALREADY_DECIDED`; `approval_decisions` = 1; audit efek = 1; dataset hanya satu versi baru | Integrasi (2 koneksi) | P0 |
| TX-03 | Dua `decide_action` paralel keputusan berbeda: satu menang, yang lain `409`; tidak ada dua efek bisnis | Integrasi | P0 |
| TX-04 | `decide_action` paralel dengan `apply_template`/mapping: hasil serial konsisten; tidak ada `datasets_one_active_per_kind` violation; tidak ada deadlock | Integrasi | P1 |
| TX-05 | `seed_demo` paralel pada workspace kosong: satu sukses, satu `409 WORKSPACE_NOT_EMPTY` (atau idempoten bila kontrak menetapkan demikian — kontrak: 409), tanpa duplikat produk/baris | Integrasi | P1 |
| TX-06 | `undo_audit` paralel untuk entri sama: satu sukses, satu `409 AUDIT_ALREADY_UNDONE` (atau `AUDIT_NOT_UNDOABLE` bila undo-of-undo); tepat satu baris undo | Integrasi | P0 |
| TX-07 | Semua service tulis memanggil `lockWorkspace` (diverifikasi lewat test yang menyuntik audit/log lock atau review terarah; dua tulis paralel terserialisasi) | Integrasi | P1 |
| TX-08 | Idempotensi `createPendingAction`: dua usulan `(kind,target)` sama saat status `diusulkan` → satu baris, `existing:true`; setelah yang lama `ditolak`/`dibatalkan`, usulan baru boleh dibuat | Integrasi | P0 |
| TX-09 | `saveProductHpp` menyimpan HPP + audit before/after; produk ditambah bila belum ada; `hppMasihKosong` benar; tidak mengubah dataset | Integrasi | P1 |
| TX-10 | `recomputeAllInTx` tidak dipanggil saat `tolak`; pada decision non-tolak versi dataset naik tepat 1/kind; rollback penuh bila salah satu insert gagal (mis. trigger/error disuntik) | Integrasi | P0 |
| TX-11 | Error constraint dipetakan ke kode domain (`23505` approval → `ACTION_ALREADY_DECIDED`, dll) dan transaksi rollback tanpa baris parsial | Integrasi | P1 |

### 3.5 Kuota, auth, akuntansi token

Mengacu 06 §7; ringkasan wajib:

| ID | Skenario | Level | Prioritas |
|---|---|---|---|
| Q-01 | `daily_runs=2`: run ke-1,2 sukses; ke-3 → `429 DAILY_RUN_LIMIT` tanpa membuat `agent_runs`; besok (clock WIB) bisa lagi | Integrasi/HTTP | P0 |
| Q-02 | `daily_runs=0` memblokir semua run (bukan unlimited) | Integrasi | P0 |
| Q-03 | `daily_tokens` habis → `429 DAILY_TOKEN_LIMIT` (pre-flight) atau SSE `QUOTA_EXCEEDED` (tengah run); LLM tidak dipanggil setelah habis | HTTP + graph | P0 |
| Q-04 | `monthly_tokens` habis bulan berjalan → `MONTHLY_TOKEN_LIMIT`; bulan baru (WIB) bisa lagi | Integrasi | P0 |
| Q-05 | Perlombaan reservasi: sisa kuota hanya cukup 1 panggilan; 2 reserve paralel → 1 sukses 1 gagal; `usage_daily` tidak negatif; tidak ada LLM call kedua | Integrasi (2 koneksi) | P0 |
| Q-06 | Rekonsiliasi: estimasi input 1.000/aktual 700, reserveOutput 320/aktual 200 → pemakaian final bertambah 900; `agent_runs.tokens_in/out` akumulasi benar | Integrasi | P0 |
| Q-07 | Release: model throw/timeout → reservasi dikembalikan (pemakaian kembali seperti sebelum reserve) | Integrasi | P0 |
| Q-08 | Provider tanpa `usage_metadata` → fallback estimasi input/output dihitung; log `usage_source=estimated`; tidak crash | Unit/graph | P1 |
| Q-09 | `max_output_tokens` dihormati: `reserveOutput = min(max_output_tokens, remaining - inputEstimate)`; sisa < 16 → tidak memanggil LLM (`QUOTA_EXCEEDED`) | Unit/graph | P0 |
| Q-10 | Batas hari WIB: `2026-12-19T16:59:59Z` = 19 Des; `17:00:00Z` = 20 Des; batas bulan `2026-12-31T17:00:00Z` = 1 Jan 2027 | Unit + integrasi | P0 |
| Q-11 | Mode mock: `runs` bertambah, token 0, tanpa `usage_updated`; `daily_runs`/`is_active` tetap ditegakkan | HTTP | P0 |
| Q-12 | Fail-closed: DB mati saat pre-flight → `503 DB_UNAVAILABLE`; saat reserve di tengah stream → SSE `error DB_UNAVAILABLE` + `run_completed(failed)`; model tidak dipanggil | Integrasi | P0 |
| Q-13 | Admin update limit berlaku pada reserve berikutnya (tanpa cache basi); `usage_daily` existing tidak direset | Integrasi | P0 |
| Q-14 | Profiling/provisioning: akun baru punya `profiles`, `user_limits` default, workspace, fee rule, canvas; seeding ulang idempotent | Integrasi | P0 |
| Q-15 | Tidak ada kebocoran token/usage milik user lain di `/api/me/usage` atau event SSE | HTTP/graph | P0 |

### 3.6 File, Storage, parsing, mapping

Mengacu 08 §11 (20 skenario). Tambahan integrasi wajib:

| ID | Skenario | Level | Prioritas |
|---|---|---|---|
| F-01 | Upload + mapping penjualan lewat tool pada graph/route; baris & produk di DB benar; response tanpa `rawRows` | Integrasi | P0 |
| F-02 | Mapping mengunduh ulang dari Storage & memverifikasi sha256; byte Storage diubah → gagal tanpa perubahan DB | Integrasi | P0 |
| F-03 | Mapping penjualan mengganti seluruh baris, menonaktifkan semua dataset aktif, membatalkan usulan terbuka, mempertahankan approval/audit lama | Integrasi | P0 |
| F-04 | Mapping income hanya menonaktifkan `rekonsiliasi` & `ringkasan_eksekutif`; tidak membatalkan usulan; income duplikat/konflik benar | Integrasi | P0 |
| F-05 | Validasi upload (size/rows/format/dup/kompensasi) & sanitasi nama | Integrasi | P0 |
| F-06 | Ambiguitas harga wajib `konfirmasi_pengguna` | Unit/service | P0 |
| F-07 | `baca_file` & `GET /api/files` tidak membocorkan `rawRows`/file lintas user | HTTP/tool | P0 |

### 3.7 Agen, checkpointer, HITL, observability

| ID | Skenario | Level | Prioritas |
|---|---|---|---|
| AG-01 | Mode LLM palsu: `message` → stream event berurutan valid; `run_started` pertama; `run_completed` terakhir tepat satu; tidak ada event setelahnya | Graph/SSE | P0 |
| AG-02 | Setiap panggilan LLM nyata memancarkan `usage_updated` setelah reconcile; mode mock tidak mengirim `usage_updated` | Graph | P0 |
| AG-03 | Error di tengah stream: `error` diikuti `run_completed(status:"failed", error_code:...)`; `agent_runs.status` sesuai (`failed`/`quota_exceeded`); tidak pernah `running` setelah handler selesai | Graph | P0 |
| AG-04 | `interrupt` pertanyaan: `run_completed(status:"interrupted")`; `agent_runs` = `interrupted`; state checkpoint tersimpan; resume dengan jawaban → `user_answers` 1 baris; jawaban kedua untuk `(thread_id,question_id)` tidak menimpa | Graph | P0 |
| AG-05 | `interrupt` approval: `approval_required` dipancarkan; resume dengan `kind:"approval"` menerapkan tepat sekali; audit & dataset konsisten; `canvas_updated` dikirim setelah approval | Graph | P0 |
| AG-06 | **Restart persistence:** instance graph baru (checkpointer baru pada DB sama) melakukan resume thread yang interrupted → sukses | Integrasi | P0 |
| AG-07 | Resume thread tidak interrupted/ sudah selesai → `409 THREAD_NOT_INTERRUPTED`, tidak ada `agent_runs`/runs baru | HTTP | P0 |
| AG-08 | Thread milik user lain → `404 THREAD_NOT_FOUND` untuk message/resume | HTTP | P0 |
| AG-09 | Resume paralel thread sama: satu jalan; kedua `409 RUN_IN_PROGRESS` (saat running) atau `409 THREAD_NOT_INTERRUPTED` (setelah selesai); efek satu | Integrasi | P0 |
| AG-10 | Saat agen menunggu approval, user memutuskan lewat `POST /api/workspace`; resume kemudian → tool `terapkan_perubahan` mengembalikan `already_decided` tanpa efek/audit ganda; agen selesai normal | Graph+HTTP | P0 |
| AG-11 | Keputusan final berbeda saat resume → tool `{ok:false}`; data tidak berubah; agen menjelaskan | Graph | P1 |
| AG-12 | Tool sukses/error/rejected/interrupt tercatat di `tool_traces` dengan `run_id`, `trace_id` unik, ringkasan ≤ batas, tanpa argumen mentah; kegagalan insert trace tidak menggagalkan alur | Integrasi | P1 |
| AG-13 | `question_id` tidak cocok dengan interrupt tertunda → `400 VALIDATION_ERROR` | HTTP | P1 |
| AG-14 | Mode mock graph: checkpoint tetap tersimpan; `agent_runs` `completed/interrupted`; token 0; tanpa `usage_updated` | Graph | P1 |
| AG-15 | Run orphan: baris `running` > 15 menit dibersihkan query runbook dan thread bisa dipakai lagi | SQL manual test | P1 |

### 3.8 Dashboard admin

Mengacu 09 §7 (13 skenario): otorisasi halaman/action, perubahan limit + audit, validasi, larangan self-deactivate, no-op, imutabilitas audit, konkurensi, isolasi data bisnis, revalidasi, build tanpa DB, UI state. Prioritas P0 untuk otorisasi, update+audit, self-deactivate, isolasi data bisnis; sisanya P1.

### 3.9 Operasional & keamanan

| ID | Skenario | Level | Prioritas |
|---|---|---|---|
| OPS-01 | `npm run lint`, `npx tsc --noEmit`, `npm run build` lulus dengan env DB kosong/tanpa koneksi (tidak ada DB/Storage/LLM di build) | CI | P0 |
| OPS-02 | Validasi env: variabel wajib hilang → pesan menyebut nama variabel, bukan nilai; tidak ada rahasia di bundle client (`grep` hasil build untuk nilai rahasia env test) | Unit/CI | P0 |
| OPS-03 | `/api/health` 503 saat `DATABASE_URL` tidak dapat dijangkau (timeout singkat); tidak mencetak error internal | HTTP | P0 |
| OPS-04 | Tanpa `DEEPSEEK_API_KEY`, agen otomatis mode `mock` (tidak ada panggilan jaringan LLM) | Integrasi | P0 |
| OPS-05 | `.env.example` sinkron dengan `lib/env.ts`; `.gitignore` mencakup `.env*` (kecuali `.env.example`); tidak ada secret di repo | CI | P1 |
| OPS-06 | Restore backup ke DB kosong lalu smoke test demo lulus | Manual | P0 |
| OPS-07 | Smoke test Vercel preview/production (10 §10) lulus di URL publik; bucket privat & tabel checkpointer tidak bisa diakses anon key | Manual | P0 |

---

## 4. Skenario end-to-end kritis (wajib didemokan)

### E2E-A — Alur pengguna baru sampai undo
1. Login akun demo (workspace kosong) → `GET /api/me/usage` 200.
2. `POST /api/workspace {action:"seed_demo"}` → snapshot berisi dataset, kanvas, usulan; `GET /api/workspace` konsisten.
3. `apply_template strategi_harga` → widget berubah, versi dataset naik 1.
4. `decide_action` setuju pada usulan tarif (ubah parameter mis. `persen_potongan: 10`) → `fee_rules` terbarui, audit bertambah, dataset versi baru; usage snapshot tetap bisa dibaca.
5. Undo audit entri tersebut → `fee_rules` kembali, audit entri baru `undo_of_audit_id` menunjuk asal, aksi `dibatalkan`, dataset recompute; undo kedua `409 AUDIT_ALREADY_UNDONE`.
6. Restart server/proses → snapshot identik.

### E2E-B — Upload → mapping → analisis → usulan → setuju (dengan Storage)
1. Upload CSV penjualan valid → `201`, objek ada di bucket privat, DB `files` `terunggah`.
2. Agen (model palsu) memanggil `baca_file` → `petakan_kolom` (tanpa konfirmasi bila ambigu → ditolak, lalu dengan konfirmasi) → baris tersimpan, produk ter-upsert, file `terpetakan`.
3. `hitung_estimasi_laba` → dataset `estimasi` v1; `simpan_hpp`; `hitung_estimasi_laba` lagi → v2.
4. Upload income → mapping → `cocokkan_income` → rekonsiliasi tersimpan; usulan dibuat; setuju → efek; undo.
5. File Storage tetap ada; `GET /api/files` tidak memuat `rawRows`.

### E2E-C — Dua pengguna terisolasi
User A dan B masing-masing punya workspace, file, thread, dataset, usulan. B mencoba setiap endpoint/thread/file/action/audit milik A → 404/error tidak ditemukan; via Supabase client anon key B tidak bisa membaca baris A; usage A tidak terlihat di `/api/me/usage` B; admin melihat agregat tetapi tidak isi workspace.

### E2E-D — Approval ganda & restart
1. Agen membuat usulan dan memanggil `terapkan_perubahan` → `approval_required`, proses dihentikan.
2. Restart instance/proses.
3. Dua resume paralel + satu `POST /api/workspace` keputusan sama dikirim bersamaan → tepat satu efek bisnis, satu baris `approval_decisions`, satu audit efek; sisanya 409/idempoten `already_decided`; dataset konsisten; tidak ada double apply.
4. Undo setelahnya bekerja satu kali.

### E2E-E — Kuota di tengah percakapan
Akun dengan `daily_tokens` kecil; model palsu melaporkan usage; panggilan pertama sukses & `usage_updated`; panggilan berikutnya ditolak `QUOTA_EXCEEDED` → SSE `error` + `run_completed(failed, error_code:"QUOTA_EXCEEDED")`; `agent_runs.status = quota_exceeded`; `usage_daily` berhenti bertambah; run berikutnya `429 DAILY_TOKEN_LIMIT`; hari berikutnya (clock) bisa lagi.

### E2E-F — Mapping ulang saat ada usulan & audit
Workspace dengan dataset, usulan terbuka, satu approval+audit. Mapping penjualan baru mengganti baris & produk, menonaktifkan dataset (baris lama tetap `is_active=false`), membatalkan usulan terbuka (`dibatalkan`), tetapi `approval_decisions` dan `audit_logs` lama tetap utuh; agen/analisis berikutnya membuat versi dataset baru.

---

## 5. Acceptance per tahap

Setiap tahap juga wajib lulus `npm run lint`, `npx tsc --noEmit`, `npm run build`, dan test unit terkait.

| Tahap | Kriteria acceptance utama (detail di 02 & dokumen terkait) |
|---|---|
| 0 — Provisioning | Project Supabase + bucket privat `business-files` siap; env Vercel/lokal lengkap; `psql "$DIRECT_URL"` & koneksi pooler berhasil; tidak ada rahasia di repo; akun admin/demo siap dibuat |
| 1 — Fondasi | `db:migrate` dari kosong sukses; `GET /api/health` 200/503 benar tanpa detail; lint/tsc/build lulus tanpa DB saat build; `prepare:false` tidak error pada pooler; OPS-01/02/03/05 |
| 2 — Auth + kuota | Provisioning idempotent (Q-14); seed akun; Q-01..Q-15 (kecuali yang butuh graph penuh bila Tahap 5 belum jalan); `/api/me/usage` API-10; event SSE `usage_updated` disiapkan di tipe; fail-closed API-03/Q-12 untuk pre-flight; API-01/02 |
| 3 — Skema 4B + seed | DB-01..DB-06; seed demo menghasilkan angka identik dengan perilaku lama (ENG-01); `drizzle-kit generate` no drift (DB-02); tidak ada `rawRows` di DB |
| 4 — Repository & mutasi | ENG-04..08; API-03..09, API-12; TX-01..TX-11; F-01..F-07; E2E-A, E2E-B, E2E-F; DB-03/04/05; tidak ada jalur produksi memakai `globalThis.__athenaWorkspaceStore` |
| 5 — Checkpointer & observability | AG-01..AG-15; E2E-D, E2E-E; `MemorySaver` tidak dipakai di produksi; tabel checkpointer + setup idempotent; DB-07; thread/runs/traces/answers terisi |
| 6 — Dashboard admin | Semua test 09 §7; halaman dinamis (build tanpa DB lulus); action memverifikasi admin ulang; `limit_audit_log` append-only (DB-05) |
| 7 — Hardening & rilis | DB-08..DB-10; OPS-01..OPS-07; seluruh test P0 lulus; smoke Vercel production; runbook insiden tersedia; dokumen sinkron |

**Aturan gerbang:** tahap berikutnya tidak dimulai sebelum seluruh kriteria P0 tahap sebelumnya lulus. P1 boleh menyusul paling lambat sebelum Tahap 7, kecuali ditulis lain di 02.

---

## 6. Definition of Done rilis (production)

- [ ] Semua test P0 dan P1 lulus di CI terhadap commit yang di-deploy; P2 yang ditunda tercatat di [12-RISIKO-DAN-KEPUTUSAN-TERTUNDA.md](./12-RISIKO-DAN-KEPUTUSAN-TERTUNDA.md).
- [ ] `npm run lint`, `npx tsc --noEmit`, `npm run build` lulus tanpa DB/LLM saat build.
- [ ] Migration production diterapkan dengan `DIRECT_URL`; `drizzle-kit generate` bersih; checkpointer `setup()` sudah dijalankan di environment tersebut.
- [ ] Smoke test Vercel production (E2E-A versi ringkas + admin + health) lulus di URL publik.
- [ ] Tenant isolation terbukti (E2E-C), double-approval & restart terbukti (E2E-D), quota terbukti (E2E-E), mapping/undo terbukti (E2E-F).
- [ ] Backup tersedia & prosedur restore sudah dites sekali; bucket privat & checkpointer tidak bisa diakses anon.
- [ ] Tidak ada rahasia/data pribadi di repo, fixture, log, atau dokumen; akun demo siap dengan kredensial aman.
- [ ] Dokumen di `docs/data_Athena/` (dan mirror `docs/`) sinkron dengan implementasi; setiap penyimpangan kontrak dicatat di 12.
- [ ] Runbook insiden (10 §11) diuji minimal untuk skenario DB down (simulasi env salah) dan orphan run cleanup.
- [ ] Laporan hasil kerja dikirim ke Telegram sesuai alur global.

---

## 7. Pelaporan bug & penyimpangan kontrak

- Temuan selama test yang mengubah kontrak (nama kolom, kode error, perilaku) wajib memperbarui dokumen terkait di folder ini **dalam PR yang sama**, bukan hanya kode.
- Test regresi untuk bug yang ditemukan ditambahkan sebelum perbaikan (minimal satu test yang gagal tanpa fix).
- Bug kritis (kebocoran data lintas user, double apply approval, kehilangan audit, quota bypass, rahasia bocor) memblokir deploy sampai diperbaiki dan test P0-nya lulus.
