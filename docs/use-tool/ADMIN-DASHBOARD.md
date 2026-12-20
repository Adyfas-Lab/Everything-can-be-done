# ADMIN DASHBOARD — Athena

| Field | Isi |
|---|---|
| Status | `/admin/users` & `/admin/users/[userId]` **sudah berfungsi**; `/admin` overview masih `notFound()` dan menjadi target |
| Kode acuan | `main/app/admin/**`, `main/lib/db/services/admin.ts`, `main/lib/auth/admin.ts`, `main/lib/db/services/account.ts` |
| Dokumen terkait | `USER-MANAGEMENT.md`, `QUOTA-LIMITS.md`, `DATA-MODEL.md`, `SECURITY.md`, `API-CONTRACT.md` |

> **Batas privasi yang tidak boleh dilanggar:** dashboard admin **hanya** memakai tabel akun/kuota (`profiles`, `user_limits`, `usage_daily`, `limit_audit_log`). Admin tidak boleh membaca file, baris penjualan/income, produk, dataset, kanvas, komponen, link, thread, pending action, draf, audit bisnis, run/trace, atau jawaban pengguna. Test `admin.test.ts` menjaga larangan referensi tabel bisnis di `lib/db/services/admin.ts`.

---

## 1. Ringkasan Kondisi

| Halaman | Sekarang | Target |
|---|---|---|
| `/admin` | `notFound()` | Overview metrik agregat (bagian 3) |
| `/admin/users` | Daftar akun + limit + pemakaian hari/bulan + status; tautan detail | Dipertahankan; tambah ringkasan hasil & filter bila perlu |
| `/admin/users/[userId]` | Detail profil, kartu pemakaian hari/bulan, form ubah limit, tabel pemakaian 30 hari, riwayat audit limit | Dipertahankan; sempurnakan aksesibilitas/empty state |
| Layout `/admin` | Guard admin + header + `Suspense` | Sama; tambahkan tautan navigasi overview |
| Server action | `updateUserLimitsAction` di `app/admin/users/[userId]/actions.ts` | Sama |

Akses:

- Belum login → `redirect("/auth/login?next=/admin/users")` (halaman) atau error `UNAUTHENTICATED` (action).
- Login tetapi `profiles.role !== "admin"` → `notFound()` (404, sengaja tidak 403 agar area admin tidak terungkap).
- Admin adalah pengguna biasa dengan workspace sendiri; tidak ada impersonation atau akses lintas workspace.

---

## 2. `/admin/users` — Daftar Akun & Kuota (Sudah Ada)

Sumber data: `listAdminUsers(now)` di `lib/db/services/admin.ts` — satu query SQL `profiles` LEFT JOIN `user_limits` + lateral agregat `usage_daily` hari ini (WIB) dan bulan berjalan (WIB). Urut `created_at DESC, email ASC`.

### 2.1 Tampilan

| Kolom | Isi |
|---|---|
| Email | Tautan ke `/admin/users/[userId]`; badge role (`admin`/`user`), badge `Nonaktif` bila limit `is_active=false` |
| Bergabung | Tanggal format Indonesia WIB |
| Limit token | `{daily_tokens} / {monthly_tokens}`; `"Belum diprovisi"` bila `limits=null` |
| Limit run | `{daily_runs}` |
| Maks output | `{max_output_tokens}` |
| Pemakaian hari ini | `{totalTokens} / {daily_tokens} token` (atau "diblokir" bila 0) dan `{runs} / {daily_runs} run` |
| Pemakaian bulan ini | `{totalTokens} / {monthly_tokens}` |
| Status | Badge `Aktif` / `Nonaktif` / `Belum diprovisi` |
| Aksi | Tautan `Detail` (target minimal 44px) |

Header menampilkan judul "Pengelolaan Akun dan Kuota", keterangan tanggal referensi (`day`) dan awal bulan (`monthStart`), serta `Total akun: N`.

State:

- **Empty:** "Belum ada akun terdaftar" + saran jalankan seed akun.
- **Loading:** `loading.tsx` skeleton.
- **Error:** `error.tsx` dengan tombol "Muat ulang".
- **Belum diprovisi:** `limits=null` ditampilkan tanpa crash; tetap bisa dibuka detailnya.

### 2.2 Target Penyempurnaan
- Tautan navigasi ke `/admin` (overview) dan penanda halaman aktif.
- Opsional (P1): pencarian email, filter status/role, pagination bila akun > 200. Belum ada di v1.
- Format angka `id-ID` dan `tabular-nums` dipertahankan.

---

## 3. `/admin` — Overview (Target Baru)

