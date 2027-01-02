# 10 — Operasional Vercel & Supabase

Dokumen ini mengatur konfigurasi lingkungan, koneksi database, migration, seeding, batas runtime Vercel, backup, dan runbook insiden. Prinsipnya: **runtime tidak pernah menjalankan DDL, tidak pernah fallback ke memori saat DB mati, dan tidak membuka koneksi DB saat build**.

---

## 1. Topologi & region

```text
Browser ── HTTPS ──> Vercel (Next.js 16 App Router)
                         │  Vercel Function region mis. sin1 (Singapore)
                         ├─ Supabase Auth (HTTPS)
                         ├─ Supabase Storage (HTTPS, service role, server only)
                         ├─ Supabase Postgres via transaction pooler :6543 (Drizzle runtime)
                         ├─ Supabase Postgres via session pooler/direct :5432 (PostgresSaver runtime)
                         └─ DeepSeek API (HTTPS)
CI / lokal ── DIRECT_URL :5432 ──> drizzle-kit migrate, setup checkpointer, seed, pg_dump
```

- Pilih **region Supabase yang sama/dekat dengan region function Vercel** (mis. keduanya Singapore `ap-southeast-1` / `sin1`). Region tidak dapat dipindah tanpa membuat project baru.
- Latensi Vercel ↔ Supabase memengaruhi setiap hidrasi (`loadWorkspaceData` ±9–10 query) dan reserve sebelum LLM. Jangan menaruh keduanya di benua berbeda.
- Semua koneksi memakai SSL (`sslmode=require` pada connection string Supabase).
- Project Supabase diakses dari server Vercel saja; **tidak ada** panggilan browser langsung ke Postgres.

---

## 2. Environment variables

### 2.1 Daftar lengkap

| Variabel | Wajib | Dipakai di | Rahasia | Keterangan |
|---|---|---|---|---|
| `DATABASE_URL` | ✅ | Runtime (Vercel/lokal) | ✅ | **Transaction pooler** Supabase port `6543`: `postgresql://postgres.<ref>:<pass>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require`. Dipakai Drizzle (`prepare:false`) dan default pool checkpointer |
| `DIRECT_URL` | ✅ untuk migration/script | CI, lokal (bukan runtime request) | ✅ | Koneksi **direct** port `5432` (atau session pooler `:5432` bila IPv6 lokal tidak tersedia). Dipakai `drizzle-kit generate/migrate`, `PostgresSaver.setup()`, seed, `pg_dump` |
| `CHECKPOINTER_DATABASE_URL` | opsional | Runtime checkpointer | ✅ | Bila diisi, `PostgresSaver` memakai URL ini; default `DATABASE_URL`. Rekomendasi: session pooler `:5432` agar prepared statement aman |
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Server + client | ❌ | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Server (`@supabase/ssr`) + client | ❌ | Anon key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | Server saja | ✅ | Upload/download Storage, Supabase Admin API (membuat akun di seed). **Jangan** pakai prefix `NEXT_PUBLIC_` |
| `DEEPSEEK_API_KEY` | opsional | Runtime | ✅ | Tanpa ini agen berjalan mode `mock` (0 token, `runs` tetap dihitung) |
| `DEEPSEEK_MODEL` | opsional | Runtime | ❌ | Default `deepseek-chat` |
| `DEEPSEEK_BASE_URL` | opsional | Runtime | ❌ | Default `https://api.deepseek.com` |
| `SEED_ADMIN_EMAIL` | script seed | `scripts/seed-accounts.ts` | — | Email admin awal |
| `SEED_ADMIN_PASSWORD` | script seed | `scripts/seed-accounts.ts` | ✅ | Password admin awal; **tidak** di-set di environment Vercel runtime |
| `SEED_DEMO_EMAIL` | script seed | `scripts/seed-accounts.ts` | — | Email akun demo |
| `SEED_DEMO_PASSWORD` | script seed | `scripts/seed-accounts.ts` | ✅ | Password demo; **tidak** di-set di environment Vercel runtime |

