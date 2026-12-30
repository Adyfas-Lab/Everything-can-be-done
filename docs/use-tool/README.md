# Paket Perencanaan `use-tool` — Athena

> **Wajib dibaca sebelum implementasi.** Folder ini adalah paket dokumen perencanaan untuk pengembangan Athena fase berikutnya: agen yang membangun dan mengoperasikan komponen UI + multi-frame canvas lewat tool, di atas Supabase (auth, database, storage), kuota/limit, dashboard admin, serta dataset komponen yang lengkap.
>
> Dokumen di folder ini adalah **desain target dan kontrak kerja**, bukan klaim bahwa semuanya sudah terimplementasi. Setiap dokumen membedakan kondisi **Sekarang** dan **Target**. Pembuatan nama function dan penulisan code semuanya bertulisan bahsa inggris karena itu kontraknya, jadi jika ada planning yang menyebutkan membuat kode dengan penulisan bahasa selain bahasa inggris maka ubah jadi bahasa inggris karena dokumen ini mutlak peraturan.

  
## 1. Tujuan Paket

Folder ini disiapkan agar implementer (teman Tuan) bisa langsung bekerja tanpa menebak-nebak:

1. Memahami produk, alur, dan batasan.
2. Memahami arsitektur sistem dan pembagian lapisan.
3. Mengetahui kontrak agent, tool, guard, HITL, SSE, dan resolver.
4. Mengetahui daftar lengkap komponen UI yang boleh dibuat AI beserta data dan prop-nya.
5. Mengetahui model data Supabase, RLS, auth, user management, limit, dan dashboard.
6. Mengetahui urutan implementasi, acceptance criteria, dan cara menguji.

---

## 2. Kondisi Sekarang vs Target


| Area       | Sekarang (kode di `main/`)                                                              | Target (dokumen ini)                                                                       |
| ---------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Framework  | Next.js 16 App Router + React 19 + TypeScript strict + Tailwind v4                      | Sama                                                                                       |
| Database   | Supabase Postgres + Drizzle, 22 tabel, RLS, storage privat, checkpointer Postgres       | Sama, ditambah tabel canvas baru                                                           |
| Auth       | Supabase SSR auth, `profiles.role` (`user`/`admin`), provisioning akun                  | Sama, dilengkapi alur login/register yang benar                                            |
| Kuota      | `user_limits`, `usage_daily`, `limit_audit_log`, reservasi token + run, `/api/me/usage` | Sama, dirapikan dan didokumentasikan                                                       |
| Admin      | `/admin/users`, `/admin/users/[userId]`, edit limit via server action                   | Ditambah overview `/admin` dan dashboard metrik                                            |
| Agent      | LangGraph `StateGraph`, 14 tool, guard, HITL `interrupt`/resume, SSE                    | Tool canvas/komponen baru, manifest komponen, tanpa template                               |
| Canvas     | Satu canvas per workspace, template + widget (`kartu`/`tabel`/`grafik_batang`/`usulan`) | Banyak frame per workspace, komponen dari manifest, koneksi antar-frame, auto-layout, undo |
| UI         | `/workspace` welcome view + `/workspace/[threadId]/[projectName]` canvas                | Board frame + connector + reorder/undo, tanpa tab template                                 |
| Komponen   | 9 tipe widget + 5 template React                                                        | 9 tipe widget dipertahankan + 1 `input_field`, template dihapus dari jalur aktif           |
| Data angka | Engine deterministik `decimal.js`, dataset berversi                                     | Sama, ditambah propagasi nilai input antar-frame (bukan angka LLM)                         |


---

## 3. Urutan Baca

### Semua orang (wajib)

1. `README.md` (dokumen ini)
2. `PRD.md` — produk, alur, ruang lingkup, acceptance
3. `ARCHITECTURE.md` — gambaran sistem menyeluruh

### Implementer backend / agent

4. `AGENT-TOOL-UI-CONTRACT.md` — kontrak inti
5. `COMPONENT-CATALOG.md` — manifest komponen + sumber data
6. `DATA-MODEL.md` — skema Supabase + RLS + migrasi
7. `USER-MANAGEMENT.md`
8. `QUOTA-LIMITS.md`
9. `API-CONTRACT.md`
10. `SECURITY.md`

### Implementer frontend

