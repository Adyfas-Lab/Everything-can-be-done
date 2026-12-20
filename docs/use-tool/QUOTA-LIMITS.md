# QUOTA & LIMITS — Athena

| Field | Isi |
|---|---|
| Status | **Sudah berjalan di kode** (skema, pre-flight, reservasi token, rekonsiliasi, admin override, `/api/me/usage`); dokumen ini menetapkan kontrak final |
| Kode acuan | `main/lib/quota/index.ts`, `main/lib/db/repositories/usage.ts`, `main/lib/db/repositories/limits.ts`, `main/lib/db/services/admin.ts`, `main/lib/db/schema/quota.ts`, `main/lib/time.ts`, `main/lib/agent/graph.ts` |
| Dokumen terkait | `USER-MANAGEMENT.md`, `ADMIN-DASHBOARD.md`, `API-CONTRACT.md`, `SECURITY.md`, `DATA-MODEL.md` |

> **Prinsip:** kuota adalah pagar keamanan biaya LLM dan penyalahgunaan layanan. Semua pengecekan terjadi **sebelum** pekerjaan mahal (panggilan model) dan **di server**. Fail-closed: jika database tidak bisa dihubungi saat cek kuota, permintaan ditolak, bukan dilewatkan.

---

## 1. Dimensi Kuota

| Dimensi | Kolom | Default | Satuan | Cakupan reset |
|---|---|---|---|---|
| Token harian | `daily_tokens` | `20000` | token | Hari kalender WIB (00:00 WIB) |
| Token bulanan | `monthly_tokens` | `200000` | token | Bulan kalender WIB (tanggal 1, 00:00 WIB) |
| Run harian | `daily_runs` | `50` | run agen | Hari kalender WIB |
| Maks output per panggilan | `max_output_tokens` | `320` | token | Per panggilan model (tidak reset) |
| Status akun | `is_active` | `true` | boolean | Diubah admin |

Aturan nilai:

- `daily_tokens`, `monthly_tokens`: bilangan bulat `0..1.000.000.000`. Nilai `0` **memblokir** pemakaian.
- `daily_runs`: bilangan bulat `0..1.000.000`. Nilai `0` memblokir semua run.
- `max_output_tokens`: bilangan bulat `16..4096` (batas bawah 16 menjamin reservasi output minimal).
- Nilai negatif, desimal, kosong, atau di luar rentang ditolak validasi form/admin (`VALIDATION_ERROR`) dan oleh constraint DB.
- Semua batas dihitung dalam **WIB (Asia/Jakarta, UTC+7)** memakai `lib/time.ts` (`jakartaDay`, `jakartaMonth`, `jakartaMonthStart`). Pergantian hari terjadi pukul `17:00:00Z` (00:00 WIB). Pergantian bulan terjadi pada tanggal 1 00:00 WIB.

---

## 2. Tabel & Data

### 2.1 `user_limits`
- Satu baris per pengguna (`user_id` PK → `profiles.id` cascade).
- Menyimpan lima nilai batas + `updated_by` → `profiles.id` (`set null`), `created_at`, `updated_at`.
- Dibuat saat provisioning dengan default; tidak pernah dihapus selama profil ada.

### 2.2 `usage_daily`
- PK `(user_id, day)` — satu baris per pengguna per hari WIB.
- Kolom: `tokens_in` (bigint), `tokens_out` (bigint), `runs` (int), `updated_at`.
- `tokens_in + tokens_out` = total token hari itu. Total bulanan = jumlah baris `day` pada bulan berjalan.
- Update bersifat atomik lewat `INSERT ... ON CONFLICT DO UPDATE` atau SQL `greatest(0, ...)` untuk rekonsiliasi.

### 2.3 `limit_audit_log`
- Immutable (trigger append-only menolak UPDATE/DELETE).
- Kolom: `user_id`, `changed_by`, `before_value`, `after_value` (JSON lima field limit), `reason` (opsional, maks 300), `created_at`.

---

## 3. Alur Enforcement

### 3.1 Pre-flight sebelum run (semua mode)

`preFlightCheckAndIncrementRun({ userId, isLlmMode, manager })` dipanggil oleh `POST /api/agent` dan `POST /api/agent/stream`, untuk **mode `message` maupun `resume`** (setiap resume tetap satu run):

