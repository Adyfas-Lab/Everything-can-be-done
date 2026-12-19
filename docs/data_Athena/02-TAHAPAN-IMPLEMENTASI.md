# 02 — Tahapan Implementasi

Urutan yang disarankan: **0 → 1 → 2 → 3 → 4 → 5 → 6 → 7**. Estimasi total **9–11 hari kerja** (buffer 1–2 hari). Setiap tahap meninggalkan sistem yang bisa di-build, di-lint, dan diuji; tidak ada tahap yang meninggalkan kode setengah jalan di `main` tanpa flag/toggle.

> Konteks repo: repo git ada di `Everything-can-be-done/`, aplikasi Next.js ada di `main/`. Semua perintah di bawah dijalankan dari `Everything-can-be-done/main`.

---

## Ringkasan tahap

| Tahap | Fokus | Estimasi | Prasyarat |
|---|---|---|---|
| 0 | Provisioning Supabase, Auth, Storage, env lokal/Vercel | 0,5 hari | — |
| 1 | Fondasi DB: Drizzle, koneksi pooler, env tervalidasi, migration kosong, healthcheck | 0,5–1 hari | 0 |
| 2 | Auth + kuota + pemakaian + penegakan di route agen + SSE usage | 1,5 hari | 1 |
| 3 | Skema 4B lengkap + seed demo ke tabel | 0,5–1 hari | 1 |
| 4 | Repository, transaksi, refactor semua mutasi & route/agent ke DB | 3–4 hari | 2, 3 |
| 5 | `PostgresSaver` + `threads`, `agent_runs`, `tool_traces`, `user_answers` | 1 hari | 2, 4 |
| 6 | Dashboard admin `/admin/users` + audit limit | 0,5–1 hari | 2 |
| 7 | Hardening: RLS, backup, CI migration, test suite, runbook, smoke Vercel | 1 hari | 2–6 |

**Catatan urutan:** Tahap 6 (dashboard) hanya bergantung pada Tahap 2; boleh dikerjakan paralel oleh orang lain atau dipindah sebelum Tahap 4 jika ingin nilai demo cepat. Tahap 4 adalah tahap paling berat dan paling berisiko — jangan digabung dengan perubahan engine/rumus.

**Definition of Done tiap tahap:** `npm run lint`, `npx tsc --noEmit`, `npm run build` lulus; test tahap terkait lulus; tidak ada `globalThis` store/`MemorySaver` yang dipakai di jalur produksi setelah Tahap 4/5 selesai; dokumen diperbarui bila ada penyimpangan.

---

## Tahap 0 — Provisioning Supabase, Auth, Storage

### Pekerjaan

1. Buat project Supabase (region terdekat dengan region function Vercel, mis. Singapore). Catat:
   - `DATABASE_URL` → transaction pooler, port `6543` (host `aws-0-<region>.pooler.supabase.com`, user `postgres.<project-ref>`).
   - `DIRECT_URL` → direct connection port `5432` atau session pooler port `5432` bila IPv6 lokal tidak tersedia.
   - Project URL, anon key, service role key.
2. Aktifkan **Auth → Email provider**. Untuk MVP: matikan signup publik (akun dibuat admin/seed). Atur Site URL & redirect URL lokal (`http://localhost:3000`) dan produksi (`https://<domain-vercel>`).
3. Buat bucket Storage **privat** `business-files` (public = off). Batas ukuran objek ≥ 5 MB. Policy Storage di Tahap 7/03.
4. Siapkan `.env.local` di `main/` (tidak di-commit) dan isi Environment Variables Vercel (Production + Preview; jangan taruh `DIRECT_URL` di runtime bila tidak diperlukan — minimal jangan dipakai oleh fungsi).
5. Perbarui `main/.env.example` (hanya nama variabel, tanpa nilai rahasia).
6. Tentukan dua akun seed: `admin` dan `demo`. Kata sandi hanya lewat env seed, bukan di repo.

### File yang disentuh

- `main/.env.example`
- `main/AGENTS.md` (tambahan catatan env DB/auth — opsional)
- Dashboard Supabase (di luar repo)

### Kriteria selesai

- Project Supabase aktif; bucket privat `business-files` ada.
- `psql "$DIRECT_URL" -c 'select 1'` dan koneksi pooler (mis. via `node -e` dengan `postgres`) berhasil.
- Env var lengkap di Vercel; tidak ada rahasia di repo (`git grep` bersih).
- Akun admin & demo siap (dibuat di Tahap 2/seed).

