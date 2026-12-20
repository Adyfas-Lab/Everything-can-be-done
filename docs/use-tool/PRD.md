# PRD — Athena: Agen Tooling UI & Multi-Frame Canvas

| Field | Isi |
|---|---|
| Status | Dokumen perencanaan target (belum seluruhnya diimplementasikan) |
| Produk | Athena |
| Acuan kode | `main/` (Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4) |
| Dokumen terkait | `README.md`, `ARCHITECTURE.md`, `AGENT-TOOL-UI-CONTRACT.md`, `COMPONENT-CATALOG.md`, `DATA-MODEL.md`, `QUOTA-LIMITS.md`, `ADMIN-DASHBOARD.md`, `ROADMAP.md` |

> **Cara membaca:** setiap bagian memisahkan **Sekarang** (perilaku kode di `main/` saat dokumen ini ditulis) dan **Target** (yang harus dibangun implementer). Jika keduanya sama, tidak ada catatan khusus.

---

## 1. Ringkasan Produk

Athena adalah asisten analis bisnis untuk penjual online di Indonesia. Pengguna mengunggah data penjualan dan pencairan dana (CSV/XLSX), mengisi HPP, lalu meminta Athena menganalisis laba, selisih pencairan, kesehatan margin, dan strategi harga. Semua angka dihitung oleh engine deterministik (`decimal.js`), bukan dikarang model bahasa.

Fase berikutnya mengubah kanvas dari **satu template statis** menjadi **container multi-frame yang dibangun AI lewat tool**:

- Pengguna menulis permintaan di halaman sambutan `/workspace`.
- Setelah dikirim, pengguna masuk ke mode kanvas `/workspace/{threadId}/{projectName}`.
- Kanvas mulai **kosong**. AI memilih komponen dari katalog (`daftar_komponen`), membuat frame/kanvas (`buat_kanvas`), menambah komponen (`tambah_komponen`), mengatur tata letak otomatis, dan menghubungkan nilai input antar-frame.
- Pengguna dapat mengubah nilai input, memindahkan/mengurutkan komponen, dan melakukan undo/redo.
- Perubahan data bisnis (tarif, harga, draf komplain) tetap wajib melewati persetujuan manusia (HITL).

---

## 2. Masalah yang Diselesaikan

| Masalah | Kondisi sekarang | Target |
|---|---|---|
| Kanvas kaku | Hanya satu canvas per workspace; AI memilih salah satu dari 4 template tetap | Banyak frame per workspace; AI menyusun komponen sesuai kebutuhan |
| Tidak ada katalog terstruktur | Komponen UI tersedia di renderer, tetapi AI tidak punya cara melihat manifest lengkap | `COMPONENT_CATALOG` menjadi manifest tunggal: kegunaan, props, sumber, port, ukuran default |
| Tidak ada input pengguna | Semua angka berasal dari dataset; pengguna tidak bisa memasukkan asumsi | Komponen `input_field` menyimpan `input_value` milik pengguna |
| Antar-area tidak terhubung | Setiap widget berdiri sendiri | Link satu arah antar-komponen/frame mengalirkan nilai input ke port target |
| Reorder tidak persisten | Tidak ada pengurutan komponen oleh pengguna | Layout engine + `save_layout` + undo/redo |
| Dokumentasi implementasi tersebar | Dokumen lama bercampur template lama | Paket dokumen `docs/use-tool/` menjadi acuan target |

---

## 3. Persona & Peran

| Peran | Kebutuhan utama | Hak akses |
|---|---|---|
| **Pemilik usaha / penjual** (`user`) | Mengunggah data, bertanya, menyetujui usulan, mengisi input, mengatur ulang komponen | Workspace miliknya sendiri; tidak bisa membuka `/admin` |
| **Admin** (`admin`) | Memantau akun, pemakaian, mengubah limit, menonaktifkan akun | `/admin/*`; hanya metrik akun/kuota, **tidak** membaca data bisnis workspace pengguna |
| **Sistem / agen** | Menjalankan tool, menghitung angka deterministik, mengusulkan tindakan | Hanya lewat route handler terautentikasi dan allowlist tool |
| **Implementer / reviewer** | Membaca kontrak dan acceptance criteria | Akses repositori dan dokumen |