1. Ambil `user_limits`. Jika tidak ada → `500 INTERNAL_ERROR` ("Konfigurasi limit pengguna tidak ditemukan").
2. `is_active = false` → `403 ACCOUNT_INACTIVE` ("Akun tidak aktif. Hubungi admin untuk mengaktifkan kembali.").
3. **Hanya mode LLM** (`DEEPSEEK_API_KEY` ada):
   - Hitung total token hari ini WIB dan bulan ini WIB.
   - `daily_tokens === 0` **atau** sisa harian `<= 0` → `429 DAILY_TOKEN_LIMIT`.
   - `monthly_tokens === 0` **atau** sisa bulanan `<= 0` → `429 MONTHLY_TOKEN_LIMIT`.
   - Urutan pengecekan: harian lebih dulu, lalu bulanan.
4. Naikkan run harian secara atomik (`incrementRun`):
   - `INSERT ... ON CONFLICT DO UPDATE SET runs = runs + 1` dengan `WHERE usage_daily.runs < daily_runs`.
   - Jika `daily_runs <= 0` atau baris tidak ter-update → `429 DAILY_RUN_LIMIT`.
   - Mengembalikan `{ day, runs }`.
5. Error koneksi DB → `503 DB_UNAVAILABLE` (fail-closed).

**Mode mock / non-LLM** (`hasLlmCredentials() === false`):
- Tetap cek `is_active` dan tetap menaikkan `daily_runs`.
- **Tidak** memeriksa/mengurangi token (tidak ada panggilan model); limit token tidak menghalangi mode mock.

### 3.2 Reservasi token sebelum panggilan model

Di dalam `invokeWithQuota` (`lib/agent/graph.ts`), setiap panggilan model melakukan `reserveLlmCall({ userId, inputChars })`:

1. Buka transaksi dan ambil `pg_advisory_xact_lock(hashtextextended(userId || ':quota', 0))` — menserialkan reservasi konkuren per pengguna lintas instance serverless.
2. Baca `user_limits`; jika tidak ada → `500 INTERNAL_ERROR`.
3. Hitung pemakaian hari ini dan bulan ini dari `usage_daily`.
4. Evaluasi (`evaluateReserve`):
   - `is_active = false` → `403 ACCOUNT_INACTIVE`.
   - Harian habis/nol → `429 DAILY_TOKEN_LIMIT`; bulanan habis/nol → `429 MONTHLY_TOKEN_LIMIT`.
   - `remaining = min(remainingToday, remainingMonth)`.
   - `inputEstimate = ceil(max(0, inputChars) / 3) + 32`.
   - `reserveOutput = min(max_output_tokens, remaining - inputEstimate)`.
   - Jika `reserveOutput < 16` → `429 QUOTA_EXCEEDED` ("Sisa kuota token tidak cukup untuk panggilan model berikutnya.").
5. Tambahkan `inputEstimate` ke `tokens_in` dan `reserveOutput` ke `tokens_out` di `usage_daily` (upsert).
6. Model dipanggil dengan `maxOutputTokens = reserveOutput` sehingga output tidak bisa melampaui cadangan.

### 3.3 Rekonsiliasi setelah panggilan model

- Token aktual diambil dari `response.usage_metadata` (`input_tokens`, `output_tokens`). Jika metadata tidak ada: input = `inputEstimate`, output = `ceil(replyText.length / 3)`.
- `reconcileLlmUsage`:
  - `deltaIn = round(actualInput - inputEstimate)`, `deltaOut = round(actualOutput - reserveOutput)`.
  - `tokens_in = greatest(0, tokens_in + deltaIn)`, `tokens_out = greatest(0, tokens_out + deltaOut)`.
  - Mengembalikan total harian & bulanan terbaru untuk snapshot kuota.
- `addRunUsageTokens` menambahkan token aktual ke `agent_runs` (observabilitas run).
- Event SSE `usage_updated`: `{ run_id, call, run_total, quota }`; `quota` = `QuotaSnapshot` (`daily_tokens_used/limit`, `monthly_tokens_used/limit`, `remaining_*`) atau `null` bila rekonsiliasi gagal (panggilan model tetap sukses).

### 3.4 Pelepasan reservasi saat panggilan gagal

- Jika panggilan model gagal (error jaringan/5xx/429 atau exception), `releaseReservation` mengurangi kembali `inputEstimate` dan `reserveOutput` dengan `greatest(0, ...)`.
- Retry maksimal 2 percobaan untuk error yang dianggap retryable (status ≥500, 429, timeout/network). Setiap percobaan melakukan reservasi baru; percobaan gagal melepas reservasinya.
- Jika pelepasan gagal, reservasi tetap tertahan (fail-closed, tidak ada over-use).

---

## 4. Error Kuota

