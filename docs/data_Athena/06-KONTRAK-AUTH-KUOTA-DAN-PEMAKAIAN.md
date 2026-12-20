# 06 — Kontrak Auth, Kuota, dan Pemakaian

Dokumen ini mengatur identitas (Supabase Auth), profil, limit per akun, penegakan kuota di route agen, dan akuntansi token. Kuota bersifat **per akun**, bukan per workspace (MVP satu akun = satu workspace).

---

## 1. Identitas & sesi

### 1.1 Tabel

- `profiles (id = auth.users.id, email, role 'user'|'admin', created_at, updated_at)`
- `user_limits (user_id PK, daily_tokens, monthly_tokens, daily_runs, max_output_tokens, is_active, updated_by, updated_at)`
- `usage_daily (user_id, day date WIB, tokens_in, tokens_out, runs, updated_at; PK (user_id, day))`
- `limit_audit_log (id, user_id, changed_by, before_value jsonb, after_value jsonb, reason, created_at)`

Definisi DDL: [03-SKEMA-DATABASE.md](./03-SKEMA-DATABASE.md) §3.1.

### 1.2 Sesi

- Library: `@supabase/supabase-js` + `@supabase/ssr` (server client berbasis cookie).
- `getSessionUser()` memanggil `supabase.auth.getUser()` (verifikasi ke server Auth) lalu membaca `profiles`; tidak memakai `getSession()` saja sebagai bukti identitas.
- Middleware/proxy me-refresh cookie pada request; route handler/server action tetap memverifikasi user sendiri (jangan hanya mengandalkan middleware).
- Kolom `profiles.role` adalah sumber kebenaran peran; **bukan** `user_metadata.role` dari JWT (bisa basi/dimanipulasi klien). `app_metadata` boleh dicek sebagai tambahan, bukan pengganti.
- Signup publik dimatikan untuk MVP; akun dibuat lewat seed/admin Supabase.

### 1.3 Provisioning akun

Akun baru (dibuat lewat Supabase Admin API) harus memiliki baris-baris ini; dibuat idempotent oleh `provisionAccount({ userId, email, role })` dalam **satu transaksi**:

1. `INSERT INTO profiles (id, email, role) VALUES (...) ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email` (role tidak ditimpa untuk akun yang sudah ada, kecuali dipanggil eksplisit oleh seed).
2. `INSERT INTO user_limits (user_id) VALUES (userId) ON CONFLICT (user_id) DO NOTHING` → default: `daily_tokens = 20000`, `monthly_tokens = 200000`, `daily_runs = 50`, `max_output_tokens = 320`, `is_active = true`.
3. `INSERT INTO workspaces (owner_id, name) VALUES (userId, 'Workspace Saya') ON CONFLICT (owner_id) DO NOTHING RETURNING id` (atau SELECT existing).
4. `INSERT INTO fee_rules (workspace_id) VALUES (...) ON CONFLICT (workspace_id) DO NOTHING` → default `Marketplace Default`, 8%, 0.
5. `INSERT INTO canvases (workspace_id, name, template_id) VALUES (..., 'Utama', 'ringkasan_eksekutif') ON CONFLICT (workspace_id) DO NOTHING`.

Seed akun (`main/scripts/seed-accounts.ts`):
- Membuat/menemukan user via `supabase.auth.admin.createUser({ email, password, email_confirm: true })` (atau listUsers untuk mencari existing), lalu memanggil `provisionAccount`.
- Kredensial dari env: `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_DEMO_EMAIL`, `SEED_DEMO_PASSWORD`. Tidak ada password default di kode/dokumen/repo.
- Untuk demo, `seedDemo` workspace dijalankan terpisah (Tahap 3) atau lewat tombol aksi `seed_demo`.
- Script idempotent: menjalankan ulang tidak menggandakan workspace/limit, tidak mereset password user existing kecuali disengaja.

### 1.4 Otorisasi admin

