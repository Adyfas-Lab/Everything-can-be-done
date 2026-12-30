# 02 — Implementasi, Keamanan, dan Verifikasi

Status: **rencana kerja** · 30 Des 2026  
Acuan: [README](./README.md) · [01 — Setup Google & Supabase](./01-SETUP-GOOGLE-SUPABASE.md)

Dokumen ini merinci file yang diubah/ditambah, perilaku yang harus dipenuhi, pengamanan, edge case, dan cara verifikasi. Semua path relatif terhadap root repo `Everything-can-be-done/` (aplikasi ada di `main/`).

## 1. Ringkasan perubahan file

| File | Aksi | Isi |
|---|---|---|
| `main/lib/auth/oauth.ts` | **baru** | Helper murni: origin aplikasi, URL callback, pemetaan kode error OAuth → pesan, nama/opsi cookie `next` |
| `main/app/auth/actions.ts` | ubah | Tambah `googleAuthAction` |
| `main/app/auth/callback/route.ts` | **baru** | Route Handler `GET`: tangani error, `exchangeCodeForSession`, provisioning, guard admin, redirect `next` |
| `main/components/auth/GoogleAuthButton.tsx` | ubah | Tombol jadi `<form>` dengan `useActionState`: ikon Google + label "Google", `aria-label`, pending, error |
| `main/components/auth/LoginForm.tsx` | ubah | Aktifkan tombol Google (`aria-label="Masuk dengan Google"`) + divider "atau" di atas form |
| `main/components/auth/RegisterForm.tsx` | ubah | Aktifkan tombol Google (`aria-label="Daftar dengan Google"`) + divider "atau" di atas form |
| `main/lib/__tests__/auth-oauth.test.ts` | **baru** | Unit test helper origin, URL callback, pemetaan error |
| `main/.env.example` | ubah | Tambah `NEXT_PUBLIC_SITE_URL` |
| `docs/Google-provider/*` | baru | Dokumen ini (kanonik di `Everything-can-be-done/docs/Google-provider/`, cermin di `docs/Google-provider/`) |

**Tidak diubah:** `main/proxy.ts`, `main/lib/supabase/*`, `main/lib/auth/server.ts`, `main/lib/auth/safe-next.ts`, `main/lib/auth/admin.ts`, `main/lib/db/services/account.ts`, skema DB, dependency, form email/password, halaman `/admin`.

## 2. Helper `main/lib/auth/oauth.ts`

Fungsi murni (mudah di-unit-test, tanpa akses jaringan/DB):

| Fungsi | Kontrak |
|---|---|
| `resolveSiteOrigin(input)` | Prioritaskan `NEXT_PUBLIC_SITE_URL` bila valid (`http:`/`https:`), buang slash akhir. Fallback ke origin dari header request (`x-forwarded-proto`/`x-forwarded-host`, lalu `host`). Tolak skema selain http/https. |
| `buildOAuthCallbackUrl(origin)` | `${origin}/auth/callback` — tanpa query `next`. |
| `mapOAuthError(raw)` | Kode error dari query → kode internal + pesan Indonesia. Kode tak dikenal → `oauth_failed`. |
| `OAUTH_NEXT_COOKIE` | Nama cookie, mis. `athena_oauth_next`; opsi: `httpOnly: true`, `sameSite: "lax"`, `secure: NODE_ENV === "production"`, `path: "/auth"`, `maxAge: 600` (10 menit). |

Pemetaan error yang ditampilkan di banner form login (`/auth/login?error=<kode>`):

| Kode query | Pesan |
|---|---|
| `access_denied` | "Masuk dengan Google dibatalkan." |
| `admin_google_not_allowed` | "Akun admin harus masuk lewat email dan kata sandi." |
| `provisioning_failed` | "Masuk dengan Google berhasil, tetapi layanan database sedang tidak tersedia. Silakan coba beberapa saat lagi." |
| `oauth_failed` | "Masuk dengan Google gagal. Silakan coba lagi." |
| tidak ada / tidak dikenal | Tidak menampilkan banner (form biasa) |

Detail teknis error (mis. `error_description` dari Supabase, error `exchangeCodeForSession`) **tidak** ditampilkan mentah ke user — cukup di-log di server tanpa secret.

## 3. Server Action `googleAuthAction` (`main/app/auth/actions.ts`)

Bentuk: `useActionState` → `(prev: AuthActionState, formData: FormData) => Promise<AuthActionState>`.

Langkah:

