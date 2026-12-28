# Formulir, analisis otomatis dan kelanjutan percakapan

## Tabel yang sudah ada

Periksa kanvas sebelum menambah formulir. Gunakan kembali tabel dan input yang sesuai. Tabel mentah menjadi tabel pencatatan dengan ID yang sama. Untuk tabel berisi data, tunggu keputusan pengguna yang menyertakan ID dataset, versi dan jumlah baris. Tabel kosong tidak memerlukan keputusan.

- **Pertahankan** menambahkan input baru setelah baris lama.
- **Ganti** menyimpan baris sebelumnya dalam arsip audit dan mengosongkan tabel aktif. Pemulihan melalui `undo_audit` menambahkan kembali baris arsip tanpa menimpa kiriman baru.

Submit, impor, perubahan sumber dan pemulihan menghitung ulang turunan berdasarkan urutan dependensi. Periksa `analysis.updated` dan `analysis.stale` pada hasil. Saat perhitungan gagal, hasil valid terakhir tetap tersedia.

## Keputusan kelanjutan

Kartu hanya muncul untuk run terakhir yang belum diputuskan. Klik **Lanjutkan** atau **Coba lagi** mengirim `{workspaceId,threadId,followup:{runId,action}}` ke endpoint stream. Nilai action adalah `continue` atau `retry`. Run baru memakai checkpoint thread yang sama, satu kuota run dan anggaran langkah baru. Relasi induk serta keputusan tersimpan di metrics.

**Sudah cukup** mengirim `dismiss_run` ke API workspace tanpa menjalankan agent. Setelah keputusan tersimpan, kartu tetap hilang saat dimuat ulang. Penolakan sebelum run baru diterima mempertahankan kartu.

## Pemeriksaan

Verifikasi sertifikat CA Supabase serta tabel, constraint dan RLS migrasi 0010 sebelum menerapkan migrasi yang tertunda. Jangan menonaktifkan validasi TLS. Gunakan database uji terisolasi untuk skenario mutasi.

Jalankan `npm test` untuk pengujian unit dan kesesuaian katalog. Untuk pengujian integrasi, siapkan PostgreSQL uji di 127.0.0.1 port 55422 dengan skema auth Supabase, migrasi dan checkpointer. Arahkan DATABASE_URL, DIRECT_URL dan CHECKPOINTER_DATABASE_URL ke instans tersebut. Jalankan `npx tsx scripts/check-issue22.ts` lalu `ATHENA_LOCAL_DB_TEST=1 npx vitest run lib/__tests__/issue22-routes.test.ts`. Gunakan instans sekali pakai karena skrip membuat data sintetis.