- `requireAdmin()`: `getSessionUser()` → query `profiles.role` → harus `'admin'`, selain itu `404` (halaman) / `403` (action).
- Role tidak dapat diubah dari UI admin; perubahan role hanya lewat SQL/seed darurat.
- Admin tidak mendapat akses ke isi workspace/business data user; hanya `profiles`, `user_limits`, `usage_daily`, `limit_audit_log`.

---

## 2. Semantik limit

| Limit | Arti | Satuan | Nilai 0 berarti | Efek saat habis |
|---|---|---|---|---|
| `daily_tokens` | Total token LLM (input + output) maksimum per hari WIB | token | tidak boleh ada panggilan LLM | `DAILY_TOKEN_LIMIT` |
| `monthly_tokens` | Total token LLM (input + output) maksimum per bulan kalender WIB | token | tidak boleh ada panggilan LLM | `MONTHLY_TOKEN_LIMIT` |
| `daily_runs` | Jumlah run agen (message + resume) maksimum per hari WIB | run | tidak boleh ada run | `DAILY_RUN_LIMIT` |
| `max_output_tokens` | Batas atas token output untuk **satu** panggilan LLM | token | — (check DB 16–4096) | `maxTokens` model dibatasi ke nilai ini / sisa kuota |
| `is_active` | Status akun untuk operasi agen/tulis | boolean | — | `ACCOUNT_INACTIVE` (403) |

Aturan:
- Kuota token menghitung **`tokens_in + tokens_out`** (bukan hanya output).
- `max_output_tokens` adalah plafon per panggilan; bila sisa kuota lebih kecil, output efektif diturunkan (lihat §4) — tidak pernah melebihi plafon.
- Limit dapat diubah admin kapan saja; perubahan berlaku pada panggilan/run **berikutnya** (setiap reserve membaca limit terbaru).
- Menurunkan limit di bawah pemakaian saat ini tidak menghapus pemakaian; `remaining = 0`; panggilan berikutnya ditolak.
- `usage_daily` bersifat monotonik naik per hari (kecuali koreksi reserve saat panggilan gagal, yang mengurangi kembali reservasi yang belum terpakai; hasil akhir tidak negatif dan tidak pernah lebih kecil dari pemakaian aktual).
- Tidak ada kompensasi/refund otomatis untuk run yang gagal setelah LLM terpanggil; token yang benar-benar terpakai tetap dicatat.
- Mode `mock` (tanpa `DEEPSEEK_API_KEY`) tidak memanggil LLM → tidak memakai token, tetapi tetap menambah `runs` dan tunduk pada `daily_runs`, `is_active`.

### Tanggal & bulan WIB

```ts
// lib/time.ts
export function jakartaDay(now = new Date()): string {
  // "en-CA" → YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);
}
export function jakartaMonthStart(day: string): string {
  return `${day.slice(0, 8)}01`; // day = YYYY-MM-DD
}
export function jakartaMonth(day: string): string {
  return day.slice(0, 7); // YYYY-MM
}
```

- Contoh: `2026-12-19T16:59:59Z` → `2026-12-19` WIB; `2026-12-19T17:00:00Z` → `2026-12-20` WIB.
- Bulanan = `SUM(...) WHERE user_id = $1 AND day >= $monthStart AND day <= $today` (maks 31 baris, index PK `(user_id, day)`).
- Test wajib memakai fake timer di batas 17:00 UTC dan pergantian bulan.

---

## 3. Alur penegakan kuota pada run agen

Berlaku untuk `POST /api/agent`, `POST /api/agent/stream`, baik mode `message` maupun `resume`. Semua pemeriksaan sebelum stream dimulai menghasilkan HTTP JSON error (§04); pemeriksaan di dalam stream menghasilkan event SSE.

### 3.1 Sebelum run dimulai (pre-flight)

