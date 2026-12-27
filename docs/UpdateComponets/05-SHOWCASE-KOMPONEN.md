# 05 — Showcase Komponen Visual

Status: **rencana kerja** · 24 Des 2026  
Acuan: `main/app/showcase/page.tsx`, `main/components/showcase/*`, `main/components/ai/widgets/*`, `main/components/ai/charts/*`  
Terkait: [01 — Komponen & Appearance](./01-KOMPONEN-DAN-APPEARANCE.md) · [03 — Interaksi Komponen](./03-INTERAKSI-KOMPONEN.md) · [04 — Tahapan & Verifikasi](./04-TAHAPAN-DAN-VERIFIKASI.md)

## 1. Aturan utama

**Setiap komponen visual yang dibuat atau diubah wajib tampil di halaman `/showcase` pada perubahan yang sama.** Komponen belum boleh dicentang selesai jika:

- hanya ada di kode renderer dan belum punya demo di `/showcase`;
- belum menampilkan state penting (minimal default, loading, empty, error, edge case, dan state interaksi yang relevan);
- hanya diuji lewat data/API nyata tanpa fixture yang dapat direproduksi di `/showcase`.

Showcase adalah galeri review visual dan kontrak perilaku, bukan halaman produksi. Semua data demo memakai fixture deterministik dan callback lokal; tidak menulis DB, tidak memanggil API nyata, dan tidak membutuhkan kredensial.

## 2. Kondisi saat ini

Struktur yang sudah ada:

| File | Peran |
|---|---|
| `main/app/showcase/page.tsx` | Route `/showcase`; metadata `noindex`, memuat `ShowcaseClient` dan CSS |
| `main/components/showcase/ShowcaseClient.tsx` | Galeri utama; navigasi bagian dan ribuan baris demo komponen |
| `main/components/showcase/fixtures.ts` | Fixture deterministik (widget, input, tabel, file, thread, trace, dll.) |
| `main/components/showcase/ShowcaseWorkspaceProvider.tsx` | Provider demo lokal dengan skenario (`default`, `pending`, `running`, `empty`, `loading`, `error`, `inactive`, `admin`) |
| `main/app/showcase/showcase.css` | Gaya khusus showcase |
| `main/components/ai/widgets/*` | Komponen produksi yang diimpor langsung oleh showcase |

Navigasi showcase saat ini mencakup: **Widget AI**, **Template**, **Chat & agen**, **Workspace**, **Sidebar & welcome**, **Auth**, **Legacy & catatan**. Bagian **Widget AI** sudah menampilkan komponen produksi (metric card, bar/line chart, table, comparison, finding list, insight, action proposal, source detail, input field) beserta variasi loading/error/disabled/terkait. Pertahankan pola ini: showcase mengimpor komponen yang sama dengan yang dipakai workspace.

## 3. Yang wajib ditampilkan per jenis komponen

### 3.1 Semua komponen visual (lama dan baru)

Untuk setiap tipe/varian komponen:

- **Default**: satu contoh dengan data realistis.
- **Appearance**: default transparan (tanpa border/background); minimal satu preset (`hitam`, `putih`, atau `biru`); satu custom `#RRGGBB`; satu kombinasi border; serta state fokus/terpilih yang tidak bergantung appearance.
- **Edge case**: nilai nol/negatif, angka besar/desimal, label panjang, data kosong, dan status peringatan/bahaya bila tipe mendukung.
- **State sistem**: loading dengan ukuran stabil, error yang jelas, dan empty state.
- **Aksesibilitas**: label/aria dan navigasi keyboard dapat diperiksa langsung di demo.
- **Responsif**: demo dicek pada lebar desktop dan sempit (frame/grid tidak meluber).

### 3.2 Grafik Chart.js

- Grafik batang dan garis dengan mode yang disepakati (single/multi seri, stacked/horizontal/grouped, area/target/forecast).
- State loading (skeleton), empty, error, dan data parsial.
- Ringkasan teks/aria dan fallback tabel data yang bisa dibuka.
- Interaksi tooltip/legend/fokus keyboard (jika ada) serta perilaku `prefers-reduced-motion`.
- Demo di dalam frame yang dapat di-pan/zoom atau container responsif untuk memastikan grafik tidak merusak kanvas.

### 3.3 Komponen analisis P0 dan P1

- `kpi_scorecard`: aktual, target, capaian/varians, status (baik/waspada/bahaya), tren kecil, serta state tanpa target.
- `pivot_table`: cross-tab dengan beberapa dimensi, subtotal, urutan/scroll, data kosong, dan sorotan sel.
- `variance_bridge`: baseline, delta positif/negatif, total aktual, serta contoh selisih nol.
- P1 (`scatter_chart`, `heatmap_chart`, `funnel_chart`, `scenario_panel`, `data_quality_panel`, `driver_tree`): fixture representatif + minimal satu contoh data tidak sempurna/error.
- Semua fixture memakai bentuk data yang sama dengan output resolver/engine; jangan memalsukan angka di komponen showcase secara terpisah dari props produksi.

### 3.4 Input, form, dan interaksi

