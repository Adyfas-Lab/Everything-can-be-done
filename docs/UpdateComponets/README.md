# Update Components & Use Tools — Rencana Kerja Athena

Status: **draft kerja** · 24 Des 2026  
Folder: `docs/UpdateComponets/`  
Sumber acuan kode: `main/` (Next.js 16, React 19, Drizzle/Postgres, LangGraph)

## Maksud dokumen

Dokumen ini menjadi peta pengerjaan peningkatan komponen dan use tool agent Athena, dengan **mekanisme relasi/interaksi komponen dicantumkan sebagai tahap lanjutan** di dokumen yang sama agar kontrak komponen dan tool tidak saling bertentangan.

Urutan fokus kerja:

1. **Komponen & use tools** (tahap sekarang): appearance, renderer Chart.js, katalog komponen analisis, pemecahan dan perluasan tool agent.
2. **Mekanisme interaksi** (tahap lanjutan): port/relasi, input bertipe → form → tabel writable, submit user, upload/import, nilai reaktif.
3. **Komponen dan analisis lanjutan**: scenario, driver tree, cohort, data quality, dan seterusnya.

Dokumen ini **belum** menyatakan fitur sudah ada. Centang checklist saat pekerjaan benar-benar selesai dan lolos verifikasi.

## Peta dokumen

| File | Isi | Pembaca utama |
|---|---|---|
| [README.md](./README.md) | Tujuan, baseline, keputusan yang dipegang, urutan baca | Semua |
| [01-KOMPONEN-DAN-APPEARANCE.md](./01-KOMPONEN-DAN-APPEARANCE.md) | Kontrak appearance/border/background, renderer Chart.js, adapter grafik, katalog komponen bisnis | Frontend, UI, agent |
| [02-USE-TOOLS.md](./02-USE-TOOLS.md) | Struktur tool agent saat ini, target pemecahan folder, tool baru/perluasan, guard, prompt, test | Backend, agent, AI |
| [03-INTERAKSI-KOMPONEN.md](./03-INTERAKSI-KOMPONEN.md) | Port/tipe relasi, form → dataset record, submit transaksi, import file, propagasi nilai | Backend, frontend, agent |
| [04-TAHAPAN-DAN-VERIFIKASI.md](./04-TAHAPAN-DAN-VERIFIKASI.md) | Tahapan implementasi, gate/DoD, file yang disentuh, verifikasi, risiko, keputusan terbuka | Semua |
| [05-SHOWCASE-KOMPONEN.md](./05-SHOWCASE-KOMPONEN.md) | Aturan wajib tampil di `/showcase`, state yang harus didemokan, struktur showcase, checklist visual | Frontend, UI, QA |

## Baseline terverifikasi (24 Des 2026)

### Aplikasi & data

- Next.js `16.5.3`, React `19.3.1`, TypeScript strict, Tailwind v4, Drizzle ORM + Postgres/Supabase.
- `cacheComponents: true` aktif; route handler tidak boleh mengekspor `runtime`/`dynamic`; hindari `Date.now()`/random saat render awal.
- Query engine deterministik di `main/lib/data/` mendukung join, where, derive, groupBy, metrics, having, sort, limit, dan memakai `decimal.js`.
- Dataset memakai tabel `datasets` dan `dataset_rows`; `datasets.kind` saat ini dibatasi `raw` dan `derived`.
- Ada RLS, audit log, revisi canvas, mekanisme approval/HITL, batas workspace/frame/komponen.
- Belum ada dependency chart library di `main/package.json`; chart yang ada dirender custom React/SVG/CSS.

### Komponen

Katalog saat ini berisi 10 tipe:

`metric_card`, `table`, `bar_chart`, `line_chart`, `comparison`, `finding_list`, `insight`, `action_proposal`, `source_detail`, `input_field`.

Batasan yang relevan:

- `canvas_components.component_type` dicek oleh `canvas_components_type_check`.
- `input_field` hanya menyimpan satu nilai (number/string) di `input_value`; belum ada form multi-field, input bertipe date/checkbox/file, atau tabel target writable.
- `canvas_components_input_only` membatasi `input_value` hanya untuk `input_field`.
- Resolver hanya menangani sebagian efek link (nilai/parameter pada `input_field`, `metric_card`, `comparison`); tabel/grafik belum punya port input yang memadai untuk alur data interaktif.

### Tool agent

- Terdapat **22 tool** di satu file: `main/lib/agent/tools.ts` (±1.412 baris).
- Registry: `AGENT_TOOLS`, `TOOLS_BY_NAME`, `TOOL_ALLOWLIST`, `READ_ONLY_TOOLS`, `APPROVAL_GATED_TOOLS`, dan `validateToolCall`.
- Tool di-bind ke model di `main/lib/agent/model.ts`; dieksekusi di `main/lib/agent/graph.ts`; konteks ID/data ada di `main/lib/agent/snapshot.ts`; budget di `main/lib/agent/budget.ts`.
- Implementasi efek nyata ada di `main/lib/db/services/*`, `main/lib/db/repositories/*`, dan `main/lib/analysis/*`.
- Aksi user seperti `set_input_value`, `decide_action`, `undo_audit` ada di `main/app/api/workspace/route.ts` dan **bukan** tool agent.

