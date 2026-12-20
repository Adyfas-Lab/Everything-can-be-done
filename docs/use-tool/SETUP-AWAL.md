# SETUP-AWAL — Menjalankan Athena (`main/`) dari Nol

| Field | Isi |
|---|---|
| Status | Prosedur **aktual** untuk kode di `main/` (data layer 4B sudah ada); langkah tambahan multi-frame ditandai **target** |
| Lokasi aplikasi | `Everything-can-be-done/main/` (bukan monorepo) |
| Stack | Next.js 16.5.3 (App Router, `cacheComponents: true`), React 19.3.1, TypeScript strict, Tailwind v4, LangGraph 1.8, Drizzle ORM 0.45, Supabase Postgres/Auth/Storage, `decimal.js`, Zod 4 |
| Dokumen terkait | `README.md`, `ARCHITECTURE.md`, `DATA-MODEL.md`, `USER-MANAGEMENT.md`, `QUOTA-LIMITS.md`, `API-CONTRACT.md`, `ROADMAP.md`, `TESTING-QA.md` |

> Semua perintah dijalankan dari `Everything-can-be-done/main/` kecuali disebut lain. Jangan pernah meng-commit `.env.local` atau secret.

---

## 1. Prasyarat

| Alat/Akun | Keterangan |
|---|---|
| Node.js | Versi LTS yang didukung Next.js 16 (minimal Node 20.9+); cek `node -v` |
| npm | Datang bersama Node (`package-lock.json` dipakai) |
| Akun Supabase | Project Postgres + Auth + Storage (free tier cukup untuk development) |
| Akun DeepSeek (opsional) | `DEEPSEEK_API_KEY`; jika kosong agen berjalan `mode: "mock"` tanpa memanggil LLM |
| Git | Untuk clone/pull repo `Adyfas-Lab/Everything-can-be-done` (branch kerja `UI-components-v2`) |

---

## 2. Instalasi

```bash
cd Everything-can-be-done/main
npm install
```

Salin template environment lalu isi:

```bash
cp .env.example .env.local
```

`.env*` diabaikan git kecuali `.env.example`; jangan menaruh secret di file yang di-commit.

---

## 3. Environment Variables

Sumber: `main/.env.example` dan validasi `main/lib/env.ts`.

| Variabel | Wajib | Rahasia | Dipakai oleh | Keterangan |
|---|---|---|---|---|
| `DATABASE_URL` | Ya (runtime) | Ya | App, Drizzle runtime, script | Connection string Postgres. Di Supabase gunakan **transaction pooler port 6543** (`...pooler.supabase.com:6543/postgres?sslmode=require`). Kode `postgres` memakai `prepare:false` agar kompatibel pooler. |
| `DIRECT_URL` | Ya (migrasi/script) | Ya | `drizzle-kit`, seed, setup-checkpointer | Koneksi langsung port 5432 (`db.<project-ref>.supabase.co:5432/postgres?sslmode=require`) atau session pooler 5432. `drizzle.config.ts` memakai `DIRECT_URL`. |
| `CHECKPOINTER_DATABASE_URL` | Opsional | Ya | `PostgresSaver` | Koneksi terpisah untuk checkpointer (disarankan session pooler 5432). Jika kosong memakai `DATABASE_URL`. |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | Tidak | Client & server | `https://<project-ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Ya (atau anon key) | Tidak (publik) | Client & server (`@supabase/ssr`) | Publishable key Supabase (format baru). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Alternatif | Tidak (publik) | Client & server | Fallback bila memakai anon key lama. Cukup salah satu. |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya | **Ya** | Server saja (Storage admin, `auth.admin` di script seed) | Jangan pakai prefiks `NEXT_PUBLIC_`; jangan diset di client. |
| `DEEPSEEK_API_KEY` | Opsional | **Ya** | Agent runtime | Kosong → `mode: "mock"`; ada → `mode: "llm"` dan kuota token ditegakkan. |
| `DEEPSEEK_MODEL` | Opsional | Tidak | Agent runtime | Default `deepseek-chat`. |
| `DEEPSEEK_BASE_URL` | Opsional | Tidak | Agent runtime | Default `https://api.deepseek.com`. |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Hanya seed | Sebagian | `scripts/seed-accounts.ts` | Akun admin awal. **Jangan diset di runtime/Vercel.** |
| `SEED_DEMO_EMAIL`, `SEED_DEMO_PASSWORD` | Hanya seed | Sebagian | `scripts/seed-accounts.ts`, `scripts/seed-demo.ts` | Akun user demo. |