Aturan:
- Rahasia (`DATABASE_URL`, `DIRECT_URL`, `CHECKPOINTER_DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DEEPSEEK_API_KEY`, `SEED_*_PASSWORD`) tidak boleh berprefix `NEXT_PUBLIC_` dan tidak boleh muncul di bundle client, log, error response, atau dokumen.
- `lib/env.ts` memvalidasi env dengan Zod saat pertama kali diakses; pesan error hanya menyebut **nama** variabel yang hilang/tidak valid, bukan nilainya.
- `.env.local` (lokal) dan `.env` sudah gitignored; `.env` yang ter-commit tetap kosong.
- Environment Vercel dipisah: Production, Preview, Development. Preview sebaiknya memakai project Supabase staging/terpisah, atau minimal database yang dapat di-reset agar data produksi tidak tercampur. Jangan menaruh `DIRECT_URL` di Preview/Production runtime bila tidak dibutuhkan (minimal tidak dipakai kode runtime).

### 2.2 Target isi `main/.env.example`

```dotenv
# Database (Supabase Postgres)
# Runtime: transaction pooler port 6543
DATABASE_URL=postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require
# Migration/script/CI: direct port 5432 (atau session pooler 5432)
DIRECT_URL=postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres?sslmode=require
# Opsional: checkpointer memakai koneksi ini (disarankan session pooler 5432)
CHECKPOINTER_DATABASE_URL=

# Supabase Auth & Storage
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# DeepSeek (opsional; kosong = mode mock)
DEEPSEEK_API_KEY=
DEEPSEEK_MODEL=deepseek-chat
DEEPSEEK_BASE_URL=https://api.deepseek.com

# Seed script saja (JANGAN diset di runtime Vercel)
SEED_ADMIN_EMAIL=
SEED_ADMIN_PASSWORD=
SEED_DEMO_EMAIL=
SEED_DEMO_PASSWORD=
```

Nilai nyata tidak pernah ditulis di `.env.example`, dokumen, atau repo.

---

## 3. Setup project Supabase

1. **Project** dibuat di region target; catat project ref, region, dan connection string.
2. **Auth → Providers → Email**: aktif. **Matikan "Allow new users to sign up"** (akun dibuat via admin API/seed). Set Site URL ke domain produksi dan Redirect URL untuk `http://localhost:3000/**`, domain production, dan preview yang dipakai. Kebijakan password minimal sesuai default Supabase.
3. **Storage**: buat bucket `business-files` **privat**; batas ukuran file ≥ 5 MB (`5.242.880` byte); tanpa policy publik (akses hanya service role dari server). Verifikasi `storage.buckets.public = false`.
4. **Database**: extension `pgcrypto` (untuk `gen_random_uuid()`, biasanya sudah aktif) dibuat oleh migration.
5. **Connection pooling**: aktifkan pooler; pakai port `6543` untuk runtime (`DATABASE_URL`) dan `5432` untuk migration/checkpointer. Bila IPv6 lokal tidak tersedia, gunakan **session pooler** `:5432` untuk `DIRECT_URL`.
6. **API keys**: ambil Project URL, anon key, service role key. Service role key hanya disimpan di env server Vercel/lokal.
7. **Backup**: tergantung paket project; aktifkan PITR bila tersedia, atau siapkan `pg_dump` berkala (§7).
8. **Batas paket**: catat batas koneksi pooler, ukuran DB, dan perilaku pause project pada free tier (§9).

---

## 4. Koneksi database dari runtime

### 4.1 Drizzle (runtime)

```ts
// lib/db/client.ts
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

const client = postgres(serverEnv.DATABASE_URL, {
  prepare: false,          // wajib untuk transaction pooler (PgBouncer)
  max: 5,                  // kecil: serverless + batas koneksi Supabase
  idle_timeout: 20,
  connect_timeout: 10,
  max_lifetime: 60 * 30,
});
export const db = drizzle(client, { schema });
```