- Semua tipe input: `text`, `number`, `date`, `checkbox`, `select`, `file`; tampilkan state kosong, terisi, disabled, read-only karena link `value`, loading, dan error validasi.
- Form: tampilan normal, field wajib kosong, error per field, tombol submit disabled/pending, sukses, dan gagal. Pada showcase, submit hanya memakai mock callback lokal dan boleh menampilkan ringkasan payload/konfirmasi demo—**bukan** menulis record.
- Tabel record: state kosong, berisi baris, sorotan baris baru (jika ada), loading, error, dan state read-only.
- Upload/import: dropzone/file input, progres upload, file tidak didukung (misalnya `.xls`/PDF), preview mapping, error per baris, dan konfirmasi berhasil—semuanya dengan file/mock lokal.
- Relasi/port: minimal satu contoh input yang mengubah nilai komponen target secara lokal (misalnya filter periode → chart/scorecard), bila mekanisme reaktif sudah tersedia.

## 4. Struktur showcase yang disarankan

Jangan menjejalkan semua demo baru ke `ShowcaseClient.tsx` tanpa organisasi. Usulan:

- Pertahankan bagian yang ada dan tambahkan grup/navigasi baru saat diperlukan, misalnya **Komponen analisis** dan **Interaksi & form**; ID anchor lama jangan diubah tanpa alasan.
- Kelompokkan demo per komponen memakai `Section`/`Group`/`Demo` yang sudah ada, dengan `label` dan `hint` singkat yang menjelaskan varian/state.
- Bila `ShowcaseClient.tsx` makin panjang, pecah bagian per domain ke `main/components/showcase/sections/*.tsx` (misalnya `WidgetSection`, `AnalyticsSection`, `InteractionSection`) dan impor di `ShowcaseClient.tsx`; fixture tetap di `fixtures.ts` atau dipecah per domain dengan ekspor jelas.
- Jangan membuat duplikat komponen khusus showcase. Demo harus memakai renderer produksi (`WidgetRenderer`, `BarChartWidget`, `InputFieldWidget`, komponen form/record baru) dengan props yang sah.
- Hindari `Date.now()`/random saat render awal; gunakan timestamp tetap seperti `FIXED_TIMESTAMP` di fixture.

## 5. Alur kerja saat menambah komponen

1. Implementasikan komponen/varian produksi sesuai kontrak di `01`/`03`.
2. Tambahkan fixture deterministik dan entri showcase di file bagian yang sesuai.
3. Pastikan entri showcase menampilkan state wajib §3 dan dapat diakses keyboard.
4. Perbarui deskripsi/checklist di `01`, `03`, `04`, dan dokumen ini bila cakupan showcase bertambah.
5. Verifikasi build dan buka `/showcase` di browser; screenshot/catatan QA dilampirkan di laporan bila perlu.

## 6. Acceptance checklist showcase

- `[ ]` Setiap komponen visual baru/berubah muncul di `/showcase` dan memakai komponen produksi, bukan tiruan.
- `[ ]` Fixture deterministik; tidak ada jaringan/DB nyata atau data sensitif di demo.
- `[ ]` State default, loading, empty, error, edge case, dan state interaksi relevan tersedia.
- `[ ]` Appearance default transparan, preset, custom hex, border, dan fokus/terpilih dapat dibandingkan.
- `[ ]` Grafik menampilkan model data produksi, fallback tabel/aria, dan tidak error saat SSR/build.
- `[ ]` Input/form/import demo memakai mock lokal dan menunjukkan validasi/error/pending/sukses tanpa menulis record.
- `[ ]` Navigasi showcase/ID anchor diperbarui bila menambah kategori; label/hint menjelaskan varian.
- `[ ]` Tampilan responsif dan aksesibel (keyboard, label, kontras) lulus pemeriksaan manual.
- `[ ]` `npm run build` dan `npx tsc --noEmit` lulus; `/showcase` dibuka dan diperiksa setelah perubahan.

## 7. Addendum implementasi — 27 Des 2026 (branch `useTool`)

- Komponen produksi baru `RecordFormWidget` (`main/components/ai/widgets/RecordFormWidget.tsx`) tampil di `/showcase` pada grup **RecordFormWidget (produksi)** di dalam bagian **Widget AI**.
- Fixture deterministik `sampleFormFields` / `sampleFormFieldsReadOnly` + `sampleForms` di `main/components/showcase/fixtures.ts`; submit dan upload memakai callback mock lokal (tidak memanggil API/tidak menulis record).
- State yang didemokan: default (submit sukses mock), error per field + error form, pending/menyimpan, sukses, gagal submit, loading, read-only, dan error muat form.
- Snapshot showcase (`sampleSnapshot`) menyertakan `forms` sehingga `MultiFrameBoard` di komposisi workspace mendemokan form record dengan `submitForm` mock provider.

Checklist addendum:

- `[x]` `RecordFormWidget` memakai renderer produksi di `/showcase` dengan fixture deterministik dan mock lokal.
- `[x]` State default, validasi/error per field, pending, sukses, gagal, loading, read-only, dan error muat tersedia.
- `[ ]` Pemeriksaan visual browser `/showcase` pasca-perubahan (belum dijalankan; build/tsc/lint/test lulus).