| Kode | HTTP | Kapan | Pesan acuan |
|---|---|---|---|
| `ACCOUNT_INACTIVE` | 403 | `is_active = false` saat pre-flight/reservasi | "Akun tidak aktif. Hubungi admin untuk mengaktifkan kembali." |
| `DAILY_RUN_LIMIT` | 429 | Run harian mencapai `daily_runs` (atau `daily_runs = 0`) | "Batas run agen harian tercapai. Coba lagi besok (WIB) atau hubungi admin." |
| `DAILY_TOKEN_LIMIT` | 429 | Sisa token harian habis / `daily_tokens = 0` | "Kuota token harian habis. Coba lagi besok (WIB) atau hubungi admin." |
| `MONTHLY_TOKEN_LIMIT` | 429 | Sisa token bulanan habis / `monthly_tokens = 0` | "Kuota token bulanan habis. Coba lagi bulan depan (WIB) atau hubungi admin." |
| `QUOTA_EXCEEDED` | 429 | `reserveOutput < 16` (sisa tidak cukup untuk 1 panggilan) | "Sisa kuota token tidak cukup untuk panggilan model berikutnya." |
| `DB_UNAVAILABLE` | 503 | DB gagal saat cek kuota/reservasi | "Layanan kuota sedang tidak tersedia..." / "Layanan database sedang tidak tersedia..." |

Perilaku per jalur:

- **Pre-flight gagal** (sebelum stream/response dimulai):
  - `POST /api/agent` → HTTP JSON error envelope `{ error, code }` dengan status di atas.
  - `POST /api/agent/stream` → HTTP JSON error envelope (bukan SSE), karena stream belum dibuka.
- **Reservasi gagal di tengah stream** (`QUOTA_EXCEEDED` dan sejenisnya): stream sudah berjalan; mengirim event `error { kode, pesan }`, lalu `run_completed { status: "failed", error_code }`, dan `agent_runs.status = "quota_exceeded"` bila errornya `QuotaError`.
- `daily_runs` sudah terlanjur bertambah walau reservasi token kemudian gagal; run dianggap terpakai karena agen sudah mulai memproses. Ini disengaja agar tidak ada loop gratis.

---

## 5. API Pemakaian Pengguna

`GET /api/me/usage` (auth required) mengembalikan:

```json
{
  "profile": { "id": "uuid", "email": "...", "role": "user" },
  "workspaceId": "uuid",
  "limits": {
    "daily_tokens": 20000,
    "monthly_tokens": 200000,
    "daily_runs": 50,
    "max_output_tokens": 320,
    "is_active": true
  },
  "usage": {
    "day": "2026-12-20",
    "month": "2026-12",
    "daily": { "tokens_in": 0, "tokens_out": 0, "total_tokens": 0, "runs": 0 },
    "monthly": { "tokens_in": 0, "tokens_out": 0, "total_tokens": 0, "runs": 0 }
  },
  "remaining": {
    "daily_tokens": 20000,
    "monthly_tokens": 200000,
    "daily_runs": 50
  }
}
```

- `remaining.* = max(0, limit - used)`.
- Pemakaian dihitung dari `usage_daily`: `daily` = baris hari ini WIB; `monthly` = jumlah baris tanggal 1 s.d. hari ini WIB.
- Endpoint ini hanya membaca data milik user yang login; tidak pernah mengembalikan data pengguna lain.
- Pengguna nonaktif tetap boleh membaca `/api/me/usage` dan `GET /api/workspace` untuk melihat status, tetapi semua POST/agen ditolak `ACCOUNT_INACTIVE`.
- Target UI: tampilkan sisa token harian/bulanan, run terpakai, status aktif di panel akun/sidebar; sumber data tunggal adalah endpoint ini (bukan hitung di klien).

---

## 6. Admin Override

Aksi: `/admin/users/[userId]` → form `LimitEditForm` → server action `updateUserLimitsAction` → `applyAdminLimitUpdate`. Alternatif pemrograman: `updateLimits` di `lib/db/repositories/limits.ts` (dipakai test/script).

Aturan:

1. Hanya admin (`getAdminContext`, role dari `profiles.role`); selain admin ditolak (server action `FORBIDDEN`/`UNAUTHENTICATED`).
2. Form memvalidasi: `userId` UUID, `daily_tokens` 0..1e9, `monthly_tokens` 0..1e9, `daily_runs` 0..1e6, `max_output_tokens` 16..4096, `is_active` `"true"`/`"false"`, `reason` maks 300 (trim). String kosong/negatif/desimal ditolak dengan pesan per field.
3. **Admin tidak boleh menonaktifkan akunnya sendiri** — ditolak `SELF_DEACTIVATE` di service/form (dan `VALIDATION_ERROR` di repository `validateAdminLimitUpdate`). Checkbox nonaktif untuk diri sendiri juga di-disable di UI.
4. Transaksi:
   - `SELECT ... FOR UPDATE` baris `user_limits` target; tidak ada → `NOT_FOUND` ("Data limit akun tidak ditemukan.").
   - Bandingkan `before` vs `after`; jika sama persis → no-op (`ok: true, noOp: true, message: "Tidak ada perubahan."`), **tidak menulis audit**.
   - Update `user_limits` (termasuk `updated_by`, `updated_at`).
   - Insert `limit_audit_log` (`before_value`, `after_value`, `reason` null bila kosong).
