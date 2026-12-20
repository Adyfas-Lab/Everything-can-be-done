# 09 — Kontrak Dashboard Admin

Dashboard admin adalah satu-satunya UI pengelolaan kuota per akun. Ruang lingkupnya sempit: **melihat akun, limit, pemakaian agregat, dan riwayat perubahan limit; mengubah `user_limits`; serta mengaktifkan/menonaktifkan akun**. Admin **tidak** diberi akses ke isi workspace bisnis pengguna (produk, file, baris, dataset, kanvas, percakapan, audit bisnis).

---

## 1. Route & hak akses

| Route | Jenis | Fungsi |
|---|---|---|
| `/admin/users` | Server Component (dinamis) | Daftar akun + limit + pemakaian hari ini & bulan ini + status aktif |
| `/admin/users/[userId]` | Server Component (dinamis) | Detail satu akun: profil, limit, pemakaian 30 hari, riwayat `limit_audit_log`, form edit |
| `app/admin/layout.tsx` | Guard halaman | Cek admin untuk seluruh segmen `/admin/*` |

Guard:

```ts
// lib/auth/admin.ts (server-only)
export async function getAdminContext(): Promise<
  { ok: true; admin: { id: string; email: string } } |
  { ok: false; reason: "unauthenticated" | "not_admin" }
>
```

- `getAdminContext()`:
  1. `getSessionUser()` (`supabase.auth.getUser()`) → kosong = `unauthenticated`.
  2. Query `profiles.role` by `user.id` langsung ke DB (bukan `user_metadata.role` / JWT claim). Bukan `'admin'` = `not_admin`.
- **Halaman** (`layout.tsx`, dan ulang di tiap page agar aman saat prefetch/segment):
  - `unauthenticated` → `redirect("/login?next=/admin/users")` (halaman login ada di luar lingkup dokumen data; lihat 12).
  - `not_admin` → `notFound()` → **404** (tidak membocorkan keberadaan admin panel).
  - `userId` bukan UUID valid / tidak ada di `profiles` → `notFound()`.
- **Server action**: setiap action memanggil ulang `getAdminContext()` sendiri (jangan percaya halaman):
  - `unauthenticated` → `{ ok:false, code:"UNAUTHENTICATED", message:"Sesi tidak valid. Silakan masuk kembali." }` (UI menampilkan; HTTP action 401 semantics via state).
  - `not_admin` → `{ ok:false, code:"FORBIDDEN", message:"Akses ditolak." }`.
- Tidak ada route API `/api/admin/*` di MVP; semua baca lewat Server Component dan semua tulis lewat Server Action.
- Halaman admin dinamis karena membaca cookie sesi (`getSessionUser`); **tidak** boleh mengakses DB di module scope atau saat build (`cacheComponents: true`; jangan mengekspor `runtime`/`dynamic`). `npm run build` tanpa DB harus tetap sukses.
- Navigasi ke `/admin` (index) tidak dibuat; `/admin` → redirect/404. Cukup `/admin/users`.

---

## 2. Data yang boleh dibaca admin

Hanya tabel/kolom berikut (query service `lib/db/services/admin.ts`):

| Sumber | Kolom | Tujuan |
|---|---|---|
| `profiles` | `id`, `email`, `role`, `created_at`, `updated_at` | Identitas & peran (read-only) |
| `user_limits` | `user_id`, `daily_tokens`, `monthly_tokens`, `daily_runs`, `max_output_tokens`, `is_active`, `updated_by`, `updated_at` | Limit saat ini |
| `usage_daily` | agregat `tokens_in`, `tokens_out`, `runs` per hari / per periode | Pemakaian (agregat saja) |
| `limit_audit_log` | `id`, `user_id`, `changed_by`, `before_value`, `after_value`, `reason`, `created_at` + email `changed_by` | Riwayat perubahan limit |

Larangan keras:
- Query admin **tidak** boleh menyentuh `workspaces`, `products`, `files`, `file_mappings`, `sales_rows`, `income_rows`, `datasets`, `canvases`, `canvas_widgets`, `threads`, `pending_actions`, `approval_decisions`, `drafts`, `audit_logs`, `agent_runs`, `tool_traces`, `user_answers`.
- Tidak ada `workspace_id` yang dikirim ke UI admin. Tidak ada tautan "lihat workspace user".
- Penghitung agregat memakai `usage_daily` (sudah tidak memuat isi percakapan/berkas).
- Halaman admin tidak memakai Supabase client dengan JWT user untuk membaca tabel; seluruh query lewat Drizzle server (service role).