4. `AGENT-TOOL-UI-CONTRACT.md` — kontrak snapshot & event
5. `COMPONENT-CATALOG.md` — komponen + props + layout
6. `API-CONTRACT.md`
7. `ADMIN-DASHBOARD.md`
8. `QUOTA-LIMITS.md` (bagian UI pemakaian)

### QA / reviewer

4. `TESTING-QA.md`
5. `SECURITY.md`
6. `ROADMAP.md`
7. Semua kontrak terkait

---

## 4. Peta Dokumen


| File                        | Isi utama                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------- |
| `README.md`                 | Pintu masuk, peta dokumen, keputusan inti, aturan wajib                                           |
| `PRD.md`                    | Masalah, persona, ruang lingkup P0/P1, alur, kebutuhan fungsional, metrik, definisi selesai       |
| `ARCHITECTURE.md`           | Diagram sistem, tech stack, lapisan, runtime agent, subsistem canvas, deployment                  |
| `AGENT-TOOL-UI-CONTRACT.md` | Kontrak agent → tool → dataset → canvas → UI, daftar tool, guard, HITL, SSE, resolver, frame/link |
| `COMPONENT-CATALOG.md`      | Dataset lengkap 10 komponen: kegunaan, props, bentuk data, sumber, port, layout, contoh           |
| `DATA-MODEL.md`             | ERD, skema tabel Supabase, DDL target canvas, RLS, index, migrasi, retensi                        |
| `USER-MANAGEMENT.md`        | Auth Supabase, profil, role, provisioning, status akun, aksi admin                                |
| `QUOTA-LIMITS.md`           | Model limit, default, enforcement, usage, error code, override admin                              |
| `ADMIN-DASHBOARD.md`        | Spesifikasi dashboard admin dan halaman pemakaian                                                 |
| `API-CONTRACT.md`           | Endpoint, request/response, SSE, error, snapshot canvas                                           |
| `SECURITY.md`               | Threat model, authz, RLS, upload, prompt injection, secrets, audit                                |
| `ROADMAP.md`                | Fase implementasi, dependency, acceptance, risiko, handoff                                        |
| `TESTING-QA.md`             | Strategi test, matriks unit/contract/E2E/security, checklist                                      |
| `SETUP-AWAL.md`             | Setup lokal, env, migrasi, seed, perintah, troubleshooting                                        |
| `MEKANISME-SISTEM.md`       | Penjelasan naratif cara kerja sistem untuk presentasi/stakeholder                                 |


---

## 5. Keputusan Inti yang Mengikat

1. **Nama produk adalah Athena.** Sumber kebenaran: `main/lib/brand.ts` (`APP_NAME`). Jangan memakai nama lain.
2. **AI tidak menulis kode React/HTML/CSS dan tidak mengarang angka.** AI hanya memilih tool dan argumen terstruktur; angka berasal dari engine deterministik `decimal.js`.
3. **Manifest komponen adalah satu sumber kebenaran.** `COMPONENT_CATALOG` (dan manifest sumber data) menentukan tipe, props, sumber yang cocok, port, layout default, dan kebutuhan approval. Renderer registry wajib lengkap untuk semua tipe.
4. **Tidak ada template di jalur aktif.** Canvas dimulai kosong; AI membangun frame dan komponen lewat tool. Template React lama dihapus dari alur, komponen widget yang sudah teruji dipertahankan.
5. **Satu workspace = satu container multi-frame.** Tabel `canvases` menyimpan banyak frame per workspace. Tidak ada navbar multi-canvas.
6. **Koneksi antar-frame mengalirkan data satu arah (DAG).** `input_field` mengeluarkan nilai; link mengirim ke port komponen lain; siklus ditolak. Nilai input adalah data user, bukan angka LLM.
7. **Layout dihitung engine, bukan piksel dari AI.** AI hanya memberi urutan/ukuran (`penuh`/`setengah`/`sepertiga`/`setelah_id`). User bisa reorder komponen dan undo; layout dipersist.
8. **HITL tidak boleh dilewati.** `tanya_pengguna` dan `terapkan_perubahan` memakai `interrupt`; eksekusi perubahan bisnis hanya setelah keputusan user yang tersimpan.
9. **Semua data user diisolasi per `workspace_id`.** RLS Supabase adalah lapisan tambahan; backend tetap memeriksa kepemilikan secara eksplisit.
10. **Semua output model divalidasi.** Zod + allowlist tool + guard + manifest + kepemilikan workspace + batas rekursi.
11. **Kuota dan status akun ditegakkan sebelum run.** Limit harian/bulanan dalam WIB, limit run, `max_output_tokens`, dan `is_active`.
12. **Dokumen dicerminkan.** Salinan kanonik ada di `Everything-can-be-done/docs/use-tool/` dan mirror di `docs/use-tool/`. Jika mengubah satu, ubah pasangannya.