---

## Tahap 1 — Fondasi koneksi, env, migration, healthcheck

### Pekerjaan

1. Install dependency:
   - runtime: `drizzle-orm`, `postgres`, `@supabase/supabase-js`, `@supabase/ssr`
   - dev: `drizzle-kit`, `vitest` (untuk test tahap berikutnya)
   - nanti di Tahap 5: `@langchain/langgraph-checkpoint-postgres` (+ `pg` sesuai peer dependency-nya)
2. Buat `main/lib/env.ts`: validasi env dengan Zod, pisahkan `serverEnv` (rahasia) dan `publicEnv` (`NEXT_PUBLIC_*`). Jangan import `serverEnv` di komponen client.
3. Buat `main/lib/db/client.ts`:
   - `postgres()` dengan `DATABASE_URL`, `prepare: false`, `max` kecil (mis. 5), `idle_timeout: 20`, `connect_timeout: 10`.
   - Singleton di `globalThis.__athenaDb` untuk hot reload dev.
   - Ekspor `db` (Drizzle) dan fungsi `checkDbHealth()` (`select 1`).
4. Buat `main/drizzle.config.ts`: `dialect: "postgresql"`, `schema: "./lib/db/schema/index.ts"`, `out: "./drizzle"`, `dbCredentials.url` dari `DIRECT_URL` (wajib untuk generate/migrate; jangan pakai pooler 6543).
5. Buat `main/lib/db/schema/index.ts` (kosong dulu atau tabel tahap 2) dan `main/drizzle/` (folder migration).
6. Script `package.json`:
   - `db:generate` → `drizzle-kit generate`
   - `db:migrate` → `drizzle-kit migrate`
   - `db:studio` → `drizzle-kit studio`
   - `db:check` → `drizzle-kit check`
   - `test` → `vitest run`
7. Route `main/app/api/health/route.ts`: `GET` mengembalikan `{ ok: true, db: "ok" }` atau `503 { ok: false, db: "down" }`; tidak membocorkan pesan error internal. Pastikan tidak di-prerender saat build.
8. Aturan Next 16: jangan mengekspor `runtime`/`dynamic` dari route handler (`cacheComponents: true`); jangan membuka koneksi DB di module scope halaman yang bisa di-prerender.

### File yang disentuh

- `main/package.json`, `main/package-lock.json`
- `main/lib/env.ts`, `main/lib/db/client.ts`, `main/lib/db/schema/index.ts`
- `main/drizzle.config.ts`, `main/drizzle/`
- `main/app/api/health/route.ts`

### Kriteria selesai

- `npm run db:generate && npm run db:migrate` terhadap Supabase kosong berhasil.
- `GET /api/health` → `200 {ok:true, db:"ok"}`; bila `DATABASE_URL` salah → `503` tanpa detail sensitif.
- `npm run lint`, `npx tsc --noEmit`, `npm run build` lulus tanpa koneksi DB saat build.
- Tidak ada error koneksi pooler (prepared statement / SSL) saat request berulang.

---

## Tahap 2 — Auth, profil, kuota, pemakaian

Ikuti kontrak rinci di [06-KONTRAK-AUTH-KUOTA-DAN-PEMAKAIAN.md](./06-KONTRAK-AUTH-KUOTA-DAN-PEMAKAIAN.md) dan [04-KONTRAK-API-DAN-ERROR.md](./04-KONTRAK-API-DAN-ERROR.md).

### Pekerjaan

1. Migration tabel identitas & kuota: `profiles`, `user_limits`, `usage_daily`, `limit_audit_log` (+ trigger append-only `limit_audit_log`).
2. Helper Supabase:
   - `main/lib/auth/server.ts` → `createServerSupabaseClient()` (cookie), `getSessionUser()` (verifikasi `auth.getUser()`, bukan hanya `getSession()`), `requireUser()`.
   - `main/lib/auth/middleware.ts` → refresh cookie sesi (updateSession) dan dipasang di `main/proxy.ts` atau `middleware.ts` sesuai konvensi Next 16 yang terpasang (cek `node_modules/next/dist/docs/` sebelum menulis; proyek ini memakai Next 16.5).
   - `main/lib/auth/admin.ts` → `requireAdmin()` memeriksa `profiles.role === 'admin'` di DB.
