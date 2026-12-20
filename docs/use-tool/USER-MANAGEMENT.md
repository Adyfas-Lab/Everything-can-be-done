# USER MANAGEMENT — Athena × Supabase Auth

| Field | Isi |
|---|---|
| Status | Auth dasar sudah ada di kode; halaman login/register masih placeholder; dokumen ini menjelaskan target |
| Kode acuan | `main/lib/auth/server.ts`, `main/lib/auth/admin.ts`, `main/lib/supabase/*`, `main/lib/db/services/account.ts`, `main/proxy.ts`, `main/app/auth/*`, `main/scripts/seed-accounts.ts` |
| Dokumen terkait | `QUOTA-LIMITS.md`, `ADMIN-DASHBOARD.md`, `API-CONTRACT.md`, `SECURITY.md`, `DATA-MODEL.md` |

---

## 1. Ringkasan

Athena memakai **Supabase Auth** (email + password, sesi berbasis cookie SSR) dan tabel `profiles` untuk identitas aplikasi. Setiap pengguna memiliki tepat satu workspace pribadi dan satu baris batas kuota. Peran (`user` / `admin`) disimpan di `profiles.role`, bukan di metadata JWT. Admin mengelola akun dan limit lewat `/admin/*`; admin tidak dapat membaca data bisnis workspace pengguna.

- **Sekarang:** `requireUser()` membaca sesi Supabase; `resolveAccountContext()` memprovisi akun secara lazy (profile, limit default, workspace, fee rule, canvas lama); `getAdminContext()` memeriksa role admin di DB; `/auth/login` dan `/auth/register` masih placeholder; seed akun lewat `scripts/seed-accounts.ts` dengan `SEED_ADMIN_*`/`SEED_DEMO_*`.
- **Target:** halaman login/register/logout fungsional; provisioning tanpa frame awal; alur lupa/reset password (opsional P1); UI pemakaian; manajemen sesi yang aman; test auth/isolasi.

---

## 2. Model Identitas & Profil

| Objek | Sumber | Kolom penting | Catatan |
|---|---|---|---|
| User Auth | `auth.users` (Supabase) | `id`, `email`, `encrypted_password`, dll. | Dikelola Supabase; tidak dibuat tabel Drizzle biasa (referensi `authUsers` hanya untuk FK) |
| Profil aplikasi | `profiles` | `id` (FK ke `auth.users(id)` cascade), `email`, `role` (`user`/`admin`), `created_at`, `updated_at` | Sumber kebenaran role; unik per user |
| Limit | `user_limits` | `user_id` PK, `daily_tokens`, `monthly_tokens`, `daily_runs`, `max_output_tokens`, `is_active`, `updated_by`, timestamps | Default 20000/200000/50/320, `is_active=true` |
| Workspace | `workspaces` | `id`, `owner_id` unique → `auth.users(id)`, `name`, timestamps | Satu workspace per akun pada fase ini |
| Fee rule | `fee_rules` | `workspace_id` PK, `channel`, `fee_percent`, `fixed_fee` | Dibuat default saat provisioning |
| Frame | `canvases` | target banyak frame per workspace | **Tidak dibuat saat provisioning baru** (kanvas mulai kosong) |

> Catatan: kode `provisionAccount` saat ini juga membuat satu baris `canvases` dengan `template_id = 'ringkasan_eksekutif'`. Pada target, baris frame awal itu **dihapus dari provisioning**; frame dibuat lewat tool `buat_kanvas` atau migrasi data lama.

---

## 3. Alur Auth & Sesi

### 3.1 Register

1. Pengguna membuka `/auth/register` (form: email, password, konfirmasi password; validasi klien+server).
2. Panggil Supabase Auth `signUp({ email, password })` via server action/route handler dengan Supabase SSR client.
3. Bila Supabase memerlukan konfirmasi email, tampilkan pesan "Cek email untuk verifikasi" dan jangan anggap sesi aktif sampai terkonfirmasi (sesuai konfigurasi project; target minimal email confirmation mati untuk demo atau alur verifikasi ditangani).
4. Setelah user Auth ada dan sesi terbentuk, `resolveAccountContext` memprovisi `profiles`, `user_limits`, `workspaces`, `fee_rules` dalam satu transaksi.
5. Redirect ke `next` (jika aman) atau `/workspace`.

