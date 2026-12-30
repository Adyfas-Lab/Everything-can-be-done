# Rencana tampilan penuh dan workspace mobile Athena

Implementasi di branch `integration/athena`. Di bawah 768 piksel, papan menampilkan frame berurutan dan dapat digulir secara vertikal. Pada layar lebih lebar, pengguna dapat menggeser frame di editor. Kedua mode memakai renderer dan formulir yang sama.

## Alur pengguna

- Di ponsel, halaman awal workspace menampilkan riwayat percakapan dan kolom pesan. Membuka percakapan atau mengirim pesan pertama membawa pengguna ke chat selayar penuh. Kanvas tidak terbuka otomatis saat agen selesai.
- Di chat ponsel, tampilkan kartu **Buka kanvas** dengan jumlah frame dan nama frame terakhir. Saat belum ada frame, sembunyikan kartu. Saat sinkronisasi berlangsung, tunjukkan status dan sediakan **Coba lagi** bila gagal.
- Ketuk kartu untuk membuka papan kanvas. Gunakan **Kembali ke chat** untuk kembali ke posisi percakapan semula. Pilih frame dan tekan **Perluas** untuk membuka satu frame selayar penuh.
- Di desktop, pertahankan chat dan papan berdampingan. Tombol **Perluas** pada frame membuka tampilan penuh yang sama dengan ponsel.

## Tahap 1 — Tampilan penuh bersama

1. Pisahkan isi frame dari kontrol editor di `MultiFrameBoard`. Gunakan renderer, data, dan handler formulir yang sama. Render satu tampilan aktif agar tidak ada input ganda.
2. Buat tampilan halaman tanpa transformasi kamera, titik latar, konektor, pegangan geser, atau tombol hapus. Konten mengalir vertikal seperti situs web. Grafik mengikuti lebar wadah, tabel lebar dapat digulir di dalam wadahnya.
3. Pasang bilah melekat di atas dengan **Tutup**, nama frame, **Sebelumnya**, **Berikutnya**, dan daftar frame. Gunakan urutan papan. Nonaktifkan navigasi yang tidak tersedia.
4. Simpan posisi gulir tiap frame. Saat ditutup, pulihkan posisi kamera, fokus, seleksi, dan draf. Jika frame aktif dihapus, pilih frame terdekat atau kembali ke chat saat semuanya kosong.

## Tahap 2 — Navigasi ponsel

Kelola mode chat, papan, dan tampilan penuh di shell workspace dengan satu provider. Pertahankan koneksi streaming, keputusan aktif, serta draf pesan dan formulir saat berpindah. Tombol kembali perangkat menutup satu tingkat. Perubahan orientasi tidak boleh mengirim ulang permintaan. Sesuaikan tinggi dengan keyboard virtual dan area aman layar.

## Uji penerimaan

- Uji lebar 360, 390, 768, dan 1440 piksel dengan nol, satu, dan beberapa frame.
- Isi formulir di frame A, simpan sekali, lalu buka frame B dan pastikan analisis terbarui.
- Uji navigasi sentuh, keyboard, Escape, kembali perangkat, rotasi, kehilangan koneksi, dan penghapusan frame aktif.
- Pastikan perpindahan tampilan tidak memulai run, menggandakan keputusan, atau menghapus draf.