3. Helper akun (`main/lib/db/services/account.ts`):
   - `provisionAccount(userId, email, role)`: idempotent, satu transaksi membuat `profiles`, `user_limits`, `workspaces`, `fee_rules`, `canvases`.
   - `getAccountContext(userId)`: profil + limit + workspace + usage ringkas.
4. Seed akun: `main/scripts/seed-accounts.ts` — membuat/menemukan user lewat Supabase Admin API (`supabase.auth.admin.createUser`, `email_confirm: true`), lalu memanggil `provisionAccount`. Kredensial dari env `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_DEMO_EMAIL`, `SEED_DEMO_PASSWORD`; jalankan dengan `npx tsx` atau `node --experimental-strip-types` (tentukan satu cara dan catat di README).
5. Repository kuota (`main/lib/db/repositories/usage.ts`, `limits.ts`):
   - `getLimits(userId)`, `getUsageSummary(userId, day)`, `incrementRun(userId, day, maxRuns)`, `reserveLlmCall(...)`, `reconcileLlmUsage(...)`, `releaseReservation(...)`, `updateLimits(...)`.
   - Semua operasi atomik sesuai kontrak 06 (advisory lock per user untuk reserve; conditional upsert untuk `runs`).
6. Penegakan di route agen (`app/api/agent/stream/route.ts` dan `app/api/agent/route.ts`):
   - `requireUser()` → ambil workspace milik user → cek `is_active` → cek `daily_runs` (increment run) sebelum invoke/resume.
   - Teruskan `userId`, `workspaceId`, `limits` ke `invokeAgent`/`resumeAgent`.
   - Sebelum setiap `model.invoke` di `agentNode`: reserve; setelah respons: reconcile `usage_metadata`; jika error: release. Kirim event SSE `usage_updated`.
   - `maxTokens` model = `allowedOutput` hasil reserve (≤ `user_limits.max_output_tokens`).
   - Error sebelum stream dimulai → JSON error dengan status/kode di 04. Error di tengah stream → event `error` + `run_completed(status:"failed")`.
7. Endpoint `GET /api/me/usage`: limit + pemakaian hari ini/bulan ini + sisa.
8. `createAgentModel({ maxOutputTokens })` di `lib/agent/model.ts`; hapus konstanta `320` hardcoded (default tetap 320 dari limit).
9. `usage_daily` memakai tanggal WIB (`jakartaDay`, `jakartaMonthStart` di `lib/time.ts`).

### File yang disentuh

- `main/lib/db/schema/identity.ts`, `quota.ts`; migration baru
- `main/lib/auth/*`, `main/lib/time.ts`
- `main/lib/db/repositories/limits.ts`, `usage.ts`
- `main/lib/db/services/account.ts`, `main/scripts/seed-accounts.ts`
- `main/lib/agent/model.ts`, `graph.ts`, `trace.ts` (event usage)
- `main/app/api/agent/route.ts`, `main/app/api/agent/stream/route.ts`
- `main/app/api/me/usage/route.ts`
- `main/lib/quota/*` (reserve/reconcile)

### Kriteria selesai

- Akun `admin` & `demo` bisa login dan memiliki workspace + limit.
- Akun demo dengan `daily_tokens` kecil (mis. 500) ditolak dengan `QUOTA_EXCEEDED` setelah melewati batas; restart server tidak mereset pemakaian.
- `daily_runs=1`: run kedua di hari yang sama ditolak `429 DAILY_RUN_LIMIT`.
- Dua panggilan LLM konkuren pada sisa kuota sempit: hanya satu yang lolos reserve.
- `usage_daily` mencatat `tokens_in`/`tokens_out` sesuai `usage_metadata` (atau estimasi fallback bila metadata tidak ada); mode mock menambah `runs` tanpa token.
- Batas hari WIB diuji dengan fake timer (16:59 UTC vs 17:00 UTC).
- DB mati → route agen mengembalikan `503 DB_UNAVAILABLE` (tidak fallback).
- Test unit/integrasi kuota lulus.

---

## Tahap 3 — Skema 4B lengkap + seed demo ke tabel

Ikuti DDL & pemetaan di [03-SKEMA-DATABASE.md](./03-SKEMA-DATABASE.md).

### Pekerjaan