```text
1. requireUser() & resolveWorkspace(user)                        → 401/404
2. Baca profil + user_limits dalam satu transaksi singkat
   - profil/limit tidak ada → provisionAccount lalu baca ulang
   - is_active = false → 403 ACCOUNT_INACTIVE
3. Validasi kepemilikan thread/action (resume)                   → 404
4. Cek thread interrupted bila mode resume                       → 409 THREAD_NOT_INTERRUPTED
5. Pre-flight token (advisory, tanpa menulis):
   - day = jakartaDay(); monthStart = jakartaMonthStart(day)
   - usedToday, usedMonth dari usage_daily
   - remaining = min(daily_tokens - usedToday, monthly_tokens - usedMonth)
   - bila daily_tokens == 0 atau monthly_tokens == 0 atau remaining <= 0
        → 429 DAILY_TOKEN_LIMIT / MONTHLY_TOKEN_LIMIT (tanpa menambah runs)
6. Increment runs atomik (menambah runs=1 bila runs_today < daily_runs):
   INSERT INTO usage_daily (user_id, day, runs, tokens_in, tokens_out, updated_at)
   VALUES ($userId, $day, 1, 0, 0, now())
   ON CONFLICT (user_id, day) DO UPDATE
     SET runs = usage_daily.runs + 1, updated_at = now()
     WHERE usage_daily.runs < $dailyRuns
   RETURNING runs;
   - daily_runs == 0 atau tidak ada row → 429 DAILY_RUN_LIMIT
7. Mulai agent_runs (status 'running') — unique partial per thread → 409 RUN_IN_PROGRESS
8. Mode LLM? (ada DEEPSEEK_API_KEY): lanjut stream; mode mock: langsung jalankan graph.
```

Catatan:
- Langkah 5 hanya penyaring awal agar kasus jelas habis tidak membuang jatah run; batas sebenarnya ditegakkan atomik di reserve (langkah 4.1). Balapan dua request pada sisa tipis diselesaikan oleh reserve: yang kalah mendapat error (SSE `QUOTA_EXCEEDED` bila stream sudah mulai, atau 429 bila bisa dideteksi di pre-flight).
- `runs` bertambah untuk setiap `agent_runs` yang dibuat (termasuk resume dan run yang gagal di tengah karena error LLM). Run yang ditolak sebelum `agent_runs` dibuat (401/403/404/409/429 pre-flight) tidak menambah run.
- `agent_runs` diselesaikan di `finally`: `completed`/`interrupted`/`failed`/`quota_exceeded`/`cancelled`, plus `tokens_in`, `tokens_out`, `finished_at`, `error_code`, `error_message`.

### 3.2 Sebelum setiap panggilan LLM (otoritatif, atomik)

Dijalankan di `agentNode` sebelum `model.invoke`, di luar transaksi lock workspace, dalam transaksi pendek dengan **advisory lock per user**:

```sql
-- Transaksi pendek #1: reserve
SELECT pg_advisory_xact_lock(hashtextextended($userId::text || ':quota', 0));

-- baca user_limits (lagi, karena admin bisa mengubah kapan saja)
SELECT daily_tokens, monthly_tokens, max_output_tokens, is_active
FROM user_limits WHERE user_id = $userId;

-- hitung pemakaian (pakai $day & $monthStart hasil jakartaDay)
SELECT
  coalesce(sum(case when day = $day then tokens_in + tokens_out else 0 end), 0) AS used_today,
  coalesce(sum(case when day >= $monthStart then tokens_in + tokens_out else 0 end), 0) AS used_month
FROM usage_daily WHERE user_id = $userId;
```

Perhitungan di aplikasi (semua integer):

