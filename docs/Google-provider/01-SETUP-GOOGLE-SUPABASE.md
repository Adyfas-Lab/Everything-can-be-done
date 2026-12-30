# 01 — Setup Google Cloud & Supabase

Panduan konfigurasi manual sebelum/tanpa mengubah kode. Lakukan sekali per environment (lokal memakai project Supabase yang sama atau project dev terpisah).

## 1. Prasyarat

- Akses ke **Google Cloud Console** dengan izin membuat OAuth Client ID.
- Akses ke **Supabase Dashboard** project Athena (Project Settings → API).
- Domain aplikasi untuk production (mis. `https://athena.example.com`) dan origin lokal `http://localhost:3000`.
- `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` sudah terisi di `.env.local` / environment Vercel.

## 2. Supabase: aktifkan provider Google

1. Buka **Supabase Dashboard → Authentication → Providers → Google**.
2. Salin **Callback URL** yang ditampilkan Supabase:
   `https://<project-ref>.supabase.co/auth/v1/callback`
3. Aktifkan provider (toggle **Enable**).
4. Isi **Client ID** dan **Client Secret** dari langkah Google Cloud berikut.
5. Simpan.

> Client Secret hanya disimpan di Supabase Dashboard. Jangan menaruhnya di `.env` aplikasi atau commit ke repo.

## 3. Google Cloud Console: buat OAuth Client

1. Buka [Google Cloud Console](https://console.cloud.google.com/) → pilih/buat project.
2. **APIs & Services → OAuth consent screen**:
   - User type: **External**.
   - Isi App name, user support email, developer contact email.
   - Scopes: cukup default `openid`, `email`, `profile` (tidak perlu scope sensitif).
   - Selama status **Testing**, tambahkan akun Google yang akan dipakai uji coba di bagian **Test users** (maks. 100). Untuk produksi, publish app (scope email/profile tidak memerlukan review berat, tetapi branding harus lengkap).
3. **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Name: mis. `Athena Web`.
   - **Authorized JavaScript origins**: origin aplikasi (lihat daftar di bawah).
   - **Authorized redirect URIs**: **wajib** `https://<project-ref>.supabase.co/auth/v1/callback` (persis seperti Callback URL Supabase di langkah 2). Jangan isi `<origin>/auth/callback` di sini — Google hanya redirect ke Supabase.
4. Salin **Client ID** dan **Client Secret**, lalu tempel ke Supabase langkah 2.

### Origin aplikasi yang didaftarkan

| Environment | Authorized JavaScript origins |
|---|---|
| Lokal | `http://localhost:3000` |
| Production | `https://<domain-produksi>` |
| Preview Vercel (opsional) | `https://<preview-domain>` (bisa memakai wildcard di Supabase Redirect URLs, origin Google tetap harus eksplisit) |

## 4. Supabase: Redirect URLs aplikasi

Buka **Supabase Dashboard → Authentication → URL Configuration**:

- **Site URL**: `https://<domain-produksi>` (atau `http://localhost:3000` untuk project dev lokal).
- **Redirect URLs** — tambahkan:
  - `http://localhost:3000/auth/callback`
  - `https://<domain-produksi>/auth/callback`
  - Jika memakai Vercel Preview dan ingin login Google berfungsi di sana, tambahkan pola preview yang sesuai (mis. `https://*-<team>.vercel.app/auth/callback`). Tanpa ini, Supabase akan mengabaikan `redirectTo` dan memakai Site URL, sehingga login di preview bisa gagal atau nyasar ke production.
- Klik **Save**.

`redirectTo` dari aplikasi hanya berisi `<origin>/auth/callback` (tanpa query `next`), jadi cukup cocok dengan entri persis di atas. `next` dibawa lewat cookie sementara — lihat [README](./README.md).

## 5. Environment aplikasi

| Variabel | Wajib | Keterangan |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ (sudah ada) | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` atau `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ (sudah ada) | Key publik Supabase (`lib/supabase/env.ts` menerima salah satu) |
| `NEXT_PUBLIC_SITE_URL` | Disarankan di production | Origin kanonik aplikasi, tanpa slash akhir, mis. `https://athena.example.com`. Dipakai untuk membangun `redirectTo`. Bila kosong, action memakai header request (`x-forwarded-host`/`host`). |

Catatan:

- Di Vercel, set `NEXT_PUBLIC_SITE_URL=https://<domain-produksi>` agar redirect Google selalu kembali ke domain utama, bukan URL preview/deployment sementara.
- Variabel di atas dibaca di server action/callback; `NEXT_PUBLIC_` dipakai agar konsisten dengan variabel Supabase yang sudah ada. Nilainya bukan rahasia.

Contoh `.env.local`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

## 6. Cek kesiapan sebelum tes

- [ ] Provider Google di Supabase berstatus **Enabled** dan berisi Client ID + Secret.
- [ ] Callback URL Supabase terdaftar di **Authorized redirect URIs** Google Cloud.
- [ ] Origin lokal/domain production terdaftar di **Authorized JavaScript origins**.
- [ ] `http://localhost:3000/auth/callback` dan `https://<domain-produksi>/auth/callback` ada di **Redirect URLs** Supabase.
- [ ] `NEXT_PUBLIC_SITE_URL` diisi sesuai environment (atau sengaja kosong saat lokal untuk menguji fallback header).
- [ ] Akun Google penguji terdaftar di **Test users** bila consent screen masih *Testing*.
- [ ] `npm run dev` berjalan dan `/auth/login` bisa dibuka.

## 7. Troubleshooting

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| `redirect_uri_mismatch` di layar Google | Authorized redirect URI tidak sama persis dengan Callback URL Supabase | Salin ulang Callback URL dari dashboard Supabase, pastikan `https` dan tanpa slash di akhir |
| Supabase redirect ke Site URL, bukan ke `/auth/callback` | `redirectTo` tidak cocok dengan Redirect URLs | Tambahkan `<origin>/auth/callback` ke Redirect URLs; pastikan `NEXT_PUBLIC_SITE_URL` benar |
| Login sukses di Google tetapi kembali ke login dengan `oauth_failed` | Code kedaluwarsa/terpakai, cookie PKCE tidak terbaca (domain berbeda), atau env Supabase salah | Cek log server; pastikan akses lewat origin yang sama dengan `NEXT_PUBLIC_SITE_URL`; ulangi dari awal |
| Kembali ke login dengan `provisioning_failed` | Database tidak dapat diakses saat callback | Cek `DATABASE_URL` / status DB; sesi Supabase sudah di-sign out otomatis, coba lagi |
| Akun admin ditolak lewat Google | Sesuai keputusan: admin hanya via email/password | Masuk lewat form email/password di `/auth/login` |
| Hanya test user yang bisa login (akun lain muncul "app belum terverifikasi") | Consent screen masih **Testing** | Tambahkan akun ke Test users atau publish app |
| Tombol Google tidak menampilkan error apa pun | Env Supabase belum diset | Isi `NEXT_PUBLIC_SUPABASE_URL` + publishable/anon key; action akan menampilkan pesan error |
| Login berhasil di lokal tapi gagal di production | Redirect URL production belum didaftarkan atau `NEXT_PUBLIC_SITE_URL` masih localhost | Daftarkan domain production di Supabase + Google Cloud, perbarui env Vercel, redeploy |