Ganti `notFound()` dengan halaman ringkasan agregat. **Tetap hanya metrik akun/kuota.** Tidak ada daftar nama file, nominal transaksi, atau isi workspace.

### 3.1 Komponen yang Disarankan

1. **Kartu total akun** — `totalUsers`, `activeUsers`, `inactiveUsers`, `unprovisionedUsers` (profil tanpa baris `user_limits`).
2. **Kartu pemakaian hari ini (WIB)** — Σ `usage_daily` hari ini untuk semua akun: token masuk, token keluar, total token, run.
3. **Kartu pemakaian bulan ini (WIB)** — Σ baris bulan berjalan: total token, total run, jumlah akun yang punya pemakaian.
4. **Daftar akun mendekati limit** — akun aktif dengan `sisa_token_harian <= 10%` limit atau `runs_hari_ini >= 80% daily_runs`; tampilkan email, persentase, tautan detail. Batasi mis. 10 baris.
5. **Akun nonaktif terbaru** — daftar singkat (email, kapan diubah) dari `user_limits`/`limit_audit_log` bila relevan.
6. **Akses cepat** — tautan "Kelola akun" ke `/admin/users`.

Jika belum ada data: kartu bernilai `0` + empty state, bukan error.

### 3.2 Query & Implementasi (Target)

Tambahkan fungsi di `lib/db/services/admin.ts` (tetap hanya mengimpor `profiles`, `user_limits`, `usage_daily`, `limit_audit_log`), mis. `getAdminOverview(now)`:

```sql
-- konsep; implementer memakai Drizzle/postgres template seperti listAdminUsers
select count(*) as total_users,
       count(*) filter (where l.is_active is true) as active_users,
       count(*) filter (where l.is_active is false) as inactive_users,
       count(*) filter (where l.user_id is null) as unprovisioned_users
from profiles p left join user_limits l on l.user_id = p.id;

select coalesce(sum(tokens_in),0) as tokens_in,
       coalesce(sum(tokens_out),0) as tokens_out,
       coalesce(sum(runs),0) as runs
from usage_daily
where day = $today::date;

select coalesce(sum(tokens_in),0) as tokens_in,
       coalesce(sum(tokens_out),0) as tokens_out,
       coalesce(sum(runs),0) as runs,
       count(distinct user_id) as active_users
from usage_daily
where day >= $monthStart::date and day <= $today::date;
```

- Halaman `/admin/page.tsx` menjadi Server Component dengan guard `getAdminContext()` (redirect/notFound seperti halaman lain) + `Suspense` boundary (pola sama dengan `/admin/users`).
- Tambah `loading.tsx` dan `error.tsx` untuk `/admin`.
- Jangan menambah API publik baru; jika overview perlu dipakai klien, buat server component (cukup).

### 3.3 Definisi Selesai Overview
- `/admin` merender angka yang sama dengan `listAdminUsers`/`getAdminUserDetail` untuk hari yang sama.
- Non-admin → 404; belum login → redirect login.
- Test sumber: `admin.ts` tidak memuat token tabel bisnis (test yang ada harus tetap lulus).

---

## 4. `/admin/users/[userId]` — Detail Akun (Sudah Ada)

Sumber: `getAdminUserDetail(userId, now)`.

### 4.1 Bagian Halaman

1. **Header**: tautan kembali, email, `Peran: {role} (read-only)`, tanggal bergabung WIB, badge status (`Aktif`/`Nonaktif`/`Belum diprovisi`).
2. **Kartu pemakaian hari ini (WIB)**: total token, rincian masuk/keluar, run.
3. **Kartu pemakaian bulan ini (WIB)**: total token, rincian masuk/keluar, run.
4. **Kartu pembaruan limit terakhir**: `updatedAt` WIB + email `updatedBy` (atau "sistem/seed").
5. **Form ubah limit** (`LimitEditForm`, client component) bila baris limit ada; jika tidak ada, banner "Belum diprovisi".
6. **Tabel pemakaian 30 hari terakhir**: tanggal, token masuk, token keluar, total token, run (maks 30 hari, urut tanggal menurun).
7. **Riwayat perubahan limit (immutable)**: waktu WIB, admin, diff `before → after` per field, alasan; 50 entri terbaru.

### 4.2 Form Ubah Limit

Field:

| Field | Tipe | Validasi |
|---|---|---|
| `userId` | hidden UUID | valid UUID, baris limit ada |
| `daily_tokens` | number | bulat 0..1.000.000.000 |
| `monthly_tokens` | number | bulat 0..1.000.000.000 |
| `daily_runs` | number | bulat 0..1.000.000 |
| `max_output_tokens` | number | bulat 16..4096 |
| `is_active` | hidden `"true"/"false"` + checkbox | tidak bisa dimatikan untuk akun sendiri |
| `reason` | textarea | opsional, trim, maks 300, counter `n/300` |