**Validasi:** email format valid; password minimal mengikuti kebijakan Supabase (mis. 8 karakter); konfirmasi harus cocok; error Supabase dipetakan ke pesan Indonesia yang tidak membocorkan detail sensitif (mis. "Email atau kata sandi tidak valid").

### 3.2 Login

1. `/auth/login?next=/workspace` menampilkan form email/password.
2. `signInWithPassword`; jika gagal → pesan generik.
3. Bila sukses, sesi cookie di-set oleh `@supabase/ssr`; `proxy.ts` memanggil `updateSession` pada request berikutnya.
4. Redirect ke `next` hanya jika berupa **path relatif internal** (diawali `/`, bukan `//`, bukan URL absolut) dan bukan `/auth/*`; selain itu ke `/workspace`.
5. Bila belum login mengakses `/workspace` atau API terproteksi → halaman diarahkan ke `/auth/login?next=...`; API mengembalikan `401 UNAUTHENTICATED`.

### 3.3 Logout

- Tombol/logout memanggil `supabase.auth.signOut()` di server action/route, menghapus cookie sesi, redirect ke `/auth/login`.
- Sesi yang masih aktif setelah logout harus ditolak oleh `requireUser()`.

### 3.4 Session Refresh & Proteksi Route

- `main/proxy.ts` mencocokkan semua route kecuali aset statis dan memanggil `updateSession(request)` (`lib/supabase/proxy.ts`) untuk menyegarkan token/cookie.
- Route yang wajib login:
  - Halaman: `/workspace`, `/workspace/[threadId]/[projectName]`, `/admin/*`.
  - API: `/api/agent`, `/api/agent/stream`, `/api/workspace` (GET/POST), `/api/files` (GET/POST), `/api/me/usage`.
- Route publik: `/auth/login`, `/auth/register`, `/api/health`, `/api/supabase/health`, aset statis.
- `/admin/*`: jika belum login → `redirect("/auth/login?next=/admin/users")`; jika login tapi bukan admin → `notFound()` (404, bukan 403, agar tidak membocorkan keberadaan area admin).

---

## 4. Provisioning Akun

### 4.1 Trigger
- Lazy provisioning saat pertama kali `resolveAccountContext(user, requestedWorkspaceId)` dipanggil dan data belum lengkap.
- Script seed: `scripts/seed-accounts.ts` membuat user Auth via service role lalu memanggil `provisionAccount` dengan role admin/user.

### 4.2 Langkah Transaksi (target)
1. `insert profiles` (`onConflictDoUpdate` email; role tidak ditimpa kecuali `forceRole` untuk seed admin).
2. `insert user_limits` default (`onConflictDoNothing`).
3. `insert workspaces` (`owner_id`, nama default "Workspace Saya", `onConflictDoNothing`).
4. `insert fee_rules` default untuk workspace (`onConflictDoNothing`).
5. **Tidak** insert row `canvases`; kanvas mulai kosong.
6. Ambil ulang profile/limits/workspace; jika salah satu tidak ada → `INTERNAL_ERROR`.
7. Return `{ profile, limits, workspaceId }`.

### 4.3 Idempotensi & Konkurensi
- Semua insert memakai conflict handling; provisioning berulang tidak menggandakan data.
- Dua request paralel untuk user baru dapat sama-sama memprovisi; constraint unique (`profiles.id`, `user_limits.user_id`, `workspaces.owner_id`, `fee_rules.workspace_id`) mencegah duplikat. Target: bungkus dalam transaksi + pertimbangkan lock advisory per user untuk mengurangi error balapan.
- `resolveAccountContext` dengan `requestedWorkspaceId` yang bukan milik user → `404 WORKSPACE_NOT_FOUND`.