```text
bila is_active=false → gagal ACCOUNT_INACTIVE

remainingToday = daily_tokens - usedToday
remainingMonth = monthly_tokens - usedMonth
remaining = min(remainingToday, remainingMonth)
bila remainingToday <= 0 → DAILY_TOKEN_LIMIT
bila remainingMonth <= 0 → MONTHLY_TOKEN_LIMIT

// Estimasi input dari pesan yang akan dikirim (system prompt + konteks + riwayat + tools):
inputEstimate   = ceil(total_chars / 3) + 32       // konservatif, karakter→token
reserveOutput   = min(max_output_tokens, remaining - inputEstimate)

bila reserveOutput < 16 → QUOTA_EXCEEDED (tidak ada ruang cukup untuk panggilan bermakna)

reserveTotal = inputEstimate + reserveOutput
// Tambahkan reservasi ke usage_daily (atomic di bawah advisory lock):
INSERT INTO usage_daily (user_id, day, tokens_in, tokens_out, updated_at)
VALUES ($userId, $day, $inputEstimate, $reserveOutput, now())
ON CONFLICT (user_id, day) DO UPDATE
  SET tokens_in  = usage_daily.tokens_in  + EXCLUDED.tokens_in,
      tokens_out = usage_daily.tokens_out + EXCLUDED.tokens_out,
      updated_at = now();

COMMIT;   // lock advisory dilepas; panggil LLM DI LUAR transaksi
```

- `reserveOutput` dikirim sebagai `maxTokens` ke `createAgentModel({ maxOutputTokens: reserveOutput })` untuk panggilan itu.
- Estimasi `inputEstimate` bisa lebih besar/kecil dari aktual; selisih dikoreksi setelah panggilan (di bawah). Penolakan bisa terjadi lebih awal dari seharusnya (konservatif) — itu disengaja.
- Mengapa reservasi ditulis langsung, bukan hanya dicek: dua instance Vercel yang memanggil LLM bersamaan harus saling melihat pemakaian. Dengan menulis reservasi di transaksi pendek, panggilan kedua melihat sisa yang sudah berkurang.
- Jika `pg_advisory_xact_lock` dipakai, transaksi harus benar-benar pendek (hanya baca + upsert, tanpa network). Timeout statement wajar (mis. 5 dtk).

### 3.3 Setelah panggilan LLM (rekonsiliasi)

```sql
-- Transaksi pendek #2: reconcile
INSERT INTO usage_daily (user_id, day, tokens_in, tokens_out, updated_at)
VALUES ($userId, $day, $deltaIn, $deltaOut, now())
ON CONFLICT (user_id, day) DO UPDATE
  SET tokens_in  = greatest(0, usage_daily.tokens_in  + EXCLUDED.tokens_in),
      tokens_out = greatest(0, usage_daily.tokens_out + EXCLUDED.tokens_out),
      updated_at = now();
```

Nilai:
- Respons LLM memiliki `usage_metadata: { input_tokens, output_tokens }` (LangChain `AIMessage`).
- `deltaIn = actualInput - inputEstimate`, `deltaOut = actualOutput - reserveOutput`.
  - Karena reservasi sudah menambah `inputEstimate` dan `reserveOutput`, hasil akhir = `actualInput` dan `actualOutput` untuk panggilan ini.
  - `actualOutput ≤ reserveOutput` (karena `maxTokens`), `actualInput` bisa lebih besar dari estimasi; `greatest(0, ...)` hanya pengaman terhadap anomali, bukan kebijakan.
- Bila provider tidak mengembalikan `usage_metadata` (mis. error parsing atau field kosong):
  - `actualInput = inputEstimate` (tidak ada perubahan delta input);
  - `actualOutput = ceil(teks_hasil.length / 3)` dihitung dari content respons; bila tidak ada teks → 0. Catat `usage_source = "estimated"` di log.
- Bila panggilan LLM gagal/timeout sebelum mengembalikan usage: **release** reservasi:
  - `deltaIn = -inputEstimate`, `deltaOut = -reserveOutput` (kembalikan ke pemakaian sebelumnya; `greatest(0, ...)` pengaman).
  - Retry (bila ada) melakukan reserve baru.