> Role bersumber dari `profiles.role` di database, bukan dari `user_metadata` JWT. Admin tidak boleh menonaktifkan akunnya sendiri.

---

## 4. Tujuan & Metrik Keberhasilan

### 4.1 Tujuan Produk

1. Pengguna bisa mulai dari prompt kosong dan mendapatkan frame yang relevan tanpa memilih template.
2. AI hanya memilih komponen dari manifest, tidak menulis React/HTML/CSS dan tidak mengarang angka bisnis.
3. Nilai yang diisi pengguna dapat diteruskan ke komponen/frame lain secara deterministik dan aman (tanpa siklus).
4. Tata letak rapi di desktop/tablet/mobile dan dapat diubah pengguna secara persisten dengan undo.
5. Akun, kuota, dan dashboard admin berjalan penuh di atas Supabase, dengan audit dan isolasi data.

### 4.2 Metrik & Acceptance Kunci

| Metrik | Target | Cara verifikasi |
|---|---|---|
| Persentase angka kanvas dari resolver deterministik | 100% (kecuali `input_field` bertanda jelas sebagai data pengguna) | Test kontrak + review snapshot |
| Frame kosong awal | Workspace baru memiliki 0 frame sebelum `buat_kanvas` | Test provisioning |
| Komponen tanpa manifest | 0 tipe yang dirender tanpa entri katalog | Test registry ↔ katalog |
| Link melingkar | 0 link siklus yang tersimpan | Test unit deteksi siklus + guard |
| Angka LLM di props komponen | 0 field angka bisnis yang boleh diisi bebas oleh tool | Review skema tool + guard test |
| Perubahan bisnis tanpa approval | 0 eksekusi sebelum keputusan user | Test HITL/guard |
| Isolasi workspace | 100% query bisnis dibatasi `workspace_id`; RLS aktif | Test akses lintas workspace |
| Kuota ditegakkan | Semua run `/api/agent` & `/api/agent/stream` dicek sebelum eksekusi | Test kuota & manual |
| Build & lint | `npx tsc --noEmit`, `npm run lint`, `npm run build` lulus | CI/lokal |

---

## 5. Ruang Lingkup

### 5.1 P0 — Wajib

- Autentikasi Supabase (login/register/logout) dan provisioning akun otomatis.
- Workspace default + limit default + fee rule default; **tanpa** frame awal.
- Halaman sambutan `/workspace` dan route kanvas `/workspace/[threadId]/[projectName]`.
- Upload file CSV/XLSX, pemetaan kolom, HPP, pertanyaan klarifikasi, analisis deterministik.
- Manifest komponen + `COMPONENT_CATALOG` lengkap 10 tipe (9 widget + `input_field`).
- Tool kanvas: `daftar_komponen`, `buat_kanvas`, `daftar_kanvas`, `tambah_komponen`, `ubah_komponen`, `hapus_komponen`, `pindah_komponen`, `hubungkan_kanvas`, `putus_hubungan`.
- Tool analisis: `jalankan_analisis` (tanpa efek template), tool file/HITL yang sudah ada dipertahankan.
- Multi-frame: tabel `canvases`, `canvas_components`, `canvas_links`.
- Auto-layout deterministik, reorder manual persisten (`save_layout`), undo/redo sisi klien.
- `input_field` + `set_input_value`; link input → port; target `input_field` menjadi read-only mirror.
- SSE `canvas_updated` dengan snapshot `{ canvases, components, links }` ter-resolve.
- HITL: `tanya_pengguna` dan `terapkan_perubahan` via `interrupt`, keputusan via `/api/workspace`.
- Kuota: limit token harian/bulanan, run harian, `max_output_tokens`, status aktif.
- Admin: `/admin` overview, `/admin/users`, `/admin/users/[userId]`; edit limit dengan audit.

### 5.2 P1 — Setelah P0 Stabil

