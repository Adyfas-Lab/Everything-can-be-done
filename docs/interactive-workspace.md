# Workspace interaktif Athena

## Menggunakan kanvas

Geser judul kanvas untuk mengubah posisi. Posisi disimpan saat tombol mouse dilepas sebagai pergeseran dari susunan awal. Gunakan Pas untuk memusatkan tampilan. Klik judul atau komponen untuk memilihnya. Shift + klik menambah atau melepas pilihan. Tanda × di chat melepas satu pilihan. Expand memusatkan satu kanvas. Esc mengembalikan tampilan.

Seret Hubungkan dari bidang masukan ke tabel atau grafik dalam percakapan yang sama. Untuk beberapa bidang, pilih semua bidang dari satu formulir dan satu tujuan, lalu klik Hubungkan. Petakan setiap bidang ke kolom sumber unik. Pertahankan menjaga riwayat. Pilihan arsip mengosongkan baris aktif setelah menyimpan salinan audit. Perhitungan turunan mengikuti sumber aktif. Gunakan impor untuk file.

## Audit kemampuan AI

Athena memakai 28 tool terdaftar. Lihat `main/lib/agent/knowledge.ts` untuk argumen, fungsi, dan batas persetujuan. AI memilih tipe, judul, ukuran, pemetaan kolom dan properti yang terdaftar. Tampilan mendukung latar dan garis tepi. Rumus berjalan melalui ekspresi tervalidasi di `run_query`. Contohnya, hitung `harga_jual - hpp` sebagai `laba`, lalu petakan `laba` ke seri grafik. Kode JSX dan SQL bebas tidak didukung.

| Komponen | Konfigurasi dan batas |
| --- | --- |
| metric_card | Nilai baris pertama. Hitung agregat dahulu untuk total. |
| table | Kolom dan batas baris |
| bar_chart | Sumbu, seri, kelompok, tumpukan atau horizontal |
| line_chart | Sumbu waktu, seri, area dan proyeksi |
| comparison | Nilai kiri dan kanan beserta label |
| finding_list | Judul, rincian, kategori, tingkat dampak |
| insight | Ringkasan atau kolom teks |
| action_proposal | Mengikuti tindakan yang menunggu keputusan |
| source_detail | Metadata sumber tanpa JSON rumus |
| input_field | Angka, teks, pilihan, tanggal, centang atau file |
| kpi_scorecard | Aktual, target, selisih, pencapaian dan status |
| pivot_table | Dimensi baris dan kolom nilai hasil analisis |
| variance_bridge | Label, jenis langkah, nilai awal, perubahan dan nilai akhir |

## Operasional

Terapkan migrasi 0011 sebelum merilis aplikasi. Indikator chat menjumlahkan token masuk dan keluar per run. Jika penyedia tidak mengirim pemakaian, agen menggunakan estimasi. Statistik harian mengikuti WIB. Setelah penghapusan, statistik agregat dan audit tetap tersedia. Jika pembersihan penyimpanan atau memori gagal, periksa antrean `chat_cleanup` sebelum mengulangi penghapusan. Periksa jumlah chat terbaru agar percakapan baru tidak ikut terhapus.
