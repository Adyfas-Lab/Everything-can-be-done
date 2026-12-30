# Login with Google (Supabase OAuth) — Rencana Penerapan

Status: **rencana kerja** · 30 Des 2026  
Folder: `docs/Google-provider/`  
Acuan kode: `main/` (Next.js 16.5.3, React 19.3.1, `@supabase/ssr`, Drizzle/Postgres, `cacheComponents: true`)

## Maksud dokumen

Dokumen ini menjadi panduan kerja untuk menambahkan **login dengan Google** lewat Supabase Auth pada halaman **login** dan **register** Athena, tanpa mengganggu login email/password yang sudah berjalan dan tanpa membuka akses admin bagi user biasa.

Dokumen ini **rencana**, belum menyatakan fitur sudah ada. Centang checklist di [02-IMPLEMENTASI-DAN-VERIFIKASI.md](./02-IMPLEMENTASI-DAN-VERIFIKASI.md) hanya setelah pekerjaan selesai dan lolos verifikasi.

## Peta dokumen

| File | Isi | Pembaca utama |
|---|---|---|
| [README.md](./README.md) | Tujuan, keputusan yang dikunci, kondisi kode saat ini, arsitektur & alur, fase, DoD | Semua |
| [01-SETUP-GOOGLE-SUPABASE.md](./01-SETUP-GOOGLE-SUPABASE.md) | Langkah Google Cloud Console, Supabase Dashboard, env, redirect URL, troubleshooting | DevOps / yang memegang akses akun |
| [02-IMPLEMENTASI-DAN-VERIFIKASI.md](./02-IMPLEMENTASI-DAN-VERIFIKASI.md) | Rincian perubahan file, perilaku action/callback/UI, keamanan, edge case, test & QA | Developer, QA |

## Keputusan yang dikunci

1. **Google dan email/password berdampingan.** Login email/password tetap berjalan seperti sekarang; tombol Google tampil di atas form di `/auth/login` dan `/auth/register`, dipisah divider "atau".
2. **Akun Google baru otomatis dibuatkan akun + workspace** lewat jalur provisioning yang sudah ada (`resolveAccountContext` → `provisionAccount`). Role profil selalu `user`. Tidak ada langkah verifikasi email untuk Google.
3. **Tampilan tombol:** ikon Google + label **"Google"** (bukan "Continue with Google"), lebar penuh mengikuti `GoogleAuthButton` yang sudah ada, dengan `aria-label` "Masuk dengan Google" di halaman login dan "Daftar dengan Google" di halaman register.
4. **Google hanya untuk role user. Admin masuk lewat email & password.** Jika akun admin mencoba lewat Google, callback menolak: `signOut()` lalu redirect ke `/auth/login?error=admin_google_not_allowed`.
5. **Setelah Google berhasil, user langsung ke `/workspace`** (atau `next` yang valid bila datang dari redirect halaman terlindungi). Ini berlaku sama untuk klik dari halaman login maupun register — tanpa layar perantara.
6. **Cukup dua halaman ini.** Halaman login admin terpisah, provider lain, magic link, dan reset password berada di luar cakupan.

## Kondisi kode saat ini (baseline 30 Des 2026)

### Sudah ada

- Dependency `@supabase/ssr` `^0.12.7` dan `@supabase/supabase-js` `^2.120.1` sudah terpasang — **tidak perlu dependency baru**.
- `main/lib/supabase/client.ts`, `server.ts`, `proxy.ts`, `env.ts` (`isSupabaseConfigured`, `getSupabaseEnv` membaca `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` atau `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
- `main/proxy.ts` → `updateSession`: refresh sesi Supabase dan melindungi `/workspace` (redirect ke `/auth/login?next=...` bila belum login). `/api/*` dikecualikan lewat matcher.
- Halaman `main/app/auth/login/page.tsx` dan `main/app/auth/register/page.tsx`: render form, redirect ke `next` bila user sudah login. `next` disanitasi `sanitizeNextPath()` di `main/lib/auth/safe-next.ts`.
- `main/app/auth/actions.ts`: `loginAction`, `registerAction`, `logoutAction`. `registerAction` memanggil `resolveAccountContext` setelah sign up agar akun + workspace ter-provisi.
- `main/components/auth/LoginForm.tsx` dan `RegisterForm.tsx`: blok tombol Google + divider **masih dikomentari** (`// Login Google disembunyikan sementara...`).
- `main/components/auth/GoogleAuthButton.tsx`: komponen visual tombol Google (SVG + teks "Continue with Google"), menerima `onClick`, `disabled`, `nextPath`; saat ini `disabled` bila `onClick` kosong.
- `main/lib/auth/server.ts`: `getSessionUser()` membaca `user_metadata.full_name` / `name` / prefix email; `requireUser()`; `checkSameOrigin()`.
- `main/lib/db/services/account.ts`: `provisionAccount()` membuat profil default `role: "user"`, `user_limits`, workspace `"Workspace Saya"`, dan `fee_rules`; idempoten (`onConflictDoUpdate` / `onConflictDoNothing`). `resolveAccountContext()` membaca konteks yang ada atau memprovisi baru.
- Dashboard admin di `main/app/admin/*` dijaga `getAdminContext()` (`main/lib/auth/admin.ts`) yang membaca `profiles.role` dari DB, bukan dari JWT/metadata. User biasa mendapat `notFound()` (404); aksi admin (`updateUserLimitsAction`) memeriksa ulang `getAdminContext()`.

### Belum ada

- Server action untuk memulai OAuth Google (`signInWithOAuth`).
- Route callback `/auth/callback` untuk `exchangeCodeForSession` + provisioning + guard admin.
- Tombol Google yang aktif di kedua form.
- Helper origin callback / pemetaan error OAuth.
- Runbook setup Google Cloud + Supabase (dokumen di folder ini).
- `NEXT_PUBLIC_SITE_URL` di `.env.example`.

### Tidak perlu diubah

- `main/proxy.ts`, `main/lib/supabase/proxy.ts` — sesi sudah di-refresh; `/auth/callback` aman lewat proxy.
- `main/lib/auth/server.ts` — `getSessionUser()` sudah membaca nama dari metadata Google.
- `provisionAccount()` / skema database — tidak ada migrasi.
- Form email/password dan guard `/admin`.

## Arsitektur & alur

Memakai **Authorization Code flow dengan PKCE** bawaan `@supabase/ssr` (bukan implicit flow, tidak ada token di URL).

```text
/auth/login atau /auth/register
        │  klik tombol "Google" (ikon + label Google)
        ▼
Server Action googleAuthAction(formData: next)
  - sanitizeNextPath(next) → simpan di cookie httpOnly sementara (mis. athena_oauth_next,
    SameSite=Lax, Secure di production, Max-Age 10 menit, Path=/auth)
  - tentukan origin aplikasi (NEXT_PUBLIC_SITE_URL, fallback header request)
  - supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: "<origin>/auth/callback" }
    })
  - redirect ke URL consent Google
        │
        ▼
Google → https://<project-ref>.supabase.co/auth/v1/callback
        │
        ▼
Supabase → <origin>/auth/callback?code=...       (atau ?error=...)
        │
        ▼
GET /auth/callback  (Route Handler)
  - baca error → petakan ke kode pesan → redirect /auth/login?error=<kode>
  - tukar code: supabase.auth.exchangeCodeForSession(code)
  - resolveAccountContext({ id, email }) → baca/provisi profil + workspace
  - cek profile.role:
      admin  → signOut() + redirect /auth/login?error=admin_google_not_allowed
      user   → redirect ke cookie next (disanitasi) atau /workspace
  - hapus cookie next
        │
   (gagal) redirect /auth/login?error=<kode>
```

### Kenapa `next` disimpan di cookie, bukan di query `redirectTo`

- `redirectTo` cukup persis `<origin>/auth/callback`, sehingga cocok dengan allowlist Redirect URLs Supabase tanpa wildcard query.
- `next` tidak ikut terkirim ke Google/Supabase.
- Cookie bersifat server-side, httpOnly, dan tetap divalidasi ulang dengan `sanitizeNextPath()` saat dibaca.

### Provisioning akun

- Login Google baru → Supabase membuat baris di `auth.users`; aplikasi memanggil `resolveAccountContext({ id, email })` di callback → `provisionAccount()` membuat `profiles` (`role: "user"`), `user_limits`, workspace, `fee_rules`.
- Login Google berikutnya → `resolveAccountContext()` membaca konteks yang ada, tidak membuat akun/workspace dobel.
- Jika provisioning gagal (DB tidak tersedia): `signOut()` agar tidak ada sesi "login tanpa workspace", lalu redirect `/auth/login?error=provisioning_failed`.

### Guard admin

- Peran admin tetap bersumber dari `profiles.role` di DB.
- User Google selalu `role: "user"` → `/admin` tetap `notFound()`.
- Akun admin yang mencoba tombol Google ditolak di callback (lihat alur), sesuai keputusan "admin beda jalurnya".
- Halaman login admin terpisah tidak dibuat di pekerjaan ini; admin tetap memakai form email/password di `/auth/login`.

## Bentuk UI

- Di `/auth/login`: tombol ikon Google + label "Google" (`aria-label="Masuk dengan Google"`) di atas divider "atau", lalu form email/password.
- Di `/auth/register`: tombol yang sama dengan `aria-label="Daftar dengan Google"`, di atas divider "atau", lalu form pendaftaran.
- State tombol: default, `pending` ("Mengarahkan ke Google..." + disabled), dan error di bawah tombol (mis. env belum diset). Error dari callback ditampilkan di banner error form yang sudah ada.
- Tidak membuat komponen desain baru; memakai `AuthLayout`, `GoogleAuthButton`, dan gaya input/tombol yang sudah ada.

## Fase pengerjaan

| Fase | Isi | Keluar |
|---|---|---|
| 0 | Setup Google Cloud + Supabase Dashboard + env (manual) | Provider Google aktif; redirect URL terdaftar; `NEXT_PUBLIC_SITE_URL` diset |
| 1 | Server auth: `googleAuthAction`, `/auth/callback`, helper origin/error, guard admin, cookie `next` | Login Google end-to-end berhasil di lokal |
| 2 | UI: aktifkan `GoogleAuthButton` di login & register (ikon + "Google", pending, error) | Tombol tampil dan bisa dipakai di kedua halaman |
| 3 | Test, QA manual, update `.env.example` & dokumen | `lint`, `tsc`, `build`, `test` hijau; checklist QA lulus |

Perkiraan total ± setengah hari kerja setelah kredensial siap. Tidak ada migrasi DB dan tidak ada dependency baru.

## Definition of Done

- [ ] Tombol Google (ikon + label "Google") tampil di `/auth/login` dan `/auth/register`, dengan divider "atau" dan form email/password tetap berfungsi.
- [ ] Klik Google dari login maupun register → consent Google → callback → **langsung `/workspace`** (atau `next` valid), tanpa layar verifikasi email.
- [ ] Akun Google baru ter-provisi: `profiles.role = "user"`, `user_limits`, workspace `"Workspace Saya"`, `fee_rules`; login berikutnya tidak membuat duplikat.
- [ ] Akun admin yang mencoba Google ditolak (`signOut()` + pesan "Akun admin harus masuk lewat email dan kata sandi.").
- [ ] `next` valid terbawa; `next` eksternal/protocol-relative/auth-path jatuh ke `/workspace`.
- [ ] Batal consent (`access_denied`), code kedaluwarsa, dan provisioning gagal menampilkan pesan ramah di `/auth/login`.
- [ ] Login email/password user dan admin, logout, serta redirect pengguna yang sudah login tetap berjalan.
- [ ] `main/.env.example` memuat `NEXT_PUBLIC_SITE_URL` (opsional) dan dokumen setup sudah lengkap.
- [ ] `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm test` lulus; checklist QA di dokumen 02 tercentang.
- [ ] Salinan cermin di `docs/Google-provider/` (root repo workspace) sama dengan `Everything-can-be-done/docs/Google-provider/`.

## Di luar cakupan

- Halaman login admin terpisah (`/admin/login`).
- Provider OAuth selain Google (GitHub, Microsoft, dll).
- Magic link, lupa/reset password, dan verifikasi email.
- Kebijakan penggabungan akun email/password dengan Google untuk email yang sama — mengikuti setelan *identity linking* Supabase; perlu diuji manual dan dicatat bila hasilnya tidak sesuai harapan.
- Perubahan skema database, RLS, atau kuota.