- `line_chart`, `comparison`, `finding_list`, `insight` dengan sumber data deterministik penuh (lihat `COMPONENT-CATALOG.md`).
- Halaman pemakaian pengguna yang lebih lengkap (riwayat run/token) di UI.
- Ekspor kanvas / bagikan tampilan baca-saja.
- Rekomendasi penerapan nilai input ke parameter engine (mis. target margin → hitung ulang harga) — **bukan** bagian v1 link.
- Riwayat perubahan layout (bukan hanya undo sesi).

### 5.3 Di Luar Ruang Lingkup v1

- AI menulis kode React/HTML/CSS atau SQL bebas.
- Template canvas aktif / tab template di UI.
- Kolaborasi multi-user real-time pada satu workspace.
- Perhitungan ulang engine otomatis dari link input (ditunda; v1 hanya transmisi nilai ke port).
- Billing/payment gateway.
- Aplikasi mobile native.

---

## 6. Alur Utama End-to-End

### 6.1 Alur Singkat

```
Buka /workspace
  → (belum login) diarahkan ke /auth/login
  → login/register Supabase
  → workspace & limit diprovisi (jika belum)
  → tulis prompt di halaman sambutan
  → session lokal dibuat, masuk /workspace/{threadId}/{projectName}
  → kanvas kosong; prompt dikirim ke POST /api/agent/stream
  → AI memanggil daftar_komponen → buat_kanvas → tambah_komponen → (hubungkan_kanvas)
  → SSE canvas_updated mengirim snapshot ter-resolve
  → pengguna mengisi input_field / mengubah urutan / undo
  → (bila perlu) AI mengusulkan tindakan → approval_required → pengguna memutuskan
  → selesai; riwayat sesi tersimpan lokal untuk pintasan
```

### 6.2 Skenario Demo Andalan

1. **Demo multi-frame & input**:
   - Prompt: "Buatkan frame Analisis Harga dan frame Simulasi Margin. Di frame Simulasi, sediakan input target margin yang mengirim nilainya ke kartu metrik di frame Hasil."
   - AI membuat 2 frame; frame Hasil berisi `metric_card` dengan port `value`; frame Simulasi berisi `input_field` dan `metric_card`; AI memanggil `hubungkan_kanvas` dari `input_field.value` ke `metric_card.value`.
   - Pengguna mengisi angka di input; kartu di frame lain langsung menampilkan angka tersebut dengan penanda "dari input".
   - Pengguna memindahkan komponen dengan tombol naik/turun, lalu undo.
2. **Demo HITL**:
   - AI mengusulkan perubahan tarif/harga (`usulkan_tindakan` → status `diusulkan`), lalu `terapkan_perubahan` memicu `approval_required`. Tidak ada data bisnis berubah sebelum pengguna menekan Setuju.

> Catatan: pengisian input tidak boleh otomatis mengubah perhitungan engine pada v1. Jika ingin target margin memengaruhi harga, itu fase berikutnya dan harus dihitung engine, bukan oleh LLM.

---

## 7. Kebutuhan Fungsional

Format: **ID — Nama (prioritas)**. Setiap kebutuhan memiliki acceptance criteria yang dapat diuji.

### F-01 — Autentikasi & Sesi (P0)
- **Sekarang:** `/auth/login` dan `/auth/register` masih placeholder; `requireUser()` membaca user Supabase; `proxy.ts` memperbarui sesi.
- **Target:** halaman login/register fungsional, validasi input, pesan error berbahasa Indonesia, redirect `next` hanya path relatif same-origin. Logout tersedia. Pengguna yang belum login diarahkan ke `/auth/login?next=...`.
- **Acceptance:** login sukses → `/workspace`; register sukses → akun + profil + limit + workspace + fee rule dibuat; logout menghapus sesi; next ke URL eksternal ditolak.

### F-02 — Provisioning Akun & Workspace (P0)
- **Target:** `resolveAccountContext` membuat `profiles`, `user_limits` default, `workspaces`, `fee_rules` bila belum ada. Tidak membuat frame/canvas. Semua dalam transaksi.
- **Acceptance:** akun baru memiliki limit 20.000/200.000 token, 50 run/hari, 320 output token, `is_active=true`; `/api/workspace` mengembalikan `canvases: []`, `components: []`, `links: []`.