- Bila proses mati setelah reserve sebelum reconcile: reservasi tetap tercatat (konservatif; kuota user sedikit terpotong sampai hari berganti). Ini disengaja (fail-closed) dan dicatat sebagai risiko di 12. Tidak ada job pembersih di MVP.
- Perbarui juga `agent_runs.tokens_in/tokens_out` (akumulasi aktual) dan `run_total` untuk `usage_updated`.

**Deadlock/ordering:** reserve memakai advisory lock user; reconcile/release tidak butuh advisory lock (single UPDATE atomik per baris `(user_id, day)`). Tidak ada lock workspace yang dipegang saat reserve/reconcile.

### 3.4 Error & penghentian

| Situasi | Respons |
|---|---|
| `is_active=false` sebelum stream | HTTP `403 { code:"ACCOUNT_INACTIVE" }` |
| `daily_runs` habis sebelum stream | HTTP `429 { code:"DAILY_RUN_LIMIT" }` |
| `daily_tokens`/`monthly_tokens` sudah habis saat pre-flight | HTTP `429 { code:"DAILY_TOKEN_LIMIT"\|"MONTHLY_TOKEN_LIMIT" }` |
| `remaining` tidak cukup (< `inputEstimate + 16`) saat reserve pertama | Jika belum stream: HTTP `429`; jika sudah stream: SSE `error QUOTA_EXCEEDED` + `run_completed(failed)` |
| Reserve gagal di tengah loop tool (setelah beberapa LLM call) | SSE `error QUOTA_EXCEEDED` + `run_completed(failed, error_code:"QUOTA_EXCEEDED")`; agent_runs status `quota_exceeded` |
| DB error/timeout saat reserve/reconcile | Jangan panggil LLM (fail-closed). Belum stream → `503 DB_UNAVAILABLE`; sudah stream → SSE `error DB_UNAVAILABLE` + `run_completed(failed)` |
| LLM error/timeout setelah retry terbatas (mis. 1 retry, timeout 60 dtk/panggilan) | Release reservasi panggilan yang gagal; SSE `error AGENT_RUN_ERROR` + `run_completed(failed)` |

- Retry LLM: maksimal 1 kali untuk error jaringan/5xx/timeout; retry tidak dilakukan untuk 4xx (kecuali 429 provider dengan backoff singkat), dan setiap percobaan wajib reserve baru.
- Timeout panggilan: `AbortSignal.timeout(60_000)` (atau opsi timeout LangChain) — nilai final di `model.ts`, dicatat di 10.

---

## 4. Event `usage_updated`

Setelah reconcile sukses untuk setiap panggilan LLM, graph mengirim melalui `emitAgentEvent` (lihat [04 §4](./04-KONTRAK-API-DAN-ERROR.md)):

```json
{
  "event": "usage_updated",
  "data": {
    "run_id": "uuid",
    "call": { "input_tokens": 1200, "output_tokens": 180, "total_tokens": 1380 },
    "run_total": { "input_tokens": 2400, "output_tokens": 320, "total_tokens": 2720 },
    "quota": {
      "daily_tokens_used": 5200,
      "daily_tokens_limit": 20000,
      "monthly_tokens_used": 18500,
      "monthly_tokens_limit": 200000,
      "remaining_daily_tokens": 14800,
      "remaining_monthly_tokens": 181500
    }
  }
}
```

- `quota` dihitung setelah reconcile berada di transaksi/query ringan yang sama; bila query gagal, kirim `call`/`run_total` dengan `quota: null` (jangan menggagalkan run hanya karena gagal menghitung sisa tampilan).
- `run_completed.usage` = `run_total`.

---

## 5. Perubahan limit oleh admin (kontrak untuk 09)