- `prepare: false` wajib pada transaction pooler; tanpa itu query bisa gagal/berperilaku salah.
- Singleton di `globalThis.__athenaDb` untuk hot reload dev.
- Pool kecil (`max` 3–5) per instance function; setiap instance Vercel membuat pool sendiri. Jangan membuka koneksi baru per request.
- Transaksi harus **pendek** (read model ±10 query; tulis tanpa network). Jangan pernah menahan `FOR UPDATE` atau advisory lock saat memanggil LLM/Storage/HTTP.
- Timeout: `connect_timeout` 10 dtk; pertimbangkan `statement_timeout` via parameter koneksi/query untuk query runtime (mis. 10 dtk) dan retry hanya untuk error koneksi idempoten (baca) — jangan retry buta pada tulis non-idempoten.
- Semua kegagalan koneksi/query DB di runtime dipetakan ke `DB_UNAVAILABLE` / `503` (fail-closed). **Tidak ada fallback** ke store memori.

### 4.2 `PostgresSaver` (checkpointer)

- Pool `pg` terpisah/khusus checkpointer: `max: 5`, `idleTimeoutMillis: 20_000`, `connectionTimeoutMillis: 10_000`, statement timeout wajar (mis. 15 dtk), `application_name=athena-checkpointer`.
- Gunakan koneksi **session pooler `:5432`** bila transaction pooler bermasalah dengan prepared statement library (`CHECKPOINTER_DATABASE_URL`). Wajib diuji pada Tahap 5: invoke → interrupt → resume melewati pooler yang dipilih; bila gagal, pindah ke session pooler.
- Tabel checkpointer dibuat oleh `setup()` (§5.3), bukan Drizzle. Bila library menempatkan tabel di `public`, jalankan revoke + enable RLS (07 §2.2) agar tidak terekspos lewat PostgREST anon key.
- Jangan memanggil `pool.end()` di dalam request; lakukan hanya di script CLI.

### 4.3 Batas & praktik aman

- Supabase pooler punya batas jumlah koneksi klien (tergantung paket). Dengan pool kecil per instance dan lalu lintas MVP, batas ini cukup; pantau jumlah koneksi di dashboard Supabase. Jika function sangat banyak/paralel, kurangi `max`.
- Jangan memakai `DIRECT_URL` untuk koneksi runtime request.
- Jangan mencetak connection string (termasuk password) ke log/error.
- Query yang memakai `pg_advisory_xact_lock` dan `FOR UPDATE` hanya di transaksi yang benar-benar pendek.

---

## 5. Migration, checkpointer setup, dan seeding

### 5.1 Urutan pre-deploy (CI/local)

```bash
cd Everything-can-be-done/main
# 1. Validasi schema & drift (tanpa mengubah DB bila hanya generate/check)
npm run db:generate        # hanya saat pengembangan schema; menghasilkan file SQL baru
npm run db:check           # opsional: verifikasi konsistensi schema
# 2. Terapkan migration dengan koneksi langsung
DIRECT_URL="$DIRECT_URL" npm run db:migrate
# 3. Pasang/upgrade tabel checkpointer (idempotent)
DIRECT_URL="$DIRECT_URL" npm run db:setup-checkpointer
# 4. Deploy aplikasi ke Vercel (build TIDAK menjalankan DB/migration)
```

- `drizzle.config.ts` membaca `DIRECT_URL` (wajib); jangan mengarahkan migration ke pooler `6543`.
- Script checkpointer (`scripts/setup-checkpointer.ts`) memakai `DIRECT_URL` (atau `CHECKPOINTER_DATABASE_URL` bila ditunjuk ke sesi langsung) lalu `await saver.setup()` dan menutup pool.
- **Build Vercel** hanya `next build`; tidak ada koneksi DB/Storage/LLM saat build. Jangan menaruh migration di `postinstall`/`build`/`vercel-build`.
- Environment Preview sebaiknya menjalankan migration ke DB staging sebelum deploy preview; jangan menjalankan migration production dari branch feature.
- Migration production dijalankan dari CI/manual terkontrol terhadap commit yang di-deploy **sebelum** trafik production diarahkan (Vercel atomic deploy: jalankan migration backward-compatible sebelum promote).
- Migration **forward-only**; perubahan breaking dilakukan dua langkah (add → backfill → switch → drop). Rollback darurat = deploy kode sebelumnya selama schema kompatibel, atau restore backup (§7). Jangan mengedit migration yang sudah diterapkan di environment bersama.