### F-03 — Halaman Sambutan & Masuk Kanvas (P0)
- **Sekarang:** `/workspace` adalah welcome view dengan sidebar mengambang dan composer; `/` placeholder; session disimpan di `localStorage`, prompt tertunda di `sessionStorage`.
- **Target:** mempertahankan desain; prompt pertama membuat/memilih thread lalu masuk `/workspace/{threadId}/{projectName}` dan otomatis mengirim pesan awal. "New chat" kembali ke `/workspace`.
- **Acceptance:** submit prompt membuat URL kanvas; refresh halaman tetap memuat snapshot workspace; tanpa prompt tidak ada frame dibuat.

### F-04 — Unggah & Profil File (P0)
- **Target:** upload `.csv`/`.xlsx` maksimal 5 MB dan 5.000 baris; validasi ekstensi, signature file, sha256, duplikat per workspace; simpan objek di bucket privat `business-files`; simpan metadata + profil kolom + sampel tersamar.
- **Acceptance:** file valid muncul di daftar; file >5 MB, >5.000 baris, format salah, atau duplikat ditolak dengan kode error yang jelas.

### F-05 — Pemetaan Kolom, HPP, & Pertanyaan (P0)
- **Target:** AI memanggil `baca_file` → jika ambigu `tanya_pengguna` → `petakan_kolom`; HPP kosong ditanyakan satu per satu lalu `simpan_hpp`; jawaban disimpan idempoten per `(threadId, questionId)`.
- **Acceptance:** kolom ambigu tidak pernah dipetakan tanpa konfirmasi; HPP tersimpan per produk; `tanya_pengguna` memicu `input_required` dan tidak lanjut tanpa jawaban.

### F-06 — Analisis Deterministik (P0)
- **Target:** engine menghitung estimasi laba, rekonsiliasi income, strategi harga, ringkasan eksekutif dengan `decimal.js`; dataset berversi; `verifikasi_hasil` melakukan self-check invarian; tool `jalankan_analisis` hanya menghasilkan data, **tidak** menerapkan template.
- **Acceptance:** hasil sama untuk input sama; pembulatan hanya di batas output; semua angka kanvas berasal dari dataset/port input, bukan teks LLM.

### F-07 — Katalog Komponen & Tool Discovery (P0)
- **Target:** `COMPONENT_CATALOG` memuat 10 tipe (`metric_card`, `table`, `bar_chart`, `line_chart`, `comparison`, `finding_list`, `insight`, `action_proposal`, `source_detail`, `input_field`) beserta metadata, props, sumber yang diterima, port, ukuran default, dan renderer. Tool `daftar_komponen` mengembalikan katalog ini.
- **Acceptance:** AI dapat memanggil `daftar_komponen` tanpa menyentuh data bisnis; menambah komponen dengan tipe di luar katalog atau sumber yang tidak cocok ditolak guard.

### F-08 — Manajemen Frame / Kanvas (P0)
- **Target:** `buat_kanvas({ nama, deskripsi? })` dan `daftar_kanvas()`; banyak frame per workspace; frame diurutkan; tidak ada navbar template.
- **Acceptance:** workspace dapat memiliki ≥2 frame; frame baru kosong; `daftar_kanvas` menampilkan daftar frame + komponen + link.

### F-09 — Operasi Komponen (P0)
- **Target:** `tambah_komponen`, `ubah_komponen`, `hapus_komponen`, `pindah_komponen`. Komponen menyimpan `component_type`, `title`, `source_key`, `props`, `input_value`, `position`, `size`.
- **Acceptance:** tambah komponen tervalidasi manifest; ubah hanya field yang diizinkan; hapus komponen ikut menghapus link terkait; pindah komponen mengubah urutan tanpa membuat posisi piksel dari AI.

### F-10 — Auto-Layout Deterministik (P0)
- **Target:** AI hanya mengirim ukuran (`penuh`/`setengah`/`sepertiga`) dan urutan (`setelah_id`/indeks). Layout engine menghitung penempatan grid 12 kolom desktop, 8 tablet, 1 mobile. Tidak ada posisi piksel bebas dari AI.
- **Acceptance:** snapshot berisi layout responsif yang valid; komponen tidak overlap di grid; ukuran/urutan default mengikuti manifest.

