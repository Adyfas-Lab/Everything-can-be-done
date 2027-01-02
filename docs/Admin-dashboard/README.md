# Rencana dashboard admin Athena

Dashboard tersedia di `/admin`. Terapkan migrasi sampai 0018 dan ikuti [panduan akses pemilik](AKSES-PEMILIK.md). Gunakan data terisolasi untuk seluruh uji destruktif.

### Pemeriksaan operasional

- Buka `/admin/audit` untuk memfilter aktivitas pengguna, pembersihan, keamanan dan sistem. Waktu ditampilkan dalam WIB. Riwayat konfirmasi MFA dan perubahan pengaturan suara mulai dicatat sejak migrasi 0018 dan pembaruan aplikasi. Kode MFA, QR, URL layanan dan kunci API tidak disalin ke tabel kejadian.
- Buka `/admin/security` untuk memeriksa sesi pemilik, jumlah percobaan dalam jendela lima menit dan kegagalan verifikasi MFA yang tercatat dalam 24 jam terakhir.
- Di `/admin/database`, perbarui pratinjau sebelum mengonfirmasi. Analisis tanpa tanda aktivitas selama satu jam dianggap terhenti. Jika penyimpanan atau memori AI gagal dibersihkan, lanjutkan antrean yang sama dengan kode baru. Pembersihan pengguna yang sudah selesai menampilkan target anonim.
- Jalankan `npm test`, `npx tsc --noEmit`, `npm run lint` dan `npm run build` dari `main`. Gunakan `ATHENA_LOCAL_DB_TEST=1` hanya dengan database uji lokal terisolasi.

## 1. Akses pemilik

- Buat `npm run db:setup-admin` dengan `SEED_ADMIN_EMAIL` dan `SEED_ADMIN_PASSWORD` khusus server. Buat satu pemilik tanpa akun demo. Eksekusi ulang tidak mengubah password atau mempromosikan pengguna biasa yang sudah memakai email itu.
- Lindungi alamat pemilik dari registrasi publik dan Google. Gunakan login email dan password publik, lalu pendaftaran TOTP melalui QR saat pertama masuk dan verifikasi enam digit pada sesi berikutnya. Sediakan prosedur pemulihan tepercaya di luar dashboard.
- Periksa identitas, UUID pemilik, role database, status dan MFA aal2 di server pada setiap halaman dan tindakan. Batasi waktu sesi, percobaan login dan tindakan sensitif. Pengguna biasa menerima 404. Cegah pemilik memblokir atau menghapus dirinya sendiri.

## 2. Dashboard

Gunakan sidebar putih, ikon Lucide dan aksen biru Athena. Sediakan Overview, Users, AI Usage, Database, System Settings, Audit Logs dan Security. Ringkas registrasi, aktivitas, run gagal, penggunaan token, pengguna teratas dan kesehatan layanan. Sediakan pencarian, filter, pagination dan detail akun. Pertahankan konfigurasi STT dan tambahkan kuota default.

## 3. Pengguna dan kuota

- Atur token harian dan bulanan, run harian dan batas output. Aktifkan pemeriksaan kuota pada semua jalur agent termasuk lanjutan, reservasi dan rekonsiliasi. Unlimited memakai flag terpisah, tetap mencatat biaya, statistik dan batas teknis. Reset kuota tidak menghapus statistik.
- Pisahkan disable, ban, unban dan logout semua sesi. Disable menangguhkan akses aplikasi. Ban juga memblokir autentikasi dan mencabut sesi. Validasi akses lama pada API, workspace, unggahan dan agent.

## 4. Penghapusan per pengguna

- Pisahkan pembersihan data dari penghapusan akun. Hapus akun permanen segera setelah konfirmasi ulang tanpa masa tunggu. Blokir akses, cabut sesi, bersihkan data kerja, Storage dan checkpoint, lalu hapus profil dan identitas Auth. Pertahankan statistik agregat dan audit anonim.
- Migrasikan relasi dan trigger audit dengan hati-hati agar metadata tetap utuh tanpa salinan isi bisnis atau snapshot pemulihan. Catat progres per tahap agar kegagalan parsial dapat dilanjutkan secara idempoten.

## 5. Pembersihan massal

Bersihkan seluruh data kerja pengguna termasuk percakapan, kanvas, komponen, koneksi, formulir, dataset, hasil analisis, file dan memori AI. Pertahankan akun, workspace dasar, kuota, statistik, audit dan pengaturan. Gunakan operasi server terdefinisi tanpa SQL bebas atau TRUNCATE CASCADE. Cegah penulisan bersamaan, tolak proses aktif dan pulihkan run kedaluwarsa.

## 6. Konfirmasi, audit dan pengujian

- Gunakan modal internal dengan jumlah dampak aktual, alasan dan opsi batal. Minta MFA baru dan frasa yang sesuai untuk setiap penghapusan. Gunakan `HAPUS DATA` untuk satu pengguna, email target untuk penghapusan akun dan `RESET DATA ATHENA` untuk reset massal.
- Validasi ulang target, izin, asal permintaan, perubahan data dan konfirmasi di server. Catat pelaku, waktu, target, alasan, perubahan serta hasil. Lindungi tabel administratif dengan RLS dan gunakan service role hanya di server.
- Uji akses tanpa izin, MFA, sesi lama, kuota, konfirmasi gagal, isolasi akun, retensi statistik dan pemulihan proses. Pastikan login Google serta registrasi biasa tetap berjalan. Jalankan TypeScript, ESLint, Vitest dan build sebelum rilis.