1. `next = sanitizeNextPath(String(formData.get("next") ?? ""))`.
2. Cek `isSupabaseConfigured()`; bila false → return `{ error: "Login Google belum dikonfigurasi. Hubungi admin." }` (tidak crash).
3. Tentukan `origin` via `resolveSiteOrigin(headers())`, `redirectTo = buildOAuthCallbackUrl(origin)`.
4. Simpan `next` ke cookie `OAUTH_NEXT_COOKIE` (opsi di atas) lewat `cookies()` dari `next/headers`.
5. `const supabase = await createClient()` (server client).
6. `const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } })`.
   - Jangan kirim `access_type: "offline"` atau scope tambahan; cukup `openid email profile` default.
   - Jangan paksa `prompt` (biar login cepat; Google tetap menampilkan pemilih akun bila perlu).
7. Bila `error` atau `!data.url` → return `{ error: "Masuk dengan Google gagal dimulai. Silakan coba lagi." }` (log error).
8. `redirect(data.url)` — **di luar blok try/catch** agar tidak tertangkap sebagai error biasa.

Catatan Next 16: `redirect()` dari server action boleh menuju URL eksternal; error yang di-return tampil lewat `useActionState`. Jangan menaruh `redirect()` di dalam `try/catch`.

## 4. Route Handler callback (`main/app/auth/callback/route.ts`)

`export async function GET(request: NextRequest)`. Tidak mengekspor `runtime`/`dynamic` (aturan `cacheComponents: true`). Jangan meng-cache respons.

Urutan:

1. Baca query `code`, `error`.
2. **Jika `error` ada** (mis. `access_denied`): hapus cookie `next`, redirect ke `/auth/login?error=<kode>` (kode yang dikenal; selain itu `oauth_failed`).
3. **Jika `code` tidak ada**: hapus cookie, redirect `/auth/login?error=oauth_failed`.
4. `const supabase = await createClient()`; `const { data, error } = await supabase.auth.exchangeCodeForSession(code)`.
   - Jika error atau tidak ada user → hapus cookie, redirect `oauth_failed`.
5. Ambil `user = data.user`; bila `user.email` kosong → `signOut()`, hapus cookie, redirect `oauth_failed`.
6. `const ctx = await resolveAccountContext({ id: user.id, email: user.email })` di dalam `try/catch`.
   - **Gagal** (DB down/timeout) → `await supabase.auth.signOut()`, hapus cookie, redirect `provisioning_failed`.
7. **Guard admin:** bila `ctx.profile.role === "admin"` → `await supabase.auth.signOut()`, hapus cookie, redirect `/auth/login?error=admin_google_not_allowed`.
8. Baca cookie `next`, hitung `target = sanitizeNextPath(rawNext)`, hapus cookie, redirect ke `target` (default `/workspace`).

Detail implementasi penting:

- Cookie sesi di-set oleh `createServerClient` di `lib/supabase/server.ts` lewat `cookieStore.setAll`; pastikan redirect akhir **membawa cookie tersebut** (pakai `redirect()` dari `next/navigation` setelah cookie di-set, atau `NextResponse.redirect` yang menyalin cookie dari `supabaseResponse`). Jangan membuat respons baru yang membuang cookie sesi.
- Origin redirect memakai `resolveSiteOrigin` (bukan `request.url` mentah) agar konsisten di belakang proxy/Vercel.
- Callback bersifat idempoten terhadap klik ganda: code hanya bisa ditukar sekali; percobaan kedua akan diarahkan ke login dengan `oauth_failed`, lalu halaman login yang mendeteksi sesi aktif akan redirect ke `/workspace`.
- Jangan echo `error_description` ke URL/UI; cukup kode error yang dipetakan.

## 5. UI: `GoogleAuthButton` dan kedua form

`main/components/auth/GoogleAuthButton.tsx` (client component):

- Import `googleAuthAction` dan `useActionState`.
- Render `<form action={formAction}>` berisi:
  - `<input type="hidden" name="next" value={nextPath} />`
  - `<button type="submit">` dengan ikon SVG Google yang sudah ada + teks **"Google"**, `disabled={isPending}`, `aria-label={ariaLabel}` (default "Masuk dengan Google").
  - Saat pending: teks "Mengarahkan..." + disabled, `aria-busy`.
  - Bila `state?.error`: `<p role="alert">` di bawah tombol.
- Prop: `nextPath: string`, `ariaLabel?: string`. Gaya tombol mengikuti komponen yang ada: tinggi 46px, lebar penuh, border `#E5E7EB`, background putih, hover abu muda.

`LoginForm.tsx` dan `RegisterForm.tsx`:

- Hapus komentar "Login Google disembunyikan sementara..." dan blok komentar.
- Tampilkan `<GoogleAuthButton nextPath={nextPath} ariaLabel="Masuk dengan Google" />` (login) / `ariaLabel="Daftar dengan Google"` (register) di atas form email/password.
- Divider: garis kiri-kanan + teks "atau" (gaya sama dengan blok komentar lama).
- Tampilkan error dari query `error` callback di banner `role="alert"` yang sudah ada. Karena form adalah client component, kirim `oauthError` dari server page (`/auth/login/page.tsx` dan `/auth/register/page.tsx` membaca `searchParams.error` → `mapOAuthError` → prop ke form). Error dari server action Google tampil di dalam `GoogleAuthButton`.
- Copy form email/password tidak diubah.

Catatan: halaman login/register saat ini punya `<Suspense>` dan `searchParams`; menambah pembacaan `error` cukup di `LoginContent`/`RegisterContent` tanpa mengubah struktur.

## 6. Environment & dokumentasi

- `main/.env.example`: tambah

  ```dotenv
  # Origin kanonik aplikasi untuk redirect OAuth Google (tanpa slash akhir).
  # Opsional saat lokal; disarankan di production/Vercel.
  NEXT_PUBLIC_SITE_URL=http://localhost:3000
  ```

- Jangan menambah secret baru di aplikasi; Client Secret Google hanya di Supabase Dashboard.
- Cermin dokumen di `docs/Google-provider/` disamakan dengan `Everything-can-be-done/docs/Google-provider/`.

## 7. Keamanan

| Risiko | Pengamanan |
|---|---|
| Open redirect lewat `next` | `sanitizeNextPath()` dipakai saat menyimpan cookie dan saat membaca di callback; URL eksternal/protocol-relative/backslash/auth-path → `/workspace` |
| `next` dimanipulasi lewat URL Google/Supabase | `next` tidak dikirim di `redirectTo`; disimpan di cookie `httpOnly` + `SameSite=Lax` + `Path=/auth` + max 10 menit, lalu dibersihkan |
| Token bocor di URL | Authorization Code + PKCE; hanya `code` sekali pakai yang ada di URL, ditukar server-side; tidak ada implicit token |
| CSRF / sesi lintas situs | OAuth dimulai lewat Server Action (POST, same-origin); PKCE verifier tersimpan di cookie oleh `@supabase/ssr`; `SameSite=Lax` |
| Client secret bocor | Secret hanya di Supabase Dashboard; tidak ada di env aplikasi/repo |
| XSS lewat pesan error | Pesan error diambil dari pemetaan kode internal, bukan `error_description` mentah |
| User biasa masuk admin | Role tetap dari `profiles.role` DB; user Google selalu `"user"`; `/admin` tetap `notFound()` untuk non-admin |
| Admin lewat Google | Callback menolak `profile.role === "admin"` → `signOut()` + pesan khusus |
| Login tanpa workspace | Provisioning gagal → `signOut()` + `provisioning_failed`; tidak ada sesi setengah jadi |
| Env belum diset | `isSupabaseConfigured()` dicek sebelum OAuth; action mengembalikan error ramah |

## 8. Edge case

- **Batal consent Google** (`?error=access_denied`) → kembali ke `/auth/login` dengan banner "Masuk dengan Google dibatalkan."
- **Code kedaluwarsa/terpakai** → `oauth_failed` → user bisa mencoba lagi.
- **Klik tombol dua kali / callback ganda** → code sekali pakai; percobaan kedua gagal ke login lalu halaman login mendeteksi sesi dan redirect ke `/workspace`.
- **DB down saat provisioning** → `provisioning_failed`, sesi Supabase di-sign out.
- **Email Google tidak tersedia** → `signOut()` + `oauth_failed`.
- **Email sama dengan akun email/password yang sudah ada** → perilaku mengikuti setelan *identity linking* Supabase. Uji manual: bila hasilnya menggabungkan akun (sesuai harapan) catat; bila membuat akun terpisah/menolak, putuskan apakah perlu ubah setelan Supabase — jangan tambah kode sebelum ada keputusan.
- **Akun admin mencoba Google** → ditolak sesuai keputusan.
- **User sudah login membuka `/auth/login` atau `/auth/register`** → perilaku redirect yang sudah ada (`getSessionUser()` → `redirect(nextPath)`) tidak berubah.
- **`next` menunjuk path auth** (mis. `/auth/login`) → `sanitizeNextPath` mengembalikan `/workspace`.
- **Google consent screen masih Testing** → hanya test user yang bisa login; lihat troubleshooting di dokumen 01.

## 9. Test otomatis

Unit test (`main/lib/__tests__/auth-oauth.test.ts`):