Catatan validasi:
- `lib/env.ts` memeriksa format URL/min-length; pesan error hanya menyebut nama variabel, tidak mencetak nilai.
- `drizzle.config.ts` dan semua script memuat `.env.local` lalu `.env` via `dotenv`.
- `next.config.ts` menandai `serverExternalPackages`: `@langchain/langgraph`, `@langchain/langgraph-checkpoint-postgres`, `@langchain/core`, `@langchain/openai`, `langsmith`, `exceljs`, `postgres`, `pg`.

---

## 4. Menyiapkan Supabase

1. **Buat project** di Supabase dashboard; catat project ref, URL, publishable/anon key, service role key, dan connection strings.
2. **Auth**: aktifkan provider Email/Password. Untuk demo lokal, Anda boleh mematikan konfirmasi email (Auth → Providers → Email) agar akun seed/demo bisa login langsung. Atur Site URL ke `http://localhost:3000` dan tambahkan redirect URL yang diperlukan.
3. **Storage**: buat bucket **privat** bernama `business-files` (Storage → New bucket, matikan Public). Aplikasi mengunggah objek dengan service role ke path `${workspaceId}/${fileId}/original.{csv|xlsx}`; tidak perlu policy publik.
4. **Database**: siapkan koneksi pooler (6543) untuk `DATABASE_URL` dan direct (5432) untuk `DIRECT_URL`.
5. **(Disarankan)** `npm install` selesai sebelum menjalankan migrasi.

---

## 5. Migrasi Database

Skema Drizzle ada di `lib/db/schema/*.ts` (diekspor `schema/index.ts`); migrasi SQL di `drizzle/`:

| File | Isi |
|---|---|
| `0000_hot_lethal_legion.sql` | 22 tabel, constraint, index (termasuk 3 partial unique index) |
| `0001_append_only_triggers.sql` | 3 trigger append-only (`audit_logs`, `approval_decisions`, `limit_audit_log`) |
| `0002_rls_policies.sql` | 22 tabel RLS + policy owner (fungsi `is_workspace_owner`) |
| `0003_*.sql` dst. | **Target** P1 ROADMAP: `canvases` multi-frame, `canvas_components`, `canvas_links`, migrasi data, RLS |

Perintah:

```bash
npm run db:check      # drizzle-kit check (validasi skema/migrasi)
npm run db:migrate    # terapkan migrasi ke DIRECT_URL
npm run db:studio     # opsional: buka Drizzle Studio
```

Bila mengubah `lib/db/schema/*.ts` (target P1):

```bash
npm run db:generate   # hasilkan SQL ke drizzle/ — review manual sebelum migrate
npm run db:migrate
```

Catatan:
- Jangan mengubah file migrasi yang sudah diterapkan ke DB bersama; buat migrasi baru.
- Untuk Supabase yang sudah berisi data lama (widget template), ikuti langkah backfill & backup di `DATA-MODEL.md` §5 sebelum drop `canvas_widgets`.
- RLS ditambahkan lewat file migrasi terpisah (lihat pola `0002`) agar mudah diaudit.

---

## 6. Checkpointer & Seed Data

### 6.1 Checkpointer LangGraph (`PostgresSaver`)

```bash
npm run db:setup-checkpointer
```

- Script `scripts/setup-checkpointer.ts` memakai `DIRECT_URL`/`CHECKPOINTER_DATABASE_URL`/`DATABASE_URL`, memanggil `saver.setup()`, lalu mengaktifkan RLS dan `revoke all` untuk `anon`/`authenticated` pada tabel checkpointer (`checkpoints`, `checkpoint_blobs`, `checkpoint_writes`, `checkpoint_migrations`) jika ada di schema `public`.
- Tanpa langkah ini, pemanggilan agen akan gagal membuat tabel checkpointer.

### 6.2 Seed Akun (admin + user demo)

Isi `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_DEMO_EMAIL`, `SEED_DEMO_PASSWORD` di `.env.local`, lalu:

```bash
npm run db:seed-accounts
```

- Script `scripts/seed-accounts.ts` memakai `SUPABASE_SERVICE_ROLE_KEY` untuk membuat user Auth (`email_confirm: true`) bila belum ada, lalu `provisionAccount` membuat `profiles`, `user_limits` default (20000/200000/50/320, aktif), `workspaces`, `fee_rules`.
- Admin di-seed dengan `forceRole: true` (role di `profiles`). User biasa tidak ditimpa role-nya.
- **Target P1:** provisioning tidak lagi membuat baris `canvases` default (kanvas mulai kosong).
- Setelah seed selesai, `SEED_*` tidak dibutuhkan runtime; jangan menambahkannya ke Vercel.

### 6.3 Seed Data Demo (opsional)

```bash
npm run db:seed-demo
```