1. Definisikan seluruh tabel Drizzle sesuai 03: `workspaces`, `fee_rules`, `products`, `files`, `file_mappings`, `sales_rows`, `income_rows`, `datasets`, `canvases`, `canvas_widgets`, `threads`, `pending_actions`, `approval_decisions`, `drafts`, `audit_logs`, `agent_runs`, `tool_traces`, `user_answers`.
2. Generate migration SQL; review manual: constraint, partial unique index, FK, trigger append-only untuk `audit_logs`/`approval_decisions`, check constraint.
3. Seed data demo (`main/lib/db/services/seed.ts`): menulis `products`, `fee_rules`, `sales_rows`, `income_rows` sintetis (setara `seedDemoWorkspace` saat ini, termasuk 1 baris duplikat penjualan yang ditandai) ke workspace kosong. Jangan menyalin data asli siapa pun.
4. Script `main/scripts/seed-demo.ts` (opsional untuk reset lokal) — memanggil service seed untuk akun demo.
5. Pastikan `drizzle-kit generate` bersih setelah commit migration (tidak ada drift).

### File yang disentuh

- `main/lib/db/schema/*.ts`
- `main/drizzle/*.sql` + `meta/`
- `main/lib/db/services/seed.ts`
- `main/scripts/seed-demo.ts`

### Kriteria selesai

- Migration dari database kosong berhasil penuh.
- `\d+` tiap tabel sesuai 03; partial unique index dan trigger terpasang.
- Seed demo mengisi baris yang menghasilkan angka identik dengan `seedDemoWorkspace` saat ini (dibandingkan lewat test engine).
- `drizzle-kit generate` tidak menghasilkan migration baru (skema sinkron dengan schema.ts).

---

## Tahap 4 — Repository, transaksi, refactor mutasi & API

Ikuti [05-KONTRAK-REPOSITORY-DAN-MUTASI.md](./05-KONTRAK-REPOSITORY-DAN-MUTASI.md), [04-KONTRAK-API-DAN-ERROR.md](./04-KONTRAK-API-DAN-ERROR.md), [08-KONTRAK-FILE-STORAGE-DAN-PARSING.md](./08-KONTRAK-FILE-STORAGE-DAN-PARSING.md).

Ini tahap terbesar. Pecah menjadi PR kecil berurutan agar mudah di-review:

### 4.1 Read model & repository dasar

- `main/lib/db/repositories/workspace.ts`: `getWorkspaceForOwner(userId)`, `loadWorkspaceData(workspaceId)` (satu transaksi read-only `repeatable read`), pemetaan DB → `WorkspaceData`.
- Sesuaikan `WorkspaceData` di `lib/analysis/types.ts`: `files` menjadi ringkasan tanpa `rawRows`; tambahkan tipe `UploadedFileSummary` dipakai di DTO. Fungsi engine tetap menerima `WorkspaceData`.
- Hapus ketergantungan `getOrCreateWorkspace` dari route/tools; `getOrCreateWorkspace` lama hanya boleh tersisa di test atau dihapus di akhir tahap.

### 4.2 Workspace & master data

- `products` repo: `upsertFromSalesRows`, `saveHpp`, `updatePrice`.
- `fee_rules` repo: `updatePercent`.
- `datasets` repo: `deactivateActive(tx, workspaceId, kinds)`, `saveNewVersion(tx, input)`.
- `canvas` repo: `replaceWidgets(tx, workspaceId, templateId, widgets)`, `updateWidget`.
- Service: `applyTemplate`, `runAnalysis` (membungkus engine deterministik → simpan dataset → seed usulan → kanvas).

### 4.3 HITL & audit

- `actions` repo: `createPending` (idempotent via partial unique), `findOpen`, `list`.
- `approvals` service: `decide` (transaksi penuh: lock workspace → validasi aksi → insert approval → update aksi → efek fee/product/draft → audit append → recompute dataset → commit).
- `audit` service: `undo` (append-only, tanpa update baris lama).
- Ganti `decidePendingAction`, `undoAuditEntry`, `seedDefaultSuggestedActions`, `createPendingAction`, `saveProductHpp` di `store.ts` dengan panggilan service; `store.ts` lama dihapus setelah semua route/tools pindah.

### 4.4 File & mapping

- `files` service: upload (`Storage` + insert `files`), list, get, delete objek kompensasi.
- `mapping` service: download bytes dari Storage → verifikasi sha256 → parse ulang → transformasi (logika `applyColumnMapping` dipertahankan) → satu transaksi mengganti baris, upsert produk, deaktivasi dataset, batalkan usulan terbuka (khusus penjualan), update file + mapping.
- `GET/POST /api/files` memakai sesi; workspace dari sesi; upload oleh user aktif.