### F-11 — Reorder Manual, Persistensi, Undo/Redo (P0)
- **Target:** pengguna dapat memindahkan komponen naik/turun. Perubahan disimpan lewat `POST /api/workspace` action `save_layout`. Undo/redo dikelola di klien; stack di-reset saat agent mengirim `canvas_updated`.
- **Acceptance:** reorder bertahan setelah refresh; undo mengembalikan urutan sebelumnya; setelah agent mengubah kanvas, undo lama tidak menimpa snapshot baru.

### F-12 — Input Field & Nilai Pengguna (P0)
- **Target:** komponen `input_field` mendukung `input_type: number | text | select`; nilai disimpan di `input_value` (bukan `props`); pengguna mengubahnya via `POST /api/workspace` action `set_input_value`; validasi tipe/rentang/pilihan; AI tidak boleh mengisi `input_value` angka bisnis.
- **Acceptance:** angka desimal valid diterima; teks/select sesuai opsi; nilai salah ditolak 400; refresh mempertahankan nilai.

### F-13 — Link Antar-Frame / Komponen (P0)
- **Target:** `hubungkan_kanvas` menghubungkan port output (`input_field.value`) ke port input target (`input_field.value`, `metric_card.value`, `comparison.left_value`, `comparison.right_value`). Aturan: satu arah, tipe shape cocok, maksimal satu link masuk per port target, tidak boleh siklus. Target `input_field` menjadi read-only mirror; `metric_card`/`comparison` menampilkan nilai port secara deterministik.
- **Acceptance:** link valid muncul di snapshot; link teks→angka ditolak; link yang membentuk siklus ditolak; menghapus link mengembalikan tampilan normal tanpa menghapus nilai input sumber.

### F-14 — HITL & Audit (P0)
- **Target:** `usulkan_tindakan` membuat `pending_actions` status `diusulkan`; `terapkan_perubahan` memanggil `interrupt()`; keputusan `setuju`/`ubah`/`tolak` melalui `/api/workspace` atau resume; eksekusi hanya setelah keputusan tersimpan; `undo_audit` mengembalikan perubahan yang dapat di-undo dan tercatat.
- **Acceptance:** tanpa keputusan tidak ada perubahan tarif/harga/draf; usulan ganda pada target sama tidak dibuat dua kali; audit menyimpan sebelum/sesudah.

### F-15 — Streaming SSE (P0)
- **Target:** `/api/agent/stream` mengirim `run_started`, `plan_updated`, `tool_started`, `tool_finished`, `canvas_updated`, `usage_updated`, `message_delta`, `input_required`, `approval_required`, `run_completed`, `error`. `canvas_updated` membawa snapshot kanvas ter-resolve.
- **Acceptance:** klien `lib/sse.ts` dapat mem-parsing seluruh event; event `canvas_updated` langsung memperbarui state kanvas.

### F-16 — Kuota & Limit (P0)
- **Target:** pre-flight memeriksa `is_active`, sisa token harian/bulanan, lalu menaikkan run harian; setiap panggilan LLM mereservasi token dan merekonsiliasi pemakaian aktual; mode non-LLM (mock) tetap menghitung run; zona waktu Asia/Jakarta.
- **Acceptance:** akun nonaktif → 403 `ACCOUNT_INACTIVE`; limit habis → 429 kode sesuai; pemakaian tercermin di `/api/me/usage`; limit 0 memblokir.

### F-17 — Dashboard Admin (P0)
- **Target:** `/admin` overview metrik; `/admin/users` daftar akun + pemakaian + status; `/admin/users/[userId]` detail + edit limit + audit. Hanya admin; belum login → redirect; bukan admin → 404. Tidak menampilkan data bisnis workspace.
- **Acceptance:** admin dapat mengubah limit dengan alasan; perubahan tercatat di `limit_audit_log`; menonaktifkan diri sendiri ditolak; non-admin tidak bisa mengakses.