### 4.4 Akun "Belum Diprovisi"
- Bila `profiles`/`user_limits`/`workspaces` tidak lengkap (mis. data lama terhapus), `resolveAccountContext` mencoba memprovisi ulang. Admin melihat status "Belum diprovisi" bila `limits` null di detail user.

---

## 5. Peran & Hak Akses

| Aksi | Pengguna (`user`) | Admin (`admin`) | Tanpa login |
|---|---|---|---|
| Melihat/mengubah workspace & kanvas miliknya | ✅ | ✅ (hanya workspace sendiri) | ❌ 401/redirect |
| Upload file, jalankan agen, setujui usulan | ✅ (jika `is_active=true`) | ✅ (workspace sendiri) | ❌ |
| Melihat `/api/me/usage` | ✅ miliknya | ✅ miliknya | ❌ |
| Membuka `/admin`, `/admin/users`, `/admin/users/[userId]` | ❌ 404 | ✅ | redirect login |
| Mengubah limit/status akun lain | ❌ | ✅ (UI/server action) | ❌ |
| Mengubah role pengguna | ❌ | Tidak lewat UI v1; hanya DB/script | ❌ |
| Membaca data bisnis workspace pengguna lain | ❌ | ❌ (dashboard hanya metrik akun/kuota) | ❌ |

Catatan:
- Admin tetap pengguna dengan workspace sendiri; tidak ada "impersonate" atau akses lintas workspace pada v1.
- Role tidak boleh diambil dari `user_metadata`; `getAdminContext()` selalu query `profiles.role`.
- `requireAdmin()` (`lib/auth/admin.ts`) tersedia untuk action; halaman memakai `getAdminContext()`.

---

## 6. Status Akun

| Status | Kondisi | Perilaku |
|---|---|---|
| **Belum diprovisi** | User Auth ada tetapi profil/limit/workspace belum lengkap | `resolveAccountContext` memprovisi otomatis; admin melihat badge "Belum diprovisi" di detail |
| **Aktif** | `user_limits.is_active = true` | Semua fungsi sesuai kuota |
| **Nonaktif** | `user_limits.is_active = false` | Login masih bisa (read-only), tetapi `POST /api/agent`, `POST /api/agent/stream`, `POST /api/files`, dan semua `POST /api/workspace` ditolak `403 ACCOUNT_INACTIVE`; `GET /api/workspace` dan `/api/me/usage` tetap boleh untuk menampilkan status (target: pertahankan perilaku GET; jangan tampilkan data sensitif baru) |

Perubahan status hanya lewat admin (`updateUserLimitsAction` → `applyAdminLimitUpdate`) atau seed/DB. Admin tidak dapat menonaktifkan akunnya sendiri (`SELF_DEACTIVATE`).

---

## 7. Halaman Auth & UI Terkait

### 7.1 `/auth/login`, `/auth/register`
- Gaya visual selaras dengan brand Athena: palette putih/biru/hitam, tipografi jelas, form sederhana, aksesibel (label, fokus terlihat, error di bawah field).
- Tautan silang login ↔ register.
- Loading state tombol; pesan error server; tidak menampilkan stack trace.
- Setelah sukses, arahkan ke `next` aman atau `/workspace`.

### 7.2 `/workspace` (sambutan)
- Saat belum login, middleware/guard mengarahkan ke login; setelah login, tampilkan welcome view.
- Bila akun nonaktif, tampilkan banner "Akun nonaktif. Hubungi admin." dan nonaktifkan composer pengiriman.

### 7.3 Pemakaian Pengguna
- Sumber: `GET /api/me/usage` → `{ profile, workspaceId, limits, usage, remaining }`.
- UI dapat menampilkan ringkasan di panel akun/sidebar: sisa token harian/bulanan, run terpakai, status aktif, tombol logout.
- Detail kontrak ada di `API-CONTRACT.md` dan `QUOTA-LIMITS.md`.