- Script `scripts/seed-demo.ts` mencari profil berdasarkan `SEED_DEMO_EMAIL` (harus sudah di-seed) dan workspace-nya, lalu memanggil `seedDemoWorkspaceDb` hanya bila workspace kosong.
- Jika workspace tidak kosong → dilewati (`Seed demo dilewati...`); via `POST /api/workspace { action: "seed_demo" }` pada workspace berisi → `409 WORKSPACE_NOT_EMPTY`.
- **Target:** seed demo hanya mengisi data bisnis + dataset (estimasi/rekonsiliasi), **tidak** membuat frame/template; angka emas demo: omzet 400000, labaEstimasi 141000, selisihTotal -6000, labaPasti 98800, tarifEfektif 10%.

---

## 7. Menjalankan Aplikasi

```bash
npm run dev     # http://localhost:3000 (Turbopack)
npm run build   # build produksi
npm run start   # jalankan build produksi
```

Alur cepat:
1. Buka `/workspace` (saat ini halaman sambutan; `/` masih placeholder — target redirect ke `/workspace`).
2. Login sebagai admin hasil seed → buka `/admin/users` untuk memastikan data layer & admin jalan.
3. Login sebagai user demo → buka `/workspace` (welcome view). **Target P5:** tulis prompt → masuk `/workspace/{threadId}/{projectName}` dan stream ke `/api/agent/stream`.
4. Cek kesehatan: `GET /api/health` → `{ "ok": true, "db": "ok" }`; `GET /api/supabase/health` → status konfigurasi/health; `GET /api/me/usage` (dengan sesi) → limit & pemakaian.

Catatan Next 16:
- `cacheComponents: true` aktif. Route handler **tidak boleh** mengekspor `runtime`/`dynamic`; hindari `Date.now()`/random ID pada render awal Server/Client Component (gunakan `useRef`/effect).
- `next dev` dapat menulis blok aturan agen di `main/AGENTS.md`; jangan hapus blok tersebut.
- Baca dokumentasi bawaan `node_modules/next/dist/docs/` untuk API Next 16 sebelum mengubah konfigurasi.

---

## 8. Ringkasan Script (`package.json`)

| Script | Perintah | Fungsi |
|---|---|---|
| `dev` | `next dev` | Development server (Turbopack) |
| `build` | `next build` | Build produksi |
| `start` | `next start` | Server produksi |
| `lint` | `eslint` | Lint tanpa `--fix` |
| `test` | `vitest run` | Semua test (`lib/__tests__/*.test.ts`) |
| `test:watch` | `vitest` | Test mode watch |
| `db:generate` | `drizzle-kit generate` | Generate migrasi dari schema |
| `db:migrate` | `drizzle-kit migrate` | Terapkan migrasi |
| `db:check` | `drizzle-kit check` | Validasi konsistensi migrasi |
| `db:studio` | `drizzle-kit studio` | GUI database (opsional) |
| `db:setup-checkpointer` | `tsx scripts/setup-checkpointer.ts` | Setup & kunci tabel `PostgresSaver` |
| `db:seed-accounts` | `tsx scripts/seed-accounts.ts` | Buat/seed akun admin + demo |
| `db:seed-demo` | `tsx scripts/seed-demo.ts` | Seed data demo ke workspace user demo |

Tidak ada script `typecheck`; gunakan `npx tsc --noEmit`.

---

## 9. Deploy (Vercel + Supabase)

1. Hubungkan repo `Adyfas-Lab/Everything-can-be-done`, set **Root Directory** ke `main/` (framework Next.js terdeteksi otomatis).
2. Set environment variables di Vercel (Production/Preview):
   - `DATABASE_URL` (pooler 6543), `DIRECT_URL` (bila build/migrasi membutuhkan; opsional runtime), `CHECKPOINTER_DATABASE_URL` (disarankan), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (atau `NEXT_PUBLIC_SUPABASE_ANON_KEY`), `SUPABASE_SERVICE_ROLE_KEY`, `DEEPSEEK_API_KEY` (opsional), `DEEPSEEK_MODEL`, `DEEPSEEK_BASE_URL`.
   - **Jangan** set `SEED_*` di runtime.
3. Jalankan migrasi (`npm run db:migrate`), setup checkpointer, dan seed dari mesin lokal/CI yang mengarah ke DB produksi (dengan `DIRECT_URL`), bukan dari fungsi serverless.
4. Pastikan bucket `business-files` bersifat privat dan kunci service role hanya di server.
5. Verifikasi pasca-deploy: `/api/health`, `/api/supabase/health`, login, `/admin/users` (admin), `/api/me/usage`.
6. Catatan: Vercel serverless dapat memakai beberapa instance; semua state produksi ada di Postgres/Storage/checkpointer (bukan `globalThis`), dan kuota memakai `pg_advisory_xact_lock` lintas instance.