### 5.2 Seeding akun

```bash
# Dari main/, dengan env seed terisi di .env.local atau shell
npx tsx scripts/seed-accounts.ts
```

- Script memvalidasi `SEED_ADMIN_EMAIL/PASSWORD`, `SEED_DEMO_EMAIL/PASSWORD`, `DIRECT_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
- Membuat user via Admin API (email confirmed) bila belum ada, lalu memanggil `provisionAccount` idempotent (profil, limit default, workspace, fee rule, canvas).
- Output hanya email & UUID; **tidak pernah** mencetak password.
- Seed demo data (opsional): `npx tsx scripts/seed-demo.ts` memanggil `seedDemoWorkspace` untuk akun demo; atau admin/pengguna memanggil `POST /api/workspace {action:"seed_demo"}` saat workspace kosong.
- Password seed harus dirotasi/diganti sebelum produksi dibagikan; jangan menyimpan password nyata di dokumen atau chat.

### 5.3 Checkpointer setup

- Jalankan `saver.setup()` sekali per environment baru dan setelah upgrade `@langchain/langgraph-checkpoint-postgres`; aman dijalankan ulang.
- Bila `setup()` belum dijalankan, login/agent akan mengembalikan `503 DB_UNAVAILABLE` (fail-closed). Jalankan runbook §11.4.
- Setelah setup di `public`, jalankan SQL revoke/RLS checkpointer (07 §2.2) dan verifikasi anon key tidak dapat membaca `checkpoints`.

---

## 6. Next.js 16 di Vercel (`cacheComponents: true`)

- **Root Directory project Vercel wajib `main`** (Settings → General → Root Directory), karena aplikasi Next.js dan `package.json` berada di subfolder `main/`, bukan di root repo. Ini pengaturan project Vercel dan **tidak bisa** diatur lewat key `rootDirectory` di `vercel.json`. Pastikan Repository = `Adyfas-Lab/Everything-can-be-done`, Production Branch = `main`, dan Framework Preset = Next.js. Dengan ini push ke `main` yang mengubah `main/**` selalu di-build dari folder `main/`.
- Untuk deploy lewat CLI dari lokal, jalankan `vercel` dari root repo (bukan dari dalam `main/`); menjalankan `vercel deploy` di dalam `main/` akan mencari `main/main` karena Root Directory sudah menunjuk ke `main`.
- **Jangan** mengekspor `runtime`/`dynamic` dari route handler (aturan repo `main/AGENTS.md`; Next 16 + `cacheComponents: true`). `GET /api/health` dan route API lain dinamis karena membaca cookie/headers atau query DB; pastikan tidak di-prerender.
- **Jangan** membuka koneksi DB di module scope komponen/route yang dapat dievaluasi saat build. Gunakan singleton lazy (`getDb()`), panggil hanya di dalam handler/server component/action.
- **Halaman ber-sesi** (`/admin/*`, halaman workspace/usage yang membaca cookie) otomatis dinamis; jangan memakai `Date.now()`/ID acak di render awal Server Component.
- `next.config.ts`:
  - `serverExternalPackages` wajib memuat `@langchain/langgraph`, `@langchain/core`, `@langchain/openai`, `langsmith`, `exceljs` (sudah ada); tambahkan paket Node-native bila perlu (`pg`, `postgres` umumnya aman di-bundle; verifikasi build).
  - Region function diatur di project Vercel/`vercel.json` (`regions: ["sin1"]`) agar selaras dengan Supabase; jangan mengekspor `runtime`/`dynamic` per route.
- `GET /api/health` harus tetap ringan (satu `select 1` dengan timeout pendek) dan mengembalikan `503` saat DB mati.
- Server Action admin (`updateUserLimitsAction`) berjalan di Node runtime, memverifikasi sesi sendiri, dan tidak di-cache.

---

## 7. Backup, restore, dan retensi

| Aspek | Kontrak |
|---|---|
| Backup otomatis | Mengikuti paket Supabase: backup harian, dan PITR bila paket mendukung. Catat paket & retensi aktual project di checklist deploy |
| Backup manual | Sebelum migration besar/berisiko: `pg_dump "$DIRECT_URL" --format=custom --no-owner --no-privileges --file=backup-$(date +%F-%H%M).dump` (tidak di-commit) |
| Restore latihan | Wajib minimal sekali sebelum rilis: restore dump ke project/staging kosong, lalu jalankan smoke test (login, seed, API workspace, agent mode mock) |
| Storage | Backup database **tidak** mencakup objek Storage. Untuk MVP cukup: objek dapat diunggah ulang oleh pengguna; jangan aktifkan hapus otomatis. Bila retensi file penting, salin bucket secara berkala via service role (di luar MVP) |
| Retensi data | Tidak ada auto-purge MVP. Checkpoint/agent_runs/tool_traces dapat dibersihkan manual (> 90 hari); jangan hapus checkpoint thread yang sedang menunggu resume |
| Audit | `audit_logs`, `approval_decisions`, `limit_audit_log` append-only; backup tetap mencakupnya. Hard-delete workspace yang punya audit ditolak FK |
| Restore PITR | Mengembalikan seluruh project ke titik waktu; koordinasikan downtime dan rotasi kredensial bila insiden melibatkan kebocoran |

---

## 8. Logging, monitoring, dan pemeliharaan

- **Log terstruktur** (satu baris JSON per kejadian penting) memuat `request_id`, `run_id`, `thread_id`, `workspace_id`, `user_id`, `tool`, `duration_ms`, `tokens_in`, `tokens_out`, `error_code`; tidak memuat isi file, `rawRows`, prompt, jawaban LLM, email+password, connection string, API key.
- **Sinyal pantau minimum:**
  - `GET /api/health` dari uptime monitor eksternal (cek tiap 1–5 menit);
  - tingkat error `503 DB_UNAVAILABLE`, `STORAGE_UNAVAILABLE`, `500 INTERNAL_ERROR` di log Vercel;
  - kegagalan `AGENT_RUN_ERROR`/timeout LLM;
  - jumlah koneksi & ukuran DB di dashboard Supabase;
  - akun/run yang mencapai kuota (dari `agent_runs`, `usage_daily`).
- **Vercel log drains / Supabase logs** dicek saat insiden; retensi log platform terbatas.
- Tidak ada Redis, cron, atau worker di MVP. Pembersihan orphan/checkpoint lama dilakukan manual via SQL runbook.

---

## 9. Batas platform yang memengaruhi desain

| Batas | Dampak | Mitigasi |
|---|---|---|
| Vercel function max duration (tergantung paket, mis. 60 dtk Hobby / 300 dtk Pro) | SSE run panjang bisa diputus platform | Pastikan `maxDuration` route stream sesuai paket (mis. 60–120 dtk); `Timeout LLM` per panggilan di 06 = 60 dtk diperketat ke 25–35 dtk bila paket Hobby; `recursionLimit 25`; run yang terputus dicatat & orphan dibersihkan; tidak ada retry otomatis di server untuk stream yang putus |
| Vercel serverless tidak menjamin instance sama | State harus di Postgres | Checkpointer, kuota, lock semua di DB |
| Transaction pooler tidak mendukung prepared statement | Drizzle gagal bila `prepare:true` | `prepare:false`; checkpointer lewat session pooler/direct |
| Supabase pooler connection limit | Lonjakan instance Vercel bisa menghabiskan koneksi | Pool kecil (`max` 3–5), query pendek, pantau dashboard |
| Supabase free tier pause setelah periode tanpa aktivitas | Aplikasi mati total (DB & Storage) | Untuk produksi/demo: paket berbayar atau ping berkala dari uptime monitor + dokumentasikan prosedur unpause |
| Storage & DB tidak satu backup | Kehilangan objek | File dapat diunggah ulang; jangan hapus objek otomatis |
| Latensi lintas region | Hidrasi/kuota lambat | Region function = region Supabase |

---

## 10. Checklist deploy

**Sebelum deploy pertama**
- [ ] Project Supabase dibuat di region target; bucket `business-files` privat (≥ 5 MB).
- [ ] Auth email aktif; signup publik dimatikan; Site/Redirect URL production+preview+lokal benar.
- [ ] Semua env var §2 terisi di Vercel (Production; Preview bila dipakai) — tanpa `SEED_*_PASSWORD` di runtime.
- [ ] `.env.example` diperbarui; tidak ada rahasia di repo (`git grep` bersih; `.env.local` tidak ter-commit).
- [ ] Migration dijalankan dengan `DIRECT_URL` ke DB production; `db:setup-checkpointer` dijalankan; revoke/RLS checkpointer diverifikasi.
- [ ] Akun admin & demo dibuat via seed; password awal kuat & tidak ditulis di dokumen/chat; `profiles.role` benar.
- [ ] RLS semua tabel aktif; uji anon key via Supabase client tidak bisa membaca/menulis tabel aplikasi maupun checkpoint.
- [ ] Backup manual diambil sebelum dipakai; prosedur restore dicatat.
- [ ] Region function Vercel = region Supabase.

**Setiap deploy**
- [ ] `npm run lint`, `npx tsc --noEmit`, `npm run build`, test suite lulus.
- [ ] Review SQL migration; backward-compatible atau sudah diumumkan downtime.
- [ ] Migration dijalankan sebelum promote production.
- [ ] Deploy preview diuji dengan DB staging/non-production.
- [ ] Promote production; smoke test:
  - `GET /api/health` → `200 {ok:true, db:"ok"}`;
  - `GET /api/me/usage` tanpa sesi → `401`; setelah login demo → `200`;
  - login admin → `/admin/users` tampil; user biasa → 404;
  - alur demo: seed (bila kosong) → upload file ≤ 5 MB → mapping via agen → analisis → usulan → setuju → undo;
  - mode LLM (bila key diisi) mengirim `usage_updated` dan `run_completed` terakhir; mode mock tanpa `usage_updated`;
  - bucket privat: akses publik ke objek gagal.
- [ ] Cek log Vercel 15 menit pertama: tidak ada `DB_UNAVAILABLE`/`INTERNAL_ERROR` beruntun.

**Setelah deploy**
- [ ] Update dokumen bila ada perubahan env/region/limit.
- [ ] Catat hasil smoke test & link deploy di laporan.

---

## 11. Runbook insiden

### 11.1 DB tidak tersedia / `503 DB_UNAVAILABLE` / health `503`

1. Cek status Supabase (status page & dashboard project): paused, maintenance, atau connection limit.
2. Cek environment Vercel: apakah `DATABASE_URL` berubah/terhapus; apakah password DB dirotasi.
3. Cek batas koneksi pooler (lonjakan instance). Turunkan sementara traffic/restart deployment; jangan menaikkan pool.
4. Aplikasi sengaja **fail-closed**: jangan menambahkan fallback memori atau menonaktifkan cek kuota untuk "sementara".
5. Setelah DB pulih, verifikasi `/api/health`, lalu login & cek beberapa akun; cek `pg_stat_activity` untuk transaksi menggantung.
6. Bila project free tier paused: unpause dari dashboard; data tetap ada; pertimbangkan upgrade/ping.

### 11.2 Migration gagal / deploy gagal

1. Jangan promote build yang gagal; biarkan trafik di versi sebelumnya.
2. Baca pesan error migration. Migration Drizzle berjalan dalam transaksi (umumnya rollback otomatis bila gagal); periksa tabel `drizzle.__drizzle_migrations`.
3. Perbaiki dengan migration baru (forward-fix) atau, bila data rusak, restore backup/PITR §7 lalu deploy ulang versi yang cocok.
4. Jangan menjalankan `drizzle-kit push` ke DB production.

### 11.3 Kuota / run bermasalah

1. Cek `user_limits` & `usage_daily` user terkait; sesuaikan lewat dashboard admin (tercatat di `limit_audit_log`).
2. Bila user terkena `RUN_IN_PROGRESS` karena proses mati paksa:
   ```sql
   -- Baris running yang lebih tua dari 15 menit dianggap yatim
   UPDATE agent_runs
      SET status = 'failed', finished_at = now(),
          error_code = 'ORPHANED_RUN',
          error_message = 'Run tidak selesai (proses berhenti paksa).'
    WHERE status = 'running' AND started_at < now() - interval '15 minutes';
   ```
   Ini membuka partial unique index thread tsb. Tidak dijalankan otomatis di MVP.
3. Jangan mengubah `usage_daily` langsung kecuali koreksi insiden yang didokumentasikan; pemakaian direset oleh pergantian hari/bulan WIB, bukan oleh restart.
4. Bila agent loop tak terkendali: periksa `tool_traces` & log `run_id`; turunkan limit user lewat admin atau nonaktifkan akun.

### 11.4 Checkpointer bermasalah

- Gejala: agent gagal dengan `DB_UNAVAILABLE` walau `/api/health` OK; log menyebut relasi checkpoint tidak ada atau prepared statement.
- Tindakan:
  1. Jalankan ulang `npm run db:setup-checkpointer` dengan `DIRECT_URL`/`CHECKPOINTER_DATABASE_URL`.
  2. Bila memakai transaction pooler dan error prepared statement, arahkan `CHECKPOINTER_DATABASE_URL` ke session pooler `:5432`, deploy ulang, uji resume.
  3. Pastikan tabel checkpointer tidak terekspos: `revoke all ... from anon, authenticated`, RLS aktif.
  4. Jangan mengganti checkpointer ke `MemorySaver` di production.

### 11.5 Objek Storage yatim / hilang

- **Yatim (tanpa baris `files`):** cari objek di bucket `business-files` yang path-nya tidak ada di `SELECT storage_path FROM files`; hapus manual setelah dipastikan tidak ada upload yang sedang berjalan. Path polanya `{workspace_id}/{file_id}/original.csv|xlsx` — `file_id` tidak ada di `files` = aman dihapus.
- **Hilang (baris `files` ada, objek tidak):** mapping file tersebut akan gagal "tidak dapat dibaca ulang dari Storage"; pengguna perlu mengunggah ulang file (sha256 sama akan ditolak `FILE_DUPLICATE` selama baris lama ada). Untuk pemulihan: hapus baris `files` yatim tersebut (cascade mapping & baris terkait) setelah konfirmasi, lalu minta pengguna mengunggah ulang. Catat tindakan di log insiden.
- Bucket harus tetap privat; jangan mengubahnya menjadi public untuk mendiagnosis.

### 11.6 Kebocoran rahasia / rotasi

1. Rotasi key terkait (Supabase service role/DB password, DeepSeek key, password akun seed) di dashboard penyedia.
2. Perbarui env Vercel & lokal; redeploy.
3. Audit log akses Supabase/Vercel; periksa `limit_audit_log` & `profiles.role` untuk perubahan tak sah.
4. Bila `SUPABASE_SERVICE_ROLE_KEY` bocor, anggap seluruh Storage/DB dapat diakses: rotasi key, cek bucket & tabel, pertimbangkan restore backup.

### 11.7 Akun demo untuk presentasi

- Kredensial demo tidak ditulis di repo/dokumen. Pembuat presentasi menyimpan di tempat aman dan membagikannya langsung.
- Sebelum demo: pastikan `usage_daily` akun demo tidak menghabiskan limit harian (naikkan limit via admin atau buat akun demo baru), workspace demo dalam keadaan bersih bila ingin alur seed, dan `DEEPSEEK_API_KEY` aktif bila ingin mode LLM.
- Setelah demo publik: rotasi password akun demo/admin.