`updateLimits({ targetUserId, changedBy, patch, reason })` — satu transaksi:
1. `SELECT ... FROM user_limits WHERE user_id = $target FOR UPDATE`; bila tidak ada → 404.
2. Hitung `before = { daily_tokens, monthly_tokens, daily_runs, max_output_tokens, is_active }`; terapkan `patch` tervalidasi; set `updated_by = changedBy`, `updated_at = now()`.
3. Insert `limit_audit_log { user_id, changed_by, before_value: before, after_value: after, reason }` (tidak ada update/delete — trigger).
4. Commit. Tidak ada cache limit di proses yang perlu diinvalidasi (setiap reserve membaca DB). Bila objek limit di-cache per request, cache hanya berlaku untuk request berjalan.

Validasi patch (Zod):
- `daily_tokens`, `monthly_tokens`: integer 0..1.000.000.000
- `daily_runs`: integer 0..1.000.000
- `max_output_tokens`: integer 16..4096
- `is_active`: boolean
- `reason`: string opsional maks 300 karakter (disarankan diisi; tidak wajib)

Larangan: admin tidak boleh menonaktifkan akunnya sendiri (`is_active=false` untuk `changedBy` → 400 `VALIDATION_ERROR`).

---

## 6. Query ringkasan pemakaian

```sql
-- GET /api/me/usage (satu query agregat)
SELECT
  coalesce(sum(tokens_in), 0)  AS tokens_in_month,
  coalesce(sum(tokens_out), 0) AS tokens_out_month,
  coalesce(sum(runs), 0)       AS runs_month,
  coalesce(sum(tokens_in)  FILTER (WHERE day = $today), 0) AS tokens_in_today,
  coalesce(sum(tokens_out) FILTER (WHERE day = $today), 0) AS tokens_out_today,
  coalesce(sum(runs)       FILTER (WHERE day = $today), 0) AS runs_today
FROM usage_daily
WHERE user_id = $userId AND day >= $monthStart AND day <= $today;
```

- `monthStart` dari `jakartaMonthStart(day)`; `day` dari `jakartaDay()`.
- `remaining_* = max(0, limit - used)`.
- Semua angka dikembalikan sebagai integer JSON; tidak ada detail per panggilan yang diekspos.

---

## 7. Test wajib

1. **Kuota run:** `daily_runs = 2`; run ke-3 di hari yang sama → `429 DAILY_RUN_LIMIT`; keesokan hari (fake timer) bisa lagi.
2. **Kuota token harian:** `daily_tokens = 500` dengan model palsu yang melaporkan usage; panggilan ditolak setelah used mencapai batas; error `DAILY_TOKEN_LIMIT`/`QUOTA_EXCEEDED` sesuai posisi.
3. **Kuota bulanan:** sisa harian cukup tetapi bulanan habis → `MONTHLY_TOKEN_LIMIT` (prioritas pesan: jika keduanya ≤ 0, laporkan yang mencapai 0 lebih dulu; definisikan di test: cek harian dulu, lalu bulanan).
4. **Reservasi konkuren:** sisa kuota hanya cukup untuk 1 panggilan; 2 reserve paralel → 1 sukses, 1 gagal; `usage_daily` tidak negatif.
5. **Reconcile:** estimasi input 1000, aktual 700; reserveOutput 320, aktual 200 → total akhir bertambah 900 (bukan 1320).
6. **Release:** panggilan LLM throw → pemakaian kembali seperti sebelum reserve.
7. **Batas WIB & bulan:** 16:59:59Z vs 17:00:00Z; 31 Des 16:59Z vs 17:00Z (tahun/bulan baru).
8. **Mock mode:** `runs` bertambah, token 0, tanpa event `usage_updated`.
9. **Admin update:** limit baru berlaku pada reserve berikutnya; audit before/after benar; trigger menolak UPDATE/DELETE audit.
10. **Fail-closed:** DB putus saat reserve → LLM tidak dipanggil; error sesuai posisi stream.
11. **Tidak ada kebocoran:** `max_output_tokens` efektif ≤ limit; `reserveOutput < 16` tidak memanggil LLM.
