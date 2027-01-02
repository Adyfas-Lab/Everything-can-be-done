# Akses pemilik Athena

## Instalasi

Jalankan dari `main`. Verifikasi tujuan Supabase Auth, DATABASE_URL dan DIRECT_URL sebelum menerapkan migrasi 0014 melalui `npm run db:migrate`. Gunakan email khusus pemilik dan password unik yang panjang di SEED_ADMIN_EMAIL dan SEED_ADMIN_PASSWORD. Jalankan `npm run db:setup-admin`. Script menolak akun biasa dan tidak merotasi password saat diulang. Jangan gunakan seed demo di produksi.

Simpan SEED_ADMIN_EMAIL di server untuk pemeriksaan alamat dan pembatasan login. Password seed hanya dibutuhkan saat setup. Gunakan pengaturan Auth Supabase untuk pembatasan permintaan langsung ke Auth. Aktifkan pendaftaran dan verifikasi TOTP di Supabase.

## Login pertama

Masuk melalui /auth/login menggunakan email dan kata sandi. Tampilkan QR secara privat, pindai dengan aplikasi autentikator, lalu masukkan enam angka. Jangan simpan QR dalam laporan atau log. Login berikutnya cukup menggunakan kode terbaru setelah password.

Sesi admin berlaku maksimal delapan jam. Form Athena membatasi sepuluh percobaan login pemilik dan lima permintaan MFA per lima menit, termasuk permintaan QR. Sesi kedaluwarsa harus keluar dan masuk ulang.

## Pemulihan perangkat

Dari akun pengelola Supabase yang tepercaya, cocokkan UUID dengan admin_owner dan verifikasi identitas pemilik melalui jalur terpisah. Cabut seluruh sesi pemilik dan ganti password bila perangkat hilang. Setelah konfirmasi pemilik, hapus faktor yang hilang melalui administrasi Supabase Auth dan segera daftarkan ulang TOTP. Jangan menghapus pengguna, mengubah UUID, atau menonaktifkan pemeriksaan MFA. Pastikan perangkat lama tidak dapat membuka dashboard.