### 4.5 Route & tools

- `app/api/workspace/route.ts`: `GET` snapshot dari DB; `POST` aksi `seed_demo` (hanya workspace kosong), `apply_template`, `decide_action`, `undo_audit` — masing-masing satu transaksi/service.
- `lib/agent/tools.ts`: ganti `currentWorkspace()` sinkron dengan `WorkspaceContext` per-run (`{ workspaceId, userId, loadState(), commit... }`) yang diisi sebelum node; tool yang memutasi memanggil service async. Guard `periksaTool` membaca status dari DB/konteks yang sudah di-hydrate (bukan store global).
- `graph.ts`: `invokeAgent`/`resumeAgent` memuat/menyimpan state lewat service; event `canvas_updated` dihitung dari read model setelah commit.
- `lib/analysis/types.ts`: `WorkspaceData.files` berisi ringkasan; `applyColumnMapping` tidak lagi membaca `file.rawRows` dari DTO (menerima parameter `rawRows` dari service).

### 4.6 Bersih-bersih

- Hapus `globalThis.__athenaWorkspaceStore` dari jalur produksi.
- Pastikan tidak ada route/tool yang menulis langsung ke Postgres tanpa transaksi service.
- Hapus `lib/sse.ts` hanya jika tetap tanpa konsumen; jangan hapus kontrak SSE di `trace.ts`.

### Kriteria selesai

- Semua alur melalui Postgres; restart server di tengah alur tidak menghilangkan workspace, dataset, file, usulan, approval, audit.
- Skenario E2E kontrak: upload → mapping → HPP → estimasi → income → rekonsiliasi → usulan → approve → undo menghasilkan angka & status yang sama dengan perilaku lama (dibandingkan pada fixture test).
- Double-submit `decide_action` / `terapkan_perubahan` paralel: hanya satu yang menerapkan; yang lain `409 ACTION_ALREADY_DECIDED` dan tidak menambah audit/efek.
- Mapping ulang: dataset lama nonaktif, baris lama terganti, usulan terbuka batal (penjualan), audit & approval lama tetap ada.
- `npm run lint`, `tsc --noEmit`, `build` lulus; test integrasi repository lulus.

---

## Tahap 5 — Postgres checkpointer & observability

Ikuti [07-KONTRAK-AGEN-CHECKPOINTER-DAN-OBSERVABILITY.md](./07-KONTRAK-AGEN-CHECKPOINTER-DAN-OBSERVABILITY.md).

### Pekerjaan

1. Install `@langchain/langgraph-checkpoint-postgres` (dan `pg` bila perlu).
2. `main/lib/agent/checkpointer.ts`: buat `PostgresSaver` dari pool `pg` (`DATABASE_URL` atau `CHECKPOINTER_DATABASE_URL`), singleton di `globalThis`; jangan pakai `MemorySaver` di produksi.
3. Script `main/scripts/db-setup-checkpointer.ts` → `saver.setup()` dengan `DIRECT_URL` (atau session pooler 5432); idempotent; dijalankan saat pre-deploy/CI, bukan di runtime function.
4. `threads` repo: `createThread(workspaceId, title)`, `listThreads(workspaceId)`, `getOwnedThread(workspaceId, threadId)`.
5. Route stream & agent:
   - `message` tanpa `threadId` → buat thread baru; dengan `threadId` → validasi milik workspace user.
   - `resume` → validasi thread milik user, `agent_runs` baru mode `resume`; cek thread benar-benar interrupted (dari snapshot checkpointer) sebelum resume; jika tidak → `409 THREAD_NOT_INTERRUPTED`.
   - `agent_runs`: insert saat mulai (`running`), update status akhir (`completed`/`interrupted`/`failed`/`quota_exceeded`), isi `tokens_*`, `finished_at`, error; partial unique mencegah dua run paralel di thread sama (`409 RUN_IN_PROGRESS`).
   - `tool_traces`: insert saat `tool_started` (status `running`), update saat `tool_finished`; kolom ringkasan teks saja.
   - `user_answers`: di `tanya_pengguna` saat resume, simpan jawaban `ON CONFLICT (thread_id, question_id) DO NOTHING`.
6. Idempotensi approval di `terapkan_perubahan`: bila aksi sudah diputuskan (mis. lewat `POST /api/workspace` saat agen menunggu), resume harus selesai tanpa menerapkan ulang; kembalikan status final yang ada.
7. Perbarui `AgentState`/configurable: teruskan `userId`; `workspaceId`/`threadId` tetap di state; `thread_id` checkpointer = `threads.id` (UUID string).
8. Test restart: interrupt approval → restart proses/new instance → resume sukses.