---

## 3. Halaman `/admin/users` — daftar akun

### 3.1 Query

```sql
-- Satu query halaman (parameter: $today DATE WIB, $monthStart DATE WIB)
SELECT
  p.id, p.email, p.role, p.created_at,
  l.daily_tokens, l.monthly_tokens, l.daily_runs, l.max_output_tokens,
  l.is_active, l.updated_at AS limits_updated_at,
  coalesce(u_day.tokens_in, 0)  AS today_tokens_in,
  coalesce(u_day.tokens_out, 0) AS today_tokens_out,
  coalesce(u_day.runs, 0)       AS today_runs,
  coalesce(u_month.tokens_in, 0)  AS month_tokens_in,
  coalesce(u_month.tokens_out, 0) AS month_tokens_out,
  coalesce(u_month.runs, 0)       AS month_runs
FROM profiles p
JOIN user_limits l ON l.user_id = p.id
LEFT JOIN LATERAL (
  SELECT sum(d.tokens_in) AS tokens_in, sum(d.tokens_out) AS tokens_out, sum(d.runs) AS runs
  FROM usage_daily d WHERE d.user_id = p.id AND d.day = $today
) u_day ON true
LEFT JOIN LATERAL (
  SELECT sum(d.tokens_in) AS tokens_in, sum(d.tokens_out) AS tokens_out, sum(d.runs) AS runs
  FROM usage_daily d WHERE d.user_id = p.id AND d.day >= $monthStart AND d.day <= $today
) u_month ON true
ORDER BY p.created_at DESC, p.email ASC;
```

- `$today = jakartaDay()`, `$monthStart = jakartaMonthStart($today)` (06 §2).
- Skala MVP: seluruh akun ditampilkan tanpa paginasi; tambahkan paginasi bila akun > 200 (dicatat di 12).
- `profiles` tanpa `user_limits` (data rusak) tetap ditampilkan dengan nilai `null` dan badge "Belum diprovisi"; admin tidak bisa mengedit baris limit yang tidak ada lewat UI (perbaiki lewat provisioning/seed).

### 3.2 Kolom tabel

| Kolom | Isi | Format |
|---|---|---|
| Email | `profiles.email` + badge peran (`admin`/`user`) + badge `Nonaktif` bila `is_active=false` | teks; tautan ke `/admin/users/[userId]` |
| Bergabung | `profiles.created_at` | tanggal WIB `id-ID` |
| Limit token | `daily_tokens` / `monthly_tokens` | angka ribuan `id-ID` |
| Limit run | `daily_runs` | angka |
| Maks output | `max_output_tokens` | angka |
| Pemakaian hari ini | `today_tokens_in + today_tokens_out` / `daily_tokens` + `today_runs` / `daily_runs` | mis. `2.000 / 20.000 token · 3 / 50 run`; bila limit 0 → `diblokir` |
| Pemakaian bulan ini | total token bulan / `monthly_tokens` | angka |
| Status | `Aktif` / `Nonaktif` | badge |
| Aksi | Tautan "Detail" | — |

Tidak ada aksi tulis langsung di halaman daftar (semua perubahan di halaman detail) untuk menyederhanakan audit & validasi.

---

## 4. Halaman `/admin/users/[userId]` — detail & edit

### 4.1 Data yang ditampilkan

1. **Profil (read-only):** email, role, `created_at`, `updated_at`. Role tidak dapat diubah dari UI.
2. **Limit saat ini:** `daily_tokens`, `monthly_tokens`, `daily_runs`, `max_output_tokens`, `is_active`, `updated_at`, email `updated_by`.
3. **Pemakaian:**
   - hari ini (`usage_daily` untuk `$today`): `tokens_in`, `tokens_out`, `total = in+out`, `runs`;
   - bulan ini (`day >= $monthStart AND day <= $today`): total `tokens_in`, `tokens_out`, `total`, `runs`;
   - 30 hari terakhir: tabel harian `day, tokens_in, tokens_out, runs` terurut `day desc` (dari `usage_daily`; hari tanpa baris tidak ditampilkan / ditampilkan 0). Query:
     ```sql
     SELECT day, tokens_in, tokens_out, runs
     FROM usage_daily
     WHERE user_id = $userId AND day >= $today - 29 AND day <= $today
     ORDER BY day DESC;
     ```
   - Tidak ada detail per run/pesan di halaman admin.