---

## 8. Aksi Admin (Ringkas)

| Aksi | Implementasi | Validasi & audit |
|---|---|---|
| Lihat overview | `/admin` (target baru) | Hanya admin; query agregat akun/kuota |
| Daftar pengguna | `/admin/users` (`listAdminUsers`) | Tampilkan email, role, limit, pemakaian hari/bulan, status |
| Detail pengguna | `/admin/users/[userId]` (`getAdminUserDetail`) | Profil, limit, pemakaian 30 hari, riwayat audit |
| Ubah limit/status | Server action `updateUserLimitsAction` → `applyAdminLimitUpdate` | Validasi form; transaksi kunci baris `FOR UPDATE`; tolak self-deactivate; no-op tidak menulis audit; tulis `limit_audit_log` sebelum/sesudah + alasan (maks 300) |
| Seed admin/user | `scripts/seed-accounts.ts` (env `SEED_*` hanya saat seed) | `provisionAccount` dengan `forceRole` untuk admin |

Detail granular ada di `ADMIN-DASHBOARD.md`.

---

## 9. Keamanan Auth & Kebijakan Sesi

- Cookie Supabase SSR memakai `httpOnly`, `secure` (produksi), `sameSite` sesuai default `@supabase/ssr`; jangan menyimpan token di `localStorage`.
- Semua mutasi memanggil `checkSameOrigin(request)` (header `Origin` harus sama dengan origin request; request tanpa `Origin` diizinkan untuk non-browser saat ini, target: pertahankan dan dokumentasikan).
- Rate limit login/register diserahkan ke Supabase Auth; tambahkan pesan generik agar tidak enumerasi email.
- `SUPABASE_SERVICE_ROLE_KEY` hanya server-side; tidak pernah diekspos ke client/`NEXT_PUBLIC_*`.
- Jangan log token/cookie/password.
- Reset password (P1): gunakan email Supabase + halaman `/auth/reset-password`; belum ada di v1 tetapi siapkan route placeholder bila perlu.

---

## 10. Test & Acceptance

### 10.1 Acceptance
- [ ] Register → akun Auth, `profiles`, `user_limits` default, `workspaces`, `fee_rules` terbentuk; tidak ada baris `canvases` untuk akun baru.
- [ ] Login → diarahkan ke `/workspace` atau `next` relatif yang aman.
- [ ] Logout → sesi hilang; akses `/workspace` diarahkan ke login.
- [ ] Non-admin membuka `/admin/users` → 404; belum login → redirect login.
- [ ] Admin mengubah limit → nilai berubah, audit tercatat, no-op tidak menulis audit, self-deactivate ditolak.
- [ ] Akun nonaktif ditolak di endpoint mutasi/agen dengan `403 ACCOUNT_INACTIVE`.
- [ ] Request dengan `workspaceId` milik user lain → `404 WORKSPACE_NOT_FOUND`.
- [ ] `resolveAccountContext` paralel tidak membuat duplikat workspace/limit/profil.

### 10.2 Skenario Uji Manual
1. Daftar akun baru, cek DB (profil, limit default, workspace, fee rule; tidak ada canvas).
2. Logout, login ulang, buka `/workspace`, kirim prompt.
3. Seed akun admin lewat script; buka `/admin/users`; ubah limit user; cek audit.
4. Nonaktifkan user dari admin; coba kirim prompt/upload sebagai user → 403; aktifkan kembali.
5. Coba buka `/admin/users` sebagai user biasa → 404.

### 10.3 Kode Error Terkait
`UNAUTHENTICATED` (401), `FORBIDDEN` (403), `ACCOUNT_INACTIVE` (403), `WORKSPACE_NOT_FOUND` (404), `VALIDATION_ERROR` (400), `INTERNAL_ERROR` (500). Daftar lengkap di `API-CONTRACT.md`.