### Constraint skema yang akan disentuh tahap lanjutan

- `canvas_links_one_incoming` — satu link masuk per target port.
- `canvas_links_unique_edge` — kombinasi edge yang unik.
- `canvas_components_type_check`, `canvas_components_input_only`, `canvas_components_input_value_type`.
- `datasets_kind_check`.

Jangan mengubah constraint ini sembarangan; setiap pelonggaran harus disertai validasi di service dan test.

## Prinsip yang dipegang

1. **AI merakit tool, engine menghitung.** AI tidak mengarang angka, tidak menjalankan perhitungan bisnis di kepala, dan tidak mengirim opsi library yang berisi fungsi/HTML.
2. **Data user dikendalikan user.** Submit form, isi input, upload, dan konfirmasi import adalah aksi user lewat API workspace; AI tidak diberi tool untuk submit atau mengisi record atas nama user.
3. **Komponen adalah LEGO di atas frame.** Default komponen transparan, tanpa border/background; border/background adalah opsi yang ditambahkan AI saat diminta atau saat diperlukan.
4. **Tiga lapis terpisah:** spec semantik komponen (disimpan di DB) → model data hasil resolver/engine → adapter library (Chart.js) untuk visual.
5. **Backward compatible.** Komponen dan link lama tetap berjalan; fitur baru masuk lewat field/tipe/opsi baru dengan default yang aman.
6. **Validasi server, transaksi, audit, RLS, dan aksesibilitas tidak boleh dikorbankan** demi visual atau kecepatan.
7. **Kontrak stabil lebih penting daripada jumlah tool.** Tambah kemampuan dengan memperluas kontrak yang ada; buat tool baru hanya untuk kemampuan yang benar-benar berbeda.

## Keputusan yang sudah dipegang untuk dokumen ini

- Dokumen berbentuk **beberapa file modular** di `docs/UpdateComponets/`, dengan mekanisme interaksi dibahas bertahap.
- Renderer grafik utama: **Chart.js** (MIT), dengan adapter internal; Chart.js belum dianggap terpasang sampai dependency ditambahkan dan lolos verifikasi.
- **Appearance** komponen memakai kontrak umum lintas tipe; default `background: "none"` dan `border: "none"`.
- Preset warna awal: **hitam, putih, biru**; custom color diizinkan lewat warna hex tervalidasi.
- AI menambah/mengubah appearance lewat `create_widget`/`update_widget`, bukan tool baru dan bukan CSS bebas.
- Tool agent akan dipecah per domain di `main/lib/agent/tools/` agar tidak menumpuk di satu file.
- **Setiap komponen visual yang dibuat/diubah wajib ditampilkan di halaman `/showcase`** pada perubahan yang sama, lengkap dengan fixture dan state penting (lihat [05-SHOWCASE-KOMPONEN.md](./05-SHOWCASE-KOMPONEN.md)).

## Keputusan yang masih perlu dikonfirmasi

Detail dan statusnya ada di [04-TAHAPAN-DAN-VERIFIKASI.md](./04-TAHAPAN-DAN-VERIFIKASI.md):

- submit record default append atau perlu upsert;
- koreksi/hapus record user dan undo;
- cakupan link lintas frame/canvas/thread;
- apakah user perlu bisa mengedit relasi manual lewat UI;
- format file awal (CSV/XLSX; `.xls` lama atau tidak);
- urutan prioritas komponen/tools setelah fondasi.

Keputusan-keputusan ini tidak menghalangi tahap appearance, Chart.js adapter, dan pemecahan struktur tool karena semuanya dapat dikerjakan lebih dulu.

## Legenda prioritas & status

- **P0** — fondasi atau kemampuan inti yang dibutuhkan agar alur bisnis utama berjalan.
- **P1** — kemampuan penting tahap berikutnya setelah P0 stabil.
- **P2** — opsi lanjutan/spesialis; jangan dikerjakan sebelum ada kebutuhan nyata.
- `[ ]` belum dikerjakan · `[~]` dikerjakan · `[x]` selesai dan terverifikasi.

## Definition of Done global

Sebuah item baru dianggap selesai jika:

- kontrak tipe/schema/validasi server sudah ada dan teruji;
- tidak melanggar invariant keamanan/hitl/RLS/transaksi;
- perubahan DB punya migrasi dan bisa dijalankan dari baseline;
- UI memiliki state loading/empty/error dan tetap bisa diakses;
- test relevan lulus, `tsc --noEmit`, `npm run lint`, `npm run test`, dan `npm run build` lulus;
- setiap komponen visual/varian baru atau berubah **wajib tampil di `/showcase`** dengan fixture deterministik dan state loading/empty/error/edge/interaksi yang relevan (lihat [05-SHOWCASE-KOMPONEN.md](./05-SHOWCASE-KOMPONEN.md)); komponen tanpa demo showcase belum dianggap selesai;
- dokumen di folder ini diperbarui sesuai keadaan sebenarnya.