Perilaku:
- Submit memakai `useActionState(updateUserLimitsAction, null)`; tombol disabled + teks "Menyimpan perubahan..." saat pending (`useFormStatus`).
- Sukses → banner `role="status"` ("Limit akun diperbarui." atau "Tidak ada perubahan."); `revalidatePath("/admin/users")` dan detail.
- Gagal validasi → `role="alert"` difokuskan, pesan per field (`aria-invalid`, `aria-describedby`).
- Error lain → pesan umum; error tak terduga dicatat server (`console.error` dengan `request_id`, tanpa data sensitif) dan dikembalikan `INTERNAL_ERROR`.
- Nilai `0` memblokir pemakaian; dijelaskan di teks bantuan.

### 4.3 Aturan Data & Keamanan Detail

- `userId` bukan UUID valid atau tidak ada → `null` → `notFound()`.
- Admin tidak dapat menonaktifkan dirinya sendiri: tombol checkbox disabled + validasi server (`SELF_DEACTIVATE`).
- Detail tidak menampilkan token sesi, password, atau data workspace.
- Diff `before → after` dihasilkan di UI dari JSON audit; jika tidak ada perbedaan tampil "Tidak ada diff".
- Tidak ada tombol hapus akun di v1.

---

## 5. Kontrak Service Admin (Ringkas)

```ts
// lib/db/services/admin.ts
listAdminUsers(now?: Date): Promise<{ users: AdminUserListItem[]; day: string; monthStart: string }>
getAdminUserDetail(userId: string, now?: Date): Promise<AdminUserDetail | null>
getAdminOverview?(now?: Date): Promise<AdminOverview> // target baru
applyAdminLimitUpdate({ adminId, input }): Promise<
  | { ok: true; noOp: boolean; message: string }
  | { ok: false; code: "NOT_FOUND" | "SELF_DEACTIVATE"; message: string }
>
parseAdminLimitsFormData(formData): { ok: true; data } | { ok: false; message; fieldErrors }
isLimitValuesEqual(a, b): boolean
```

`AdminLimitValues = { daily_tokens, monthly_tokens, daily_runs, max_output_tokens, is_active }`.

Detail tipe `AdminUserListItem`/`AdminUserDetail` ada di kode dan dipakai langsung halaman server; jangan mengubah bentuk tanpa memperbarui halaman dan test.

---

## 6. Aksesibilitas & Gaya

- Palet admin netral (latar `#f7f6f2`, kartu putih, aksen teal `#0f766e`) — konsisten dengan halaman admin yang ada; bukan bagian palette kanvas utama.
- Semua tautan/tombol minimal tinggi 44px, `focus-visible` outline jelas.
- Tabel memakai `<thead>/<th>`, teks status disertai label (tidak hanya warna).
- Form memiliki `<label htmlFor>`, error terasosiasi, status sukses diumumkan (`role="status"`), error (`role="alert"`).
- Loading skeleton / pesan "Memuat..." dan error boundary tersedia.

---

## 7. Pengujian Wajib

Unit/contract (sudah ada di `admin.test.ts`, pertahankan):
- Parsing form valid & penolakan nilai di luar rentang/desimal/kosong/negatif/UUID salah.
- Deteksi no-op update.
- Tidak ada referensi tabel/kolom bisnis di `lib/db/services/admin.ts`.

Target tambahan:
- Test `getAdminOverview` terhadap data seed: total akun, aktif/nonaktif/belum diprovisi, total token/run hari & bulan cocok dengan `usage_daily`.
- Test `applyAdminLimitUpdate`: perubahan menulis audit; no-op tidak menulis; self-deactivate ditolak; target tidak ada → `NOT_FOUND`.
- Test akses: non-admin `/admin`, `/admin/users`, `/admin/users/[id]` → 404; unauthenticated → redirect.
- Manual: buka `/admin` setelah perubahan limit; angka konsisten dengan detail akun; refresh tidak error setelah `revalidatePath`.

---

## 8. Di Luar Ruang Lingkup v1

- Manajemen role lewat UI (role tetap diubah lewat DB/seed).
- Impersonation, hapus akun, reset password atas nama user.
- Melihat data bisnis/workspace pengguna.
- Export CSV admin, grafik historis interaktif (boleh ditambah sebagai P1 tanpa membuka data bisnis).