---

## 10. Troubleshooting

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| `Invalid env: ...` saat start | Env wajib belum diisi/format salah | Periksa `.env.local`; pesan hanya menyebut nama variabel. Untuk lokal pastikan file ada di `main/.env.local`. |
| `Missing env: SUPABASE_SERVICE_ROLE_KEY` | Upload/seed tanpa service role | Isi `SUPABASE_SERVICE_ROLE_KEY` (server-only). |
| `DB_UNAVAILABLE` / health `db: down` | `DATABASE_URL` salah, DB pause, pooler/ssl | Cek connection string (`?sslmode=require`), project aktif; runtime pakai 6543, migrasi 5432. |
| Migrasi gagal / `drizzle-kit` error | `DIRECT_URL` kosong/salah atau butuh koneksi langsung | Isi `DIRECT_URL` port 5432; jalankan `npm run db:check`. |
| `STORAGE_UNAVAILABLE` saat upload | Bucket `business-files` belum ada/bukan privat, service role salah | Buat bucket privat; cek key; coba lagi. |
| `The relation "checkpoints" does not exist` / error checkpointer | `db:setup-checkpointer` belum dijalankan | Jalankan `npm run db:setup-checkpointer`. |
| Agen selalu menjawab mode mock | `DEEPSEEK_API_KEY` kosong | Isi key jika ingin mode LLM; mode mock normal tanpa key. |
| Login gagal padahal akun ada | Email belum dikonfirmasi / password seed salah / Site URL | Konfirmasi email di Supabase atau matikan konfirmasi untuk lokal; cek `SEED_*`; atur Auth URL. |
| Redirect loop di `/auth/*` atau `/workspace` | Cookie SSR tidak tersimpan / konfigurasi URL Supabase salah | Pastikan `NEXT_PUBLIC_SUPABASE_URL` & key benar, `proxy.ts` aktif, cookies tidak diblokir. |
| `403 ACCOUNT_INACTIVE` | Admin menonaktifkan akun (`is_active=false`) | Admin aktifkan kembali via `/admin/users/[userId]`. |
| `429 DAILY_RUN_LIMIT` / `DAILY_TOKEN_LIMIT` / `MONTHLY_TOKEN_LIMIT` | Kuota habis (reset 00:00 WIB / tanggal 1 WIB) | Tunggu reset atau admin naikkan limit. |
| Build gagal `cacheComponents`/route export | Route handler mengekspor `runtime`/`dynamic`, atau `Date.now()`/random di render awal | Hapus ekspor terlarang; pindahkan nilai acak/waktu ke client/effect. |
| `Unsupported Server Component type` / error bundling LangChain | `serverExternalPackages` berubah | Pertahankan daftar di `next.config.ts`. |
| `npm run build` gagal akses font | Pemakaian `next/font/google` saat jaringan terbatas | Proyek memakai system font stack; jangan menambah Google Fonts tanpa kebutuhan. |
| `npm test` gagal setelah ubah skema | Assertion `security-ops.test.ts` menghitung 22 tabel/RLS | Perbarui assertion sesuai skema target (jumlah tabel baru, RLS baru) — jangan hapus test. |
| `Error: SASL: SCRAM-SERVER-FIRST-MESSAGE` / `prepare` error | Salah pakai session pooler/port atau `prepare:true` | Runtime wajib `DATABASE_URL` pooler 6543; kode sudah `prepare:false`. |

---

## 11. Checklist Verifikasi Setup

- [ ] `npm install` sukses; `npm run db:migrate` menerapkan `0000`–`0002` (dan migrasi target bila ada).
- [ ] `npm run db:setup-checkpointer` mencetak "PostgresSaver setup dan pengamanan RLS selesai."
- [ ] `npm run db:seed-accounts` membuat admin + user demo; `npm run db:seed-demo` (opsional) mengisi data demo.
- [ ] `GET /api/health` → 200 `{ ok: true, db: "ok" }`; `GET /api/supabase/health` → configured & healthy.
- [ ] Login admin → `/admin/users` menampilkan akun; detail limit bisa diubah & tercatat audit.
- [ ] Login user demo → `/workspace` tampil; `GET /api/me/usage` mengembalikan limit & pemakaian.
- [ ] `npm test` (7 suite) lulus; `npx tsc --noEmit`, `npm run lint`, `npm run build` lulus.
- [ ] Setelah implementasi target: `GET /api/workspace` untuk user baru mengembalikan `canvases: []`, `components: []`, `links: []`.