- `resolveSiteOrigin`: env valid dipakai; trailing slash dibuang; env tidak valid diabaikan; fallback header `x-forwarded-proto`/`x-forwarded-host`; fallback `host`; skema non-http ditolak.
- `buildOAuthCallbackUrl`: menghasilkan `${origin}/auth/callback` tanpa query.
- `mapOAuthError`: semua kode dikenal → pesan yang diharapkan; kode tak dikenal/`null` → `oauth_failed`.
- `sanitizeNextPath` (sudah ada di `auth.test.ts`): pastikan tetap lulus.

Test yang sudah ada tidak boleh berubah/merah: `lib/__tests__/auth.test.ts`, test kontrak agent/canvas/catalog, dll.

Route callback dan server action diverifikasi lewat QA manual karena bergantung Supabase/Google.

Perintah verifikasi (dari `Everything-can-be-done/main`):

```bash
npm run lint
npx tsc --noEmit
npm run build
npm test
```

## 10. QA manual

Jalankan setelah setup dokumen 01 selesai dan `npm run dev` aktif.

| # | Skenario | Langkah | Hasil yang diharapkan |
|---|---|---|---|
| 1 | Tombol tampil | Buka `/auth/login` dan `/auth/register` | Tombol ikon Google + "Google" tampil di atas divider "atau"; form email/password tetap |
| 2 | Login Google akun baru | `/auth/login` → klik "Google" → pilih akun Google baru | Redirect ke Google, lalu **langsung `/workspace`**; di DB: `profiles.role = "user"`, `user_limits` ada, workspace `"Workspace Saya"` ada, `fee_rules` ada |
| 3 | Login Google akun yang sama | Logout → `/auth/login` → Google → akun yang sama | Langsung `/workspace`; jumlah profil/workspace tidak bertambah |
| 4 | Daftar lewat Google | Logout → `/auth/register` → klik "Google" → akun baru | Sama seperti #2: akun dibuat dan langsung `/workspace` |
| 5 | `next` valid terbawa | Buka `/auth/login?next=/workspace/abc?x=1` → Google | Setelah callback masuk ke path tersebut |
| 6 | `next` berbahaya ditolak | Buka `/auth/login?next=https://evil.com` → Google | Setelah callback masuk ke `/workspace` |
| 7 | Batal consent | Klik "Google", lalu tekan Batal di layar Google | Kembali ke `/auth/login` dengan banner "Masuk dengan Google dibatalkan." |
| 8 | Callback tanpa code / code salah | Buka `/auth/callback` atau `/auth/callback?code=invalid` | Kembali ke `/auth/login` dengan pesan "Masuk dengan Google gagal. Silakan coba lagi." |
| 9 | Admin lewat Google | Akun dengan `profiles.role = "admin"` klik Google di `/auth/login` | Di-sign out, kembali ke login dengan pesan "Akun admin harus masuk lewat email dan kata sandi." |
| 10 | User biasa akses admin | Login Google sebagai user, buka `/admin` | 404 (`notFound`) |
| 11 | Email/password tetap jalan | Login & register email/password (user dan admin), lalu logout | Sama seperti sebelum perubahan; admin yang login email/password bisa membuka `/admin` |
| 12 | Sudah login buka halaman auth | Saat sesi aktif buka `/auth/login` dan `/auth/register` | Diarahkan ke `next`/`/workspace` |
| 13 | Env belum diset (opsional lokal) | Kosongkan env Supabase, klik Google | Muncul pesan error ramah, tidak crash |
| 14 | Email sama (kebijakan Supabase) | Daftar email/password dengan email X, logout, login Google dengan email X | Catat hasilnya; tidak boleh ada error tak tertangani |
| 15 | Production | Ulangi #2 dan #3 di domain production | Berhasil; redirect kembali ke domain production (bukan localhost/preview) |

## 11. Checklist implementasi

- [ ] Fase 0 — Setup Google Cloud & Supabase selesai (dokumen 01); `NEXT_PUBLIC_SITE_URL` diset.
- [ ] Helper `main/lib/auth/oauth.ts` dibuat + unit test.
- [ ] `googleAuthAction` ditambahkan di `main/app/auth/actions.ts`.
- [ ] Route Handler `main/app/auth/callback/route.ts` dibuat (error, exchange, provisioning, guard admin, cookie `next`, redirect).
- [ ] `GoogleAuthButton` diubah jadi tombol form (ikon + "Google", `aria-label`, pending, error).
- [ ] `LoginForm` dan `RegisterForm` menampilkan tombol Google + divider "atau"; error query `error` ditampilkan di banner.
- [ ] `main/.env.example` ditambah `NEXT_PUBLIC_SITE_URL`.
- [ ] `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm test` lulus.
- [ ] QA manual #1–#15 lulus (atau #14 dicatat keputusannya).
- [ ] Cermin `docs/Google-provider/` di root workspace sama dengan versi kanonik.