4. **Riwayat perubahan limit** (`limit_audit_log`, 50 terbaru):
   ```sql
   SELECT a.id, a.before_value, a.after_value, a.reason, a.created_at,
          p.email AS changed_by_email
   FROM limit_audit_log a
   JOIN profiles p ON p.id = a.changed_by
   WHERE a.user_id = $userId
   ORDER BY a.created_at DESC
   LIMIT 50;
   ```
   Tampilkan ringkasan diff field yang berubah (before → after) + alasan + waktu WIB + admin pelaku. Riwayat immutable (trigger menolak UPDATE/DELETE).
5. **Form edit** (§5).

### 4.2 UI states

- `loading.tsx` skeleton untuk `/admin/users` dan detail (streaming Server Component).
- Galat DB saat render → halaman error generik (pesan "Gagal memuat data. Coba lagi.") tanpa detail SQL; log server `request_id`.
- `userId` tidak ditemukan → `notFound()`.
- Setelah action sukses: `revalidatePath("/admin/users")` + `revalidatePath(`/admin/users/${userId}`)`; UI menampilkan pesan sukses dan nilai terbaru hasil server render.
- Galat validasi: pesan per field di form (dari `fieldErrors`), nilai input dipertahankan.

---

## 5. Server Action `updateUserLimitsAction`

Lokasi: `app/admin/users/[userId]/actions.ts` (`"use server"`). Dipanggil dari client component form dengan `useActionState` (React 19). Signature:

```ts
type UpdateLimitsState =
  | { ok: true; message: string }
  | { ok: false; code: "UNAUTHENTICATED" | "FORBIDDEN" | "VALIDATION_ERROR" | "NOT_FOUND" | "SELF_DEACTIVATE" | "INTERNAL_ERROR";
      message: string; fieldErrors?: Record<string, string> };

export async function updateUserLimitsAction(
  prevState: UpdateLimitsState | null,
  formData: FormData,
): Promise<UpdateLimitsState>;
```

### 5.1 Input form (FormData)

| Field | Tipe | Validasi |
|---|---|---|
| `userId` (hidden) | uuid | harus sama dengan segmen route & ada di `profiles` |
| `daily_tokens` | string angka | integer 0..1.000.000.000 |
| `monthly_tokens` | string angka | integer 0..1.000.000.000 |
| `daily_runs` | string angka | integer 0..1.000.000 |
| `max_output_tokens` | string angka | integer 16..4096 |
| `is_active` | `"true" \| "false"` (checkbox/select) | boolean; `"false"` untuk diri sendiri ditolak `SELF_DEACTIVATE` |
| `reason` | string opsional | trim; maks 300 karakter; boleh kosong |

Semua angka diparse sebagai integer ketat (regex `^\d+$` setelah trim, bukan `parseInt` longgar) di Zod + refine; nilai di luar batas → `fieldErrors`.

### 5.2 Alur action

```text
1. getAdminContext()                       → UNAUTHENTICATED / FORBIDDEN
2. parse FormData dengan Zod               → VALIDATION_ERROR + fieldErrors
3. userId === admin.id && is_active === false → SELF_DEACTIVATE ("Tidak dapat menonaktifkan akun sendiri.")
4. db.transaction:
     SELECT ... FROM user_limits WHERE user_id = $target FOR UPDATE   → NOT_FOUND
     before = { daily_tokens, monthly_tokens, daily_runs, max_output_tokens, is_active }
     after  = input (semua field; form selalu mengirim nilai lengkap)
     if before == after:
         // no-op: tidak menulis apa pun, tidak insert audit
         return ok "Tidak ada perubahan."
     UPDATE user_limits
        SET daily_tokens=$..., monthly_tokens=$..., daily_runs=$...,
            max_output_tokens=$..., is_active=$..., updated_by=$adminId, updated_at=now()
      WHERE user_id = $target
     INSERT INTO limit_audit_log (user_id, changed_by, before_value, after_value, reason)
     VALUES ($target, $adminId, $before, $after, $reason)
   commit
5. revalidatePath("/admin/users"); revalidatePath(`/admin/users/${userId}`)
6. return { ok:true, message:"Limit akun diperbarui." }
```