### Kriteria selesai

- `saver.setup()` di environment baru berhasil; tabel checkpointer ada dan tidak dikelola Drizzle.
- Thread & checkpoint bertahan setelah restart; `MemorySaver` tidak dipakai di produksi.
- Resume ganda: hanya satu yang mengeksekusi; yang kedua `409`/idempoten tanpa efek ganda.
- Resume thread non-interrupted → `409 THREAD_NOT_INTERRUPTED`; thread user lain → `404`.
- `agent_runs` & `tool_traces` terisi untuk setiap run (mode LLM dan mock).

---

## Tahap 6 — Dashboard admin

Ikuti [09-KONTRAK-DASHBOARD-ADMIN.md](./09-KONTRAK-DASHBOARD-ADMIN.md).

### Pekerjaan

1. Route `/admin/users` (Server Component) & `/admin/users/[userId]` (detail + riwayat 30 hari + audit limit).
2. Guard `requireAdmin()` di layout/halaman dan di setiap server action.
3. Query daftar user: profil + limit + usage hari ini/bulan ini (agregat `usage_daily`).
4. Server action `updateUserLimitsAction` (Zod + transaksi update `user_limits` + insert `limit_audit_log`); larangan menonaktifkan akun sendiri.
5. UI Tailwind: tabel, form, state error/sukses (`useActionState`), tombol aktif/nonaktif.
6. Opsional: widget sisa kuota di `/workspace` yang membaca `GET /api/me/usage` (jangan menambah ketergantungan presentasional sidebar ke DB secara langsung).

### Kriteria selesai

- Non-admin mendapat 404 halaman / 403 action; admin tidak bisa menonaktifkan dirinya sendiri.
- Perubahan limit langsung berlaku pada panggilan LLM/run berikutnya dan tercatat di `limit_audit_log` (before/after + changed_by).
- Halaman dinamis (tidak di-prerender saat build); `npm run build` tanpa DB tetap lulus.
- Test otorisasi & audit limit lulus.

---

## Tahap 7 — Hardening, CI, dan rilis

Ikuti [10-OPERASIONAL-VERCEL-SUPABASE.md](./10-OPERASIONAL-VERCEL-SUPABASE.md) dan [11-PENGUJIAN-DAN-ACCEPTANCE.md](./11-PENGUJIAN-DAN-ACCEPTANCE.md).

### Pekerjaan

1. RLS + policy sesuai 03 untuk semua tabel & bucket Storage; uji akses anon/authenticated via Supabase client.
2. Trigger/constraint append-only terverifikasi (UPDATE/DELETE `audit_logs`, `approval_decisions`, `limit_audit_log` ditolak).
3. CI/pre-deploy: `db:migrate` (dengan `DIRECT_URL`), `db:setup-checkpointer`, lalu deploy Vercel. Jangan jalankan migration di build command.
4. Backup/PITR Supabase dicek; dokumentasikan prosedur restore; siapkan `pg_dump` berkala bila paket tidak mendukung PITR.
5. Region Vercel function disamakan dengan region Supabase; cek batas durasi fungsi untuk SSE; tentukan timeout LLM (mis. 60 dtk) dan penanganannya.
6. Logging terstruktur (`run_id`, `user_id`, `workspace_id`, `thread_id`, `tokens`, `duration_ms`, `error_code`) tanpa isi data sensitif.
7. Test suite lengkap (unit, integrasi DB, auth/kuota, checkpointer restart, E2E alur demo) + smoke test di URL Vercel preview/production.
8. Perbarui `docs/README.md` dan dokumen terkait bila ada perubahan kontrak; salin folder `data_Athena` ke mirror `../docs/` root.

### Kriteria selesai

- Semua butir acceptance di [11-PENGUJIAN-DAN-ACCEPTANCE.md](./11-PENGUJIAN-DAN-ACCEPTANCE.md) lulus.
- Deploy Vercel production berhasil; alur demo penuh (login demo → seed/upload → analisis → usulan → setuju → undo) lulus di URL publik.
- Tidak ada rahasia/`.env.local` ter-commit; tidak ada data pribadi di seed/repo/dokumen.
- Runbook insiden (DB down, kuota habis, checkpointer error, rollback migration) tersedia.