5. Perubahan berlaku **segera** pada panggilan model/run berikutnya (tidak perlu logout/login).
6. Menurunkan limit di bawah pemakaian saat ini tidak menghapus pemakaian; ia hanya membuat sisa `0` dan memblokir run/panggilan berikutnya sampai reset atau limit dinaikkan.
7. Mengaktifkan kembali akun (`is_active: true`) langsung membuka akses; tidak ada data yang hilang saat nonaktif.
8. Audit log immutable; riwayat tampil di detail user (50 terbaru).

---

## 7. Contoh Skenario

| Skenario | Kondisi | Hasil |
|---|---|---|
| Akun baru | default 20000/200000/50/320, aktif | Run pertama sukses; reservasi ~`ceil(chars/3)+32` in + maks 320 out; setelah panggilan token dikoreksi ke aktual |
| `daily_tokens = 100`, prompt panjang | `inputEstimate` 120 | `reserveOutput = min(320, 100-120) = -20 < 16` → `429 QUOTA_EXCEEDED` |
| `daily_tokens = 200`, `max_output_tokens = 320`, `inputEstimate = 132` | sisa 200 | `reserveOutput = min(320, 68) = 68`; model dipanggil dengan maks 68 token output |
| Dua request paralel, sisa hanya cukup 1 panggilan | advisory lock | Satu sukses, satu `QUOTA_EXCEEDED`; total tidak over |
| `daily_runs = 2`, 2 run sukses | hari yang sama | Run ke-3 → `429 DAILY_RUN_LIMIT`; besok 00:00 WIB (17:00Z) kembali boleh |
| Panggilan model error 500 | reservasi lalu retry | Reservasi dilepas; retry melakukan reservasi baru; token aktual tidak bertambah karena gagal |
| Akun dinonaktifkan admin | `is_active=false` | `POST /api/agent*`, `POST /api/files`, `POST /api/workspace` → `403 ACCOUNT_INACTIVE` |
| Mock mode | `DEEPSEEK_API_KEY` kosong, `daily_tokens=0` | Pre-flight lolos cek token (non-LLM), run tetap dihitung |
| DB down saat pre-flight | koneksi gagal | `503 DB_UNAVAILABLE` (fail-closed) |

---

## 8. Pengujian Wajib

Test yang sudah ada (`main/lib/__tests__/quota.test.ts`) mencakup:

1. Reset `daily_runs` di batas hari WIB.
2. `DAILY_TOKEN_LIMIT`.
3. `MONTHLY_TOKEN_LIMIT` + urutan harian sebelum bulanan.
4. Hanya satu reservasi sukses saat dua panggilan konkuren dengan sisa terbatas.
5. Rekonsiliasi delta (`1000→700 in`, `320→200 out` = 900).
6. Pelepasan reservasi saat panggilan gagal.
7. Pemisahan total bulanan di batas bulan WIB.
8. Mode mock menaikkan run tanpa token.
9. Perubahan limit admin langsung berlaku + larangan self-deactivation.
10. Fail-closed `DB_UNAVAILABLE` saat DB error.
11. Cap `reserveOutput` dan penolakan `reserveOutput < 16`; snapshot `remaining` minimal 0.

Tambahan target (lihat `TESTING-QA.md`): test integrasi reservasi/rekonsiliasi terhadap Postgres nyata (advisory lock + upsert), test `/api/me/usage`, test admin form end-to-end, dan uji batas bulan/tahun kabisat.

---

## 9. Operasional & Catatan

- Tabel `usage_daily` tumbuh satu baris per pengguna per hari; retensi historis target 13 bulan (`DATA-MODEL.md`). Belum ada job pembersihan di kode saat ini.
- Jangan mengubah limit langsung lewat SQL tanpa alasan kuat; gunakan admin/`updateLimits` agar audit tercatat.
- `limit_audit_log` tidak bisa diubah/dihapus karena trigger; koreksi dilakukan dengan perubahan baru.
- `max_output_tokens` juga menjadi batas keluaran model (`createAgentModel`), sehingga limit admin memengaruhi biaya dan panjang jawaban agen.
- Jangan menambah jalur bypass pre-flight pada route agen baru; semua pemanggilan model wajib melalui `invokeWithQuota`.