Ketentuan:
- `before_value`/`after_value` JSONB memuat **kelima field** (`daily_tokens`, `monthly_tokens`, `daily_runs`, `max_output_tokens`, `is_active`) dengan tipe asli (number/boolean).
- `reason` disimpan `null` bila kosong.
- Perubahan langsung berlaku pada reserve/panggilan berikutnya karena setiap reserve membaca `user_limits` (06 §3.2); tidak ada cache lintas-request.
- Action tidak mengubah `profiles.role`, email, password, atau data workspace target.
- Jika `is_active` diubah menjadi `false`: hanya memblokir operasi agen/tulis target pada request berikutnya (`403 ACCOUNT_INACTIVE`, 04 §1); data target tidak dihapus dan sesi Auth tidak dicabut (MVP; pencabutan sesi/deaktivasi Auth dicatat di 12).
- Semua error internal ditangkap → state `INTERNAL_ERROR` + log `request_id`; tidak membocorkan pesan DB.
- Idempotensi: submit ganda dengan nilai sama → no-op tanpa audit tambahan; submit ganda nilai berbeda → dua audit berurutan (dengan `FOR UPDATE` serial), nilai akhir benar.
- Perlindungan CSRF mengikuti Server Action Next.js (POST same-origin + cookie sesi `SameSite=Lax`); action tidak menerima `changed_by` dari form (selalu `admin.id` dari sesi).

### 5.3 Komponen form

- Client Component (`"use client"`) memakai `useActionState(updateUserLimitsAction, null)` dan `useFormStatus`/`pending` untuk menonaktifkan tombol saat submit.
- Field angka `<input type="number" min step=1 required>`; `is_active` checkbox/switch; `reason` text area opsional dengan `maxLength=300`.
- Tampilan error per field + banner error/banner sukses; accessible label, `aria-describedby` untuk error, fokus ke ringkasan error.
- Tidak ada optimistic update limit; tampilan menunggu hasil revalidasi server.

---

## 6. Opsional: indikator kuota di `/workspace`

- Widget/indikator sisa kuota (opsional, bukan syarat Tahap 6) membaca `GET /api/me/usage` (04 §3.2) dari komponen client yang sudah ada; tidak menambah import DB/agent ke komponen presentasional sidebar.
- Bila tidak dibuat, pemilik akun tetap dapat melihat sisa kuota dari halaman/endpoint saat fitur UI auth ditambahkan kemudian.

---

## 7. Test wajib

1. **Otorisasi halaman:** tanpa sesi mengakses `/admin/users` → redirect `/login`; user biasa (`role='user'`) → **404**; user yang mengubah `user_metadata.role=admin` di JWT tetap 404 (sumber `profiles.role`); admin → 200.
2. **Otorisasi action:** tanpa sesi → `UNAUTHENTICATED`; user biasa → `FORBIDDEN`, `user_limits` target tidak berubah, `limit_audit_log` tidak bertambah.
3. **Daftar & detail:** angka pemakaian hari ini/bulan sesuai `usage_daily`; batas hari/bulan WIB dihormati (data kemarin 16:59Z vs 17:00Z); akun tanpa `usage_daily` tampil 0.
4. **Update limit:** perubahan tersimpan di `user_limits`, satu baris `limit_audit_log` dengan `before_value`/`after_value` lengkap, `changed_by` = admin sesi, `reason` tersimpan; nilai baru langsung dipakai reserve berikutnya.
5. **Validasi:** `max_output_tokens=8` atau `5000` → `VALIDATION_ERROR` field error; `daily_tokens=-1`, angka desimal, string kosong, `reason` > 300 → ditolak; `userId` palsu → `NOT_FOUND`.
6. **Nonaktifkan diri sendiri:** `is_active=false` untuk `userId=admin.id` → `SELF_DEACTIVATE`; limit lain milik sendiri boleh diubah.
7. **No-op:** submit nilai identik → sukses tanpa baris audit baru.
8. **Imutabilitas audit:** `UPDATE`/`DELETE` pada `limit_audit_log` ditolak trigger (test SQL langsung).
9. **Konkurensi:** dua admin submit paralel → dua baris audit berurutan konsisten; tidak ada lost update.
10. **Isolasi data:** render halaman admin tidak memuat string/nama produk, file, dataset, atau audit bisnis target; test query/inspection memastikan service admin tidak mereferensikan tabel workspace.
11. **Revalidasi:** daftar & detail menampilkan nilai baru setelah action (tanpa reload manual); `revalidatePath` dipanggil.
12. **Build:** `npm run build` tanpa koneksi DB lulus; halaman admin tidak di-prerender (dinamis karena cookie).
13. **UI:** error field & sukses tampil; tombol pending saat submit; navigasi keyboard & label terbaca.