### F-18 — Pemakaian Pengguna (P0)
- **Target:** `GET /api/me/usage` mengembalikan profil, limit, pemakaian harian/bulanan, sisa; UI menampilkan ringkasan yang mudah dibaca.
- **Acceptance:** angka sesuai `usage_daily` dan limit di `user_limits`; tidak membocorkan data pengguna lain.

### F-19 — Provenansi & Self-Check (P0)
- **Target:** komponen `source_detail` menampilkan file sumber, versi dataset, ringkasan rumus, dan status `runVerifikasiHasil`; snapshot menyertakan `selfCheck`.
- **Acceptance:** angka di kanvas dapat ditelusuri ke file/dataset; self-check tampil bila dataset tersedia.

### F-20 — Branding, Salinan, Aksesibilitas (P0)
- **Target:** nama global `APP_NAME` ("Athena") dipakai konsisten; sapaan dan pesan UI berbahasa Indonesia; palette bersih putih/biru/hitam; sidebar mempertahankan desain kaca mengambang; kontrol dapat dijangkau keyboard, label ARIA, reduced-motion untuk animasi.
- **Acceptance:** tidak ada nama produk lama; kontras dan fokus terlihat; tombol penting memiliki label.

---

## 8. Kebutuhan Non-Fungsional

| Kategori | Ketentuan |
|---|---|
| Keamanan | Auth wajib untuk semua endpoint data; same-origin check untuk mutasi; RLS Supabase; validasi Zod di semua batas; tidak ada eksekusi kode/SQL/HTML dari model |
| Privasi | File disimpan privat; admin hanya melihat metrik akun/kuota, bukan isi workspace; PII di sampel file disamarkan |
| Kinerja | Snapshot workspace dimuat dalam satu alur query service; SSE mengirim event bertahap; layout dihitung di server/klien tanpa loop tak berujung |
| Keandalan | Transaksi untuk mutasi multi-tabel; idempoten untuk jawaban pertanyaan dan keputusan approval; error DB/Storage dipetakan ke kode 503 |
| Aksesibilitas | Navigasi keyboard, `aria-label`, status loading/empty/error, `prefers-reduced-motion` |
| Kompatibilitas | Next.js 16 App Router; `cacheComponents: true` (route handler tanpa `runtime`/`dynamic`; hindari `Date.now()`/random saat render awal) |
| Observabilitas | `agent_runs`, `tool_traces`, `limit_audit_log`, `audit_logs`; log error tanpa membocorkan data sensitif |
| Bahasa | UI dan pesan error utama bahasa Indonesia; jawaban agen polos tanpa Markdown/emoji |

---

## 9. Definisi Selesai (Definition of Done)

Fitur dianggap selesai bila:

1. Semua acceptance criteria P0 di bagian 7 lulus.
2. `npx tsc --noEmit`, `npm run lint`, `npm run build` lulus.
3. Test unit/contract yang relevan ditambahkan dan lulus (lihat `TESTING-QA.md`).
4. Snapshot workspace dan SSE `canvas_updated` memakai bentuk target `{ canvases, components, links }`.
5. Tidak ada jalur aktif yang memanggil template canvas lama (`apply_template`, tab template).
6. Perubahan skema memiliki file migrasi Drizzle + RLS + pembaruan skema dokumentasi.
7. Dokumen di `docs/use-tool/` dan mirror `docs/use-tool/` di root tetap sinkron.

---

## 10. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Model mengarang angka di props | Melanggar prinsip deterministik | Skema tool ketat; `props` hanya konfigurasi; resolver mengisi `data`; test guard |
| Link menimbulkan siklus/loop resolusi | Render tak berujung | Validasi DAG di service + unique incoming port + test |
| Migrasi `canvas_widgets` ke `canvas_components` kehilangan data | Kanvas lama hilang | Migrasi bertahap dengan mapping tipe dan uji di staging |
| Perubahan layout bertabrakan dengan update agen | UX membingungkan | Stack undo klien di-reset saat `canvas_updated`; simpan versi/urutan atomik |
| Admin dashboard membuka data bisnis | Pelanggaran privasi | Query admin hanya tabel akun/kuota; test larangan referensi tabel workspace |
| Kuota bocor saat concurrent | Over-use | `pg_advisory_xact_lock` + transaksi reservasi/rekonsiliasi |