---

## 6. Aturan Wajib untuk Implementer

- Baca `main/AGENTS.md` dan dokumen ini sebelum mengubah kode.
- Jangan menambah tool yang mengeksekusi kode/SQL/HTML dari model (`execute_javascript`, `run_sql_from_model`, `render_custom_html`, dll.).
- Jangan menaruh angka bisnis di `props` komponen atau di teks jawaban sebagai sumber data.
- Jangan memanggil tool bisnis yang butuh approval tanpa `interrupt`.
- Jangan mengimpor modul frontend (`components/`, React) dari backend.
- Jangan menambah tipe komponen tanpa memperbarui manifest, sumber data, resolver, renderer, dan dokumentasi.
- Jangan menambah tabel/kolom yang berisi data user tanpa `workspace_id`, RLS, dan validasi backend.
- Jangan mengubah dokumen ini tanpa memperbarui mirror-nya.

---

## 7. Istilah Singkat


| Istilah        | Arti                                                                 |
| -------------- | -------------------------------------------------------------------- |
| Workspace      | Ruang data milik satu akun; batas isolasi utama                      |
| Container      | Area kanvas tempat banyak frame ditampilkan                          |
| Frame / kanvas | Satu halaman/kanvas di dalam container (`canvases`)                  |
| Komponen       | Widget UI yang dirender dari manifest (`metric_card`, `table`, dst.) |
| Sumber data    | Kunci referensi data deterministik, mis. `estimasi.per_produk`       |
| Dataset        | Hasil perhitungan engine yang disimpan berversi di `datasets`        |
| Port           | Titik masuk/keluar nilai pada komponen untuk koneksi antar-frame     |
| Link           | Koneksi satu arah dari port keluar ke port masuk                     |
| Resolver       | Fungsi backend yang mengubah referensi menjadi data siap render      |
| Tool           | Fungsi yang dipanggil agent (analisis, file, HITL, canvas)           |
| HITL           | Human-in-the-loop: jeda untuk pertanyaan atau persetujuan user       |
| Run            | Satu eksekusi agent (pesan atau resume) tercatat di `agent_runs`     |


---

## 8. Lokasi Kode Acuan


| Kebutuhan                   | Lokasi                                                         |
| --------------------------- | -------------------------------------------------------------- |
| App Next.js                 | `main/app/`                                                    |
| Komponen UI                 | `main/components/`                                             |
| Agent + tool                | `main/lib/agent/`                                              |
| Engine deterministik        | `main/lib/analysis/`                                           |
| Kontrak & manifest komponen | `main/lib/ai-ui/`                                              |
| Database schema & service   | `main/lib/db/`, `main/lib/db/schema/`, `main/lib/db/services/` |
| Kuota                       | `main/lib/quota/`, `main/lib/db/schema/quota.ts`               |
| Auth                        | `main/lib/auth/`, `main/lib/supabase/`, `main/proxy.ts`        |
| Admin                       | `main/app/admin/`                                              |
| Migrasi Drizzle             | `main/drizzle/`                                                |
| Test                        | `main/lib/__tests__/`                                          |


---

## 9. Dokumen Terkait di Luar Folder Ini

Dokumen lama yang masih relevan sebagai referensi history/konteks:

- `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/MEKANISME-SISTEM.md`
- `docs/SETUP-AWAL.md`
- `docs/AGENT-TOOL-UI-CONTRACT.md`

Jika terjadi konflik, **dokumen di folder `use-tool/` yang menjadi acuan target terbaru**.

---

## 10. Definition of Done Paket Perencanaan

Paket dianggap cukup untuk implementasi bila:

- Semua file di peta dokumen ada dan saling merujuk.
- Setiap fitur memiliki kontrak input/output dan acceptance criteria.
- Data model dan RLS mencakup seluruh tabel baru.
- Alur agent, tool, guard, HITL, dan SSE terdokumentasi.
- Katalog komponen memuat seluruh tipe beserta props, sumber, port, layout, dan contoh.
- Ada urutan implementasi dan strategi pengujian yang bisa langsung dieksekusi.