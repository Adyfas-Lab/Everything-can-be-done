# Setup database Athena di Supabase

Gunakan proyek Supabase baru dan kosong sebelum menghubungkan aplikasi. Jalankan dari folder `main` pada branch `google-p` setelah memasang dependensi dengan `npm ci`.

## Konfigurasi lokal

Buat `.env.setup` yang diabaikan Git dan batasi akses dengan `chmod 600 .env.setup`. Isi nilai dari proyek baru saja.

```dotenv
PROJECT_REF=
DIRECT_URL=
SUPABASE_SERVICE_ROLE_KEY=
```

- Salin Project Ref dari subdomain URL proyek.
- Di menu Connect, salin URI PostgreSQL Direct atau Session Pooler port 5432 untuk database postgres. Ganti placeholder password dengan password yang di-URL-encode. Jangan gunakan transaction pooler port 6543.
- Kunci service role opsional untuk membuat bucket. Tanpa kunci ini, buat bucket privat `business-files` di Storage sebelum menjalankan setup.
- Jangan masukkan rahasia ke dokumentasi, Git atau chat. Biarkan konfigurasi aplikasi lama tetap utuh selama tahap ini.

## Eksekusi dan verifikasi

Jalankan `npm run db:setup`. Skrip memeriksa target, menolak proyek aktif yang ditemukan di konfigurasi lokal, lalu menjalankan `db:check`, `db:migrate`, dan `db:setup-checkpointer`. Skrip memeriksa riwayat migrasi, RLS tabel aplikasi dan memori, akses pengaturan STT, trigger arsip token, posisi kanvas dan status privat bucket.

Setiap tahap dapat menyimpan perubahan secara terpisah. Setelah memperbaiki kegagalan, ulangi perintah dengan target yang sama. Jika histori tidak cocok, periksa proyek dan jurnal terlebih dahulu. Jangan menghapus tabel atau mereset histori. Ulangi sekali setelah sukses untuk memeriksa idempotensi sebelum mengubah konfigurasi aplikasi.

Setup tidak menyalin akun atau data lama, menjalankan seed, mengaktifkan Google, atau mengalihkan aplikasi. Setelah verifikasi, lanjutkan konfigurasi koneksi Athena lalu ikuti panduan Google Provider.
