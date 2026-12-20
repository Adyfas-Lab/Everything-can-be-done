# ROADMAP — Athena: Implementasi Tooling UI & Multi-Frame Canvas

| Field | Isi |
|---|---|
| Status | Rencana implementasi **target** di atas baseline kode `main/` |
| Baseline | Data layer 4B (22 tabel, RLS, Storage privat, kuota WIB, admin `/admin/users`), welcome view `/workspace`, route kanvas, sidebar presentasional, 14 tool + HITL + SSE, test Vitest 7 suite |
| Kode acuan | `main/lib/ai-ui/*`, `main/lib/agent/*`, `main/lib/db/*`, `main/components/*`, `main/app/*` |
| Dokumen terkait | `PRD.md`, `ARCHITECTURE.md`, `AGENT-TOOL-UI-CONTRACT.md`, `COMPONENT-CATALOG.md`, `DATA-MODEL.md`, `API-CONTRACT.md`, `TESTING-QA.md`, `SECURITY.md` |

> **Cara pakai:** kerjakan fase berurutan sesuai dependency; setiap fase punya deliverable, file utama, dan acceptance yang bisa diuji. Fase boleh dikerjakan paralel hanya bila dependency terpenuhi (lihat §2).

---

## 1. Ringkasan Fase

| Fase | Nama | Fokus | Dependency | Status mulai |
|---|---|---|---|---|
| P0 | Baseline & Auth | Stabilkan kode yang ada; form login/register/logout fungsional | — | Sebagian sudah ada (data layer, welcome UI); auth pages belum |
| P1 | Skema & Migrasi Kanvas | `canvases` multi-frame, `canvas_components`, `canvas_links`, RLS, migrasi data | P0 | Belum |
| P2 | Manifest, Service & Resolver | `COMPONENT_CATALOG` lengkap, validasi props, layout engine, DAG link, snapshot target | P1 | Belum |
| P3 | Agent Tools & Prompt | Tool kanvas baru, hapus alur template, guard, SSE `canvas_updated` baru | P2 | Belum |
| P4 | API Contract | Snapshot target di `/api/workspace`, aksi `save_layout`/`set_input_value`, hapus `apply_template`, kode error baru | P2 | Belum |
| P5 | UI Multi-Frame | Board frame, connector, renderer `input_field`, reorder/undo/redo, welcome → kanvas | P3, P4 | Belum |
| P6 | Admin Overview & Pemakaian | `/admin` overview, polish dashboard, ringkasan pemakaian pengguna | P4 | Belum |
| P7 | Hardening, Test & Rilis | Test target, audit keamanan, dokumentasi mirror, build/deploy | Semua | Belum |

> P6 sebagian bisa berjalan paralel dengan P5 karena hanya menyentuh area admin. P2/P4 saling dekat; kontrak tipe snapshot sebaiknya disepakati sebelum menulis resolver.

---

## 2. Dependency & Urutan

```mermaid
flowchart LR
  P0[P0 Baseline & Auth] --> P1[P1 Skema & Migrasi]
  P1 --> P2[P2 Manifest, Service, Resolver]
  P1 --> P4[P4 API Contract]
  P2 --> P3[P3 Agent Tools & Prompt]
  P2 --> P5[P5 UI Multi-Frame]
  P4 --> P5
  P3 --> P5
  P4 --> P6[P6 Admin Overview & Usage]
  P5 --> P7[P7 Hardening, Test, Rilis]
  P6 --> P7
  P3 --> P7
```

Aturan penting:
- **Jangan** menulis tool/UI yang mengandalkan snapshot target sebelum P2 menetapkan tipe `ResolvedCanvasComponent`, `CanvasFrame`, dan `CanvasLink`.
- **Jangan** menjalankan migrasi data produksi sebelum backup & uji staging (P1).
- Setiap fase selesai harus: `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm test` (test yang relevan) lulus.

---

## 3. P0 — Baseline & Auth

### Deliverable
- Kode saat ini tetap lulus `tsc`, `lint`, `build`, 7 suite test.
- Halaman `/auth/login` dan `/auth/register` fungsional (Supabase Auth email/password, redirect `next` relatif aman, logout dari UI/panel akun).
- `/` diarahkan ke `/workspace` (atau placeholder diganti redirect).
- Pastikan `resolveAccountContext` **tidak** membuat frame/template awal? (lihat catatan: perubahan ini menyentuh `provisionAccount`, bisa dikerjakan di P1 bersama migrasi agar tidak ada baris `canvases` lama).

### File utama
- `app/auth/login/page.tsx`, `app/auth/register/page.tsx` (atau + server action).
- `lib/supabase/server.ts`, `lib/supabase/proxy.ts`, `lib/auth/server.ts`, `lib/auth/admin.ts`.
- `app/workspace/page.tsx`, `app/workspace/[threadId]/[projectName]/page.tsx` (verifikasi routing).

### Acceptance
- [ ] Register → user Auth + `profiles`, `user_limits` default, `workspaces`, `fee_rules` terbentuk; tidak ada `canvases` (jika provisioning diubah di fase ini) atau sesuai keputusan P1.
- [ ] Login sukses → `/workspace` atau `next` relatif internal; URL eksternal ditolak.
- [ ] Logout → `/workspace` redirect ke login; API mengembalikan `401 UNAUTHENTICATED`.
- [ ] `/admin/users` sebagai non-admin → 404; belum login → redirect login.
- [ ] `npm test` 7 suite lulus; build sukses dengan `cacheComponents: true`.

### Risiko
- Form auth yang salah menangani cookie SSR dapat menyebabkan redirect loop; uji dengan `proxy.ts` tetap aktif.

---

## 4. P1 — Skema & Migrasi Kanvas

### Deliverable
1. Ubah schema Drizzle (`lib/db/schema/workspace.ts` atau `canvas.ts` baru):
   - `canvases`: hapus `template_id`; hapus unique `workspace_id`; tambah `description text`, `position integer not null default 0` (nama kolom internal; di API dipetakan ke `nama/deskripsi/urutan`), `created_by uuid → profiles.id set null`; check `trim(name) > 0`, `position >= 0`.
   - `canvas_components` baru (kolom + constraint §3.2 `DATA-MODEL.md`: `id`, `canvas_id`, `workspace_id`, `component_type`, `title`, `source_key`, `props jsonb`, `input_value jsonb`, `position`, `size`, `created_by`, `created_at`, `updated_at`; check tipe 10 komponen, ukuran enum, `input_value` hanya untuk `input_field` dan bertipe number/string, `source_key` null atau non-kosong; index `(canvas_id, position)`, `(workspace_id)`).
   - `canvas_links` baru (kolom + constraint §3.3: FK cascade, unique edge `(source_component_id, source_port, target_component_id, target_port)`, unique incoming `(target_component_id, target_port)`, check no self-link, index workspace/source/target).
   - Hapus `canvas_widgets` setelah migrasi data.
2. Migrasi SQL (Drizzle generate + file RLS terpisah):
   - Backfill `canvas_components` dari `canvas_widgets` dengan mapping tipe: `kartu → metric_card`, `tabel → table`, `grafik_batang → bar_chart`, `usulan → action_proposal`; salin `title`, `source_key`, `position`, `workspace_id`, `canvas_id`; `size` default manifest; `props` hanya field yang diizinkan (jangan pindahkan angka); `input_value = null`.
   - Aktifkan RLS `canvas_components`, `canvas_links` + policy owner select/insert/update/delete; hapus policy `canvas_widgets` setelah drop.
3. Update `provisionAccount` agar tidak membuat baris `canvases` default (kanvas mulai kosong).
4. Hapus `applyTemplateToWorkspace`/template flow dari jalur aktif (service, seed demo, agent) — atau tandai mati dan hapus setelah P3 selesai; **jangan** biarkan tool aktif memanggilnya.

### File utama
- `lib/db/schema/workspace.ts` / `canvas.ts` + `schema/index.ts` + `schema/datasets.ts` (drop `canvasWidgets`).
- `lib/db/services/account.ts`, `lib/db/services/seed.ts`, `lib/db/services/analysis.ts` (hapus/tarik template).
- `lib/db/services/workspace.ts` (`buildWorkspaceSnapshot` bentuk target), `lib/db/repositories/workspaces.ts` (load data termasuk canvas/components/links).
- `drizzle/0003_*.sql`, `drizzle/0004_*.sql` (RLS).

### Acceptance
- [ ] `npm run db:generate` menghasilkan migrasi ter-review; `npm run db:check` lulus; migrasi jalan di staging berisi data lama.
- [ ] Jumlah frame = jumlah workspace lama (1 per workspace), jumlah komponen = jumlah widget lama, tidak ada `input_value` terisi, `canvas_widgets` ter-drop.
- [ ] Test `security-ops` diperbarui: jumlah tabel baru, RLS aktif, trigger tetap.
- [ ] Workspace baru setelah provisioning: `GET /api/workspace` mengembalikan `canvases: []`, `components: []`, `links: []`.
- [ ] Rollback plan terdokumentasi (backup tabel sebelum drop).

### Risiko
- Mapping `source_key` lama ke kunci baru bisa berbeda; verifikasi daftar `SUMBER_VALID` lama vs katalog sumber baru (12 kunci eksisting + 4 target). Bila ada yang tidak terpetakan, kosongkan `source_key` agar komponen berstatus `empty` daripada salah angka.

---

## 5. P2 — Manifest, Service & Resolver

### Deliverable
1. **Manifest lengkap** (`lib/ai-ui/catalog.ts`):
   - 10 tipe komponen dengan `label`, `description`, `expectedShape`, `goodFor`, `avoidWhen`, `acceptedSources`, `requiresApproval`, `priority`, `defaultSize`, `configProps` (nama/tipe/wajib/default/validasi), `resolvedDataShape`, `inputs`/`outputs` port, `renderer`. Bentuk persis ada di `COMPONENT-CATALOG.md` §1.
   - `SOURCE_CATALOG`: 16 kunci sumber (12 eksisting + `penjualan.tren_harian`, `rekonsiliasi.perbandingan`, `eksekutif.narasi`, `provenance.workspace`); bentuk data & komponen kompatibel.
   - `configProps` tervalidasi Zod; `input_field` props: `input_type: number|text|select`, `label?`, `placeholder?`, `min?`, `max?`, `step?`, `options?: {label,value}[]`, `unit?`, `help_text?`.
2. **Schemas & layout** (`lib/ai-ui/schemas.ts`, `layout.ts`):
   - Validasi manifest komponen saat baca/tulis; normalisasi `props`; layout responsif grid 12/8/1 kolom dari urutan + `size` (`penuh`/`setengah`/`sepertiga` + 4 kolom kompatibilitas lama bila perlu); tidak ada posisi piksel dari AI.
3. **Domain service kanvas** (`lib/db/services/canvas.ts`):
   - `createCanvas`, `listCanvases` (frame + komponen + link), `updateCanvas` (opsional), `deleteCanvas` (opsional P1).
   - `addComponent` (validasi tipe/sumber/props/ukuran/`setelah_id`; `input_field` tanpa sumber & `input_value=null`; komponen tanpa sumber hanya untuk `metric_card`/`comparison` yang akan menerima link), `updateComponent` (patch tervalidasi; cek kompatibilitas link saat ganti tipe/sumber; `input_value` tidak dapat diubah lewat tool), `deleteComponent` (cascade link), `moveComponent` (`setelah_id` atau `ke_urutan` 0-based; normalisasi posisi satu frame).
   - `setInputValue` (hanya `input_field`; validasi `input_type`; tolak `COMPONENT_READONLY` bila menerima link).
   - `connectComponents` (validasi §3.3 `AGENT-TOOL-UI-CONTRACT.md`: ownership, self-loop, port terdaftar, shape cocok, target port belum terisi, tolak siklus, duplikat), `disconnectLink`.
   - `saveLayout` (`order` harus tepat seluruh komponen frame; normalisasi `position` 0..n-1).
   - Semua mutasi dalam transaksi + `lockWorkspace`; batas resource (frame/komponen/link).
4. **Resolver** (`lib/ai-ui/resolver.ts`):
   - Input: `WorkspaceData`/data DB (`canvases`, `canvas_components`, `canvas_links`, `datasets`, `products`/`files`/actions/selfCheck) → output `{ canvases, components, links }` ter-resolve.
   - Validasi manifest tiap komponen; resolve `source_key` deterministik; topologis DAG; salin port output → port target (`metric_card.value`, `comparison.left_value`/`right_value`, `input_field.value` read-only mirror); layout responsif; status `ready|empty|error`; label provenance ("dari input").
   - Snapshot lama dihapus (`activeTemplateId`, `templates`, `canvas`).
5. **Router `tambah_komponen` dll.** belum diekspos ke agent di fase ini (P3), tetapi fungsi service siap dipakai.

### File utama
- `lib/ai-ui/catalog.ts` (perluas), `schemas.ts`, `layout.ts`, `resolver.ts`, `registry.ts` (tambah `input_field`).
- `lib/db/services/canvas.ts` (baru), `lib/db/repositories/canvas.ts` (baru).
- `lib/db/services/workspace.ts` (snapshot target), `lib/analysis/types.ts` (tipe pendukung; hati-hati jangan campur aduk tipe template lama).
- Test: `lib/__tests__/canvas.test.ts` (baru), `catalog.test.ts`.

### Acceptance
- [ ] Test katalog: 10 tipe manifest ↔ registry renderer ↔ tipe renderer; setiap tipe punya `configProps`, `resolvedDataShape`, `inputs`/`outputs`, `defaultSize`.
- [ ] Test resolver: sumber valid → `ready` + data benar; sumber kosong → `empty` (bukan 0); sumber tidak cocok → `error`/validasi tolak.
- [ ] Test link: DAG valid, siklus langsung/tidak langsung ditolak `LINK_CYCLE`, shape mismatch `LINK_SHAPE_MISMATCH`, target terisi `LINK_TARGET_OCCUPIED`, self-link ditolak, duplikat ditolak.
- [ ] Test mirror: `input_field` yang menerima link menampilkan nilai sumber dan `setInputValue` ditolak `COMPONENT_READONLY`; hapus link mengembalikan input ke nilai asli.
- [ ] Test layout: urutan + size → `columnSpan/rowSpan` deterministik untuk desktop/tablet/mobile.
- [ ] Tidak ada angka bisnis yang diterima lewat `props`/tool (test guard/skema).

### Risiko
- Perbedaan tipe data `source_key` lama vs baru dapat memecah kompatibilitas; gunakan tabel matriks `COMPONENT-CATALOG.md` §4.3 sebagai acuan dan test.
- Resolver harus efisien (hindari N+1 query): muat snapshot workspace sekali di service.

---

## 6. P3 — Agent Tools & Prompt

### Deliverable
1. **Tool baru** di `lib/agent/tools.ts` (21 tool final):
   - Retain: `perbarui_rencana`, `tanya_pengguna`, `muat_data_demo`, `baca_file`, `petakan_kolom`, `simpan_hpp`, `hitung_estimasi_laba`, `cocokkan_income`, `jalankan_analisis` (tanpa template), `verifikasi_hasil`, `usulkan_tindakan`, `terapkan_perubahan`.
   - Baru: `daftar_komponen`, `buat_kanvas`, `daftar_kanvas`, `tambah_komponen`, `ubah_komponen`, `hapus_komponen`, `pindah_komponen`, `hubungkan_kanvas`, `putus_hubungan`.
   - Hapus: `buat_kanvas` versi template, `ubah_widget`, `analisis_bisnis`.
2. **Skema argumen Zod** untuk setiap tool sesuai `AGENT-TOOL-UI-CONTRACT.md` §3; binding ke `AGENT_TOOLS`; `TOOLS_BY_NAME`/`TOOL_ALLOWLIST` otomatis mengikuti.
3. **Guard** `periksaTool`:
   - Tool kanvas: validasi manifest/ownership dilakukan di service (lempar `AppApiError` relevan); guard memastikan konteks workspace ada dan `componentId`/`canvasId` milik workspace.
   - `daftar_komponen` tidak menyentuh DB bisnis.
   - `tambah_komponen`: `input_field` tidak punya `sumber`; tipe/sumber sesuai manifest; `props` tervalidasi.
   - Guard tetap untuk alur file/HPP/estimasi/rekonsiliasi/approval.
4. **Tools node & SSE** (`lib/agent/graph.ts`, `lib/agent/trace.ts`):
   - `CANVAS_MUTATING_TOOLS` = `{buat_kanvas, tambah_komponen, ubah_komponen, hapus_komponen, pindah_komponen, hubungkan_kanvas, putus_hubungan}`.
   - Setelah tool sukses: muat snapshot target (`loadWorkspaceSnapshot`) → resolve → emit `canvas_updated { canvases, components, links }`.
   - `run_completed`: hapus `active_template_id`.
   - `AgentRunResult`: ganti `canvas`/`activeTemplateId` dengan snapshot target `canvases/components/links`.
5. **Prompt sistem** (`lib/agent/model.ts`): perbarui instruksi agar AI:
   - Memanggil `daftar_komponen` bila ragu memilih tipe/sumber.
   - Membuat frame via `buat_kanvas`, komponen via `tambah_komponen`, memakai `source_key` valid; tidak pernah menulis angka bisnis sebagai sumber.
   - Menghubungkan input ke target dengan `hubungkan_kanvas`; tidak mengisi `input_value`.
   - Tidak memakai template.
6. **State agent** (`lib/agent/state.ts`): ganti `canvasSummary`/`datasetRefs` bila perlu mengikuti struktur baru (mis. ringkasan kanvas multi-frame), tanpa memecah kontrak resume/checkpoint.
7. **Seed demo / workspace service**: `seedDemoWorkspaceDb` tidak lagi membuat canvas/template; hanya data bisnis + dataset. `muat_data_demo` tetap hanya mengisi data.

### File utama
- `lib/agent/tools.ts`, `lib/agent/graph.ts`, `lib/agent/trace.ts`, `lib/agent/state.ts`, `lib/agent/model.ts`.
- `lib/db/services/workspace.ts`, `lib/db/services/seed.ts`, `lib/db/services/analysis.ts`.
- `lib/db/services/approvals.ts` (tetap; pastikan `recomputeAllInTx` tidak bergantung template).
- Test: `lib/__tests__/agent-contract.test.ts` (perluas), `lib/__tests__/agent-tools.test.ts`.

### Acceptance
- [ ] Daftar tool di `AGENT_TOOLS` tepat 21 tool; tidak ada `analisis_bisnis`/`ubah_widget`; test allowlist.
- [ ] Skenario mock/LLM: prompt "buat 2 frame + input + link" → 2 frame, komponen, link tersimpan; `canvas_updated` membawa snapshot target; tidak ada template.
- [ ] Guard menolak: `tambah_komponen` tipe asal, sumber tidak cocok, `input_field` dengan sumber, `hubungkan_kanvas` siklus, `pindah_komponen` lintas frame.
- [ ] SSE event sequence valid; `run_completed` tanpa `active_template_id`; `lib/sse.ts` + tipe `AgentSseEvent` sinkron.
- [ ] `test agent-contract` lulus; resume question/approval tetap berfungsi.

### Risiko
- Perubahan bentuk `canvas_updated` memecah klien lama; selesaikan bersamaan dengan P4/P5 sebelum deploy.
- Prompt sistem yang terlalu panjang menaikkan token; jaga ringkas dan uji mode mock/LLM.

---

## 7. P4 — API Contract

### Deliverable
1. **Snapshot target** di `GET /api/workspace` dan semua respons `POST /api/workspace`:
   `{ workspaceId, canvases, components, links, feeRule, files, pendingActions, auditLogs, selfCheck }`. Hapus `activeTemplateId`, `templates`, `canvas`.
2. **Aksi `/api/workspace`**:
   - Hapus `apply_template` dari skema & handler.
   - Tambah `save_layout`: `{ workspaceId?, action, canvasId, order: string[] }` → validasi `LAYOUT_INVALID`/`VALIDATION_ERROR`; respons snapshot target.
   - Tambah `set_input_value`: `{ workspaceId?, action, componentId, value }` → validasi tipe/range/opsi; `COMPONENT_READONLY` bila mirror; respons snapshot target.
   - Pertahankan `seed_demo`, `decide_action`, `undo_audit` dengan respons snapshot target.
3. **Error code** di `lib/api-error.ts`: tambah `CANVAS_NOT_FOUND`, `COMPONENT_NOT_FOUND`, `LINK_NOT_FOUND`, `COMPONENT_INCOMPATIBLE`, `INVALID_PORT`, `LINK_SHAPE_MISMATCH`, `LINK_TARGET_OCCUPIED`, `LINK_CYCLE`, `COMPONENT_READONLY`, `LAYOUT_INVALID`; petakan status (404/409/400) sesuai `API-CONTRACT.md` §9.
4. **Route agent**: `POST /api/agent` hasil `AgentRunResult` bentuk target; `POST /api/agent/stream` tidak berubah alur pre-flight/error.
5. **`/api/me/usage`** dipertahankan (sudah ada) dan pastikan respons sesuai `QUOTA-LIMITS.md` §5.
6. Dokumentasi/kontrak klien: perbarui tipe di `lib/types` (jika ada) dan `lib/sse.ts`.

### File utama
- `app/api/workspace/route.ts`, `lib/api-error.ts`, `lib/agent/trace.ts`, `lib/sse.ts`.
- `lib/db/services/canvas.ts` (dipakai route), `lib/db/services/workspace.ts`.

### Acceptance
- [ ] `GET /api/workspace` workspace baru → `canvases: []`, `components: []`, `links: []`, tanpa field template.
- [ ] `POST save_layout` dengan order benar mengubah urutan persist; order salah → `LAYOUT_INVALID` 400; refresh menampilkan urutan baru.
- [ ] `POST set_input_value` valid → nilai tersimpan & snapshot men-stream nilai lewat link; mirror → 409 `COMPONENT_READONLY`; tipe salah → 400 `VALIDATION_ERROR`.
- [ ] `POST apply_template` → 400 `VALIDATION_ERROR`.
- [ ] `POST /api/agent/stream` pre-flight gagal → respons JSON error (bukan SSE); event stream sesuai `API-CONTRACT.md` §5.
- [ ] Test kontrak API (unit/service + route handler) ditambahkan.

### Risiko
- `POST /api/workspace` 64 KB cukup untuk `save_layout`; jangan mengirim snapshot besar di request.
- Semua route tetap tanpa ekspor `runtime`/`dynamic` (Next 16 `cacheComponents`).

---

## 8. P5 — UI Multi-Frame

### Deliverable
1. **Welcome → kanvas**:
   - `app/workspace/page.tsx` tetap welcome view; submit prompt membuat/memilih thread (atau membuat thread saat request pertama), navigasi ke `/workspace/{threadId}/{projectName}`, kirim prompt awal via `/api/agent/stream`.
   - "New chat" kembali ke `/workspace`.
   - `app/workspace/[threadId]/[projectName]/page.tsx` memuat snapshot (server fetch/klien) dan menampilkan `CanvasWorkspace` yang terhubung ke API.
2. **Board multi-frame**:
   - `CanvasWorkspace` menampilkan banyak `CanvasFrame` dalam satu container (grid/scroll, tanpa navbar template).
   - `canvas_updated` SSE mengganti state `{ canvases, components, links }`.
   - Render `components` sesuai registry: 9 widget yang ada + renderer baru `InputFieldWidget` (`components/ai/widgets/InputFieldWidget.tsx`).
   - Layout responsif dari `layout` server; styling mempertahankan palette putih/biru/hitam dan sidebar kaca mengambang.
3. **Input field**:
   - Render `number | text | select` sesuai `props.input_type`; label, unit, placeholder, min/max/step, options, help text.
   - Perubahan nilai (blur/debounce) → `POST /api/workspace { action: "set_input_value" }`; state loading/error; pertahankan nilai jika gagal.
   - Bila `read_only`/`linked_from` ada → tampilkan sebagai mirror read-only dengan label "dari input".
4. **Connector layer**:
   - SVG overlay menggambar link dari elemen sumber (port `.value`) ke target (`value`/`left_value`/`right_value`), dengan label sumber→target; responsif saat resize/scroll; aksesibel (daftar link teks/tombol putus opsional).
   - Link dikelola dari snapshot; tidak ada pembuatan link manual oleh user di v1 (dibuat AI), tetapi tampilkan koneksi dengan jelas.
5. **Reorder & undo/redo**:
   - Tombol naik/turun per komponen dalam frame (atau drag opsional); stack undo/redo sisi klien; panggil `save_layout` (optimistis + rollback saat gagal).
   - Stack di-reset saat `canvas_updated` baru dari agen (`canvas_updated` adalah kebenaran server).
   - Tampilkan status loading/error/empty (`Belum ada frame`, `Belum ada komponen`).
6. **HITL UI** (sebagian sudah ada di `WorkspaceSidebar`/komponen lama — verifikasi):
   - `input_required` → panel pertanyaan, kirim resume `{ kind: "question", ... }` via `/api/agent/stream`.
   - `approval_required` → panel setuju/ubah/tolak, kirim `decide_action` atau resume approval.
7. **Aksesibilitas & branding**:
   - `aria-label` tombol reorder/undo, fokus terlihat, `prefers-reduced-motion` untuk animasi, semua teks UI bahasa Indonesia, `APP_NAME` untuk brand.

### File utama
- `app/workspace/page.tsx`, `app/workspace/[threadId]/[projectName]/page.tsx`.
- `components/Canvas/CanvasWorkspace.tsx`, `components/Canvas/CanvasFrame.tsx` (baru), `components/Canvas/ConnectorLayer.tsx` (baru), `components/Canvas/LayoutControls.tsx` (baru).
- `components/ai/widgets/InputFieldWidget.tsx` (baru) + registry `lib/ai-ui/registry.ts`.
- `components/system/WorkspaceContext.tsx` (atau container setara) untuk state snapshot + SSE.
- `components/Sidebar/WorkspaceSidebar.tsx` (tetap presentasional; teruskan callback/state via props/container).
- CSS: kelas grid responsif yang ada (`RESPONSIVE_LAYOUT_SCHEMA`/`CANVAS_GRID_CLASS`) + style board/connector.

### Acceptance
- [ ] Prompt di `/workspace` membuka `/workspace/{threadId}/{projectName}` dan stream berjalan; refresh memuat snapshot dari server (bukan hilang).
- [ ] 2 frame tampil; `input_field` mengubah nilai → `set_input_value` → kartu target menampilkan nilai baru setelah snapshot; label mirror benar.
- [ ] Reorder naik/turun mengubah urutan di UI, tersimpan setelah refresh, undo/redo bekerja; setelah agen mengirim `canvas_updated`, stack undo di-reset.
- [ ] Link antar-frame terlihat di connector layer dan merespons resize.
- [ ] Input number menolak teks/nilai di luar min/max dengan pesan validasi; input select hanya opsi valid.
- [ ] Tidak ada impor `lib/agent`/`lib/analysis` dari sidebar presentasional; tidak ada panggilan API dari komponen presentasional tanpa container.
- [ ] `npx tsc --noEmit`, `npm run lint`, `npm run build` lulus; tidak ada `Date.now()`/random di render awal.

### Risiko
- Ukur posisi port untuk SVG connector di React 19 + Next 16: gunakan `ResizeObserver`/ref di client component, hindari render server yang mengakses DOM.
- Kompleksitas state SSE + optimistic layout: pisahkan state server (snapshot) dan state UI lokal (undo stack, draft input) secara jelas.

---

## 9. P6 — Admin Overview & Pemakaian

### Deliverable
1. `/admin` overview (ganti `notFound()`):
   - Tambah `getAdminOverview(now)` di `lib/db/services/admin.ts` (hanya 4 tabel akun/kuota): total akun, aktif/nonaktif/belum diprovisi, total token/run hari ini WIB, bulan berjalan WIB, daftar akun mendekati limit (≤10% sisa token harian atau ≥80% run harian, maks 10), akses cepat ke `/admin/users`.
   - `app/admin/page.tsx` Server Component + guard `getAdminContext()` (redirect login / 404 non-admin) + `Suspense`, `loading.tsx`, `error.tsx`; tautan navigasi overview di `app/admin/layout.tsx`.
2. Sempurnakan `/admin/users` & `/admin/users/[userId]`:
   - Tautan overview, empty state, fokus error, aksesibilitas tabel; pertahankan larangan tabel bisnis.
3. UI pemakaian pengguna (ringan):
   - Tampilkan sisa token harian/bulanan + run dari `GET /api/me/usage` di panel akun/sidebar atau banner ringan; jangan mengganggu desain sidebar kaca mengambang.
   - Banner akun nonaktif di `/workspace` + composer disabled; penanganan error `403 ACCOUNT_INACTIVE`.
4. Test `admin.test.ts` diperluas untuk overview & batas privasi.

### File utama
- `lib/db/services/admin.ts`, `app/admin/page.tsx`, `app/admin/loading.tsx`, `app/admin/error.tsx`, `app/admin/layout.tsx`.
- `app/admin/users/page.tsx`, `app/admin/users/[userId]/page.tsx`, `app/admin/users/[userId]/LimitEditForm.tsx`.
- Komponen UI pemakaian (di `components/Welcome/` atau `components/Sidebar/` presentasional + container).

### Acceptance
- [ ] `/admin` menampilkan angka yang sama dengan detail/daftar untuk hari yang sama (test service).
- [ ] Akun kosong/empty tidak error; non-admin → 404; belum login → redirect.
- [ ] `admin.ts` tidak mereferensikan tabel bisnis (test lulus).
- [ ] Pengguna melihat sisa kuota & status aktif; akun nonaktif tidak bisa mengirim prompt/upload (`ACCOUNT_INACTIVE`).
- [ ] Edit limit tetap berfungsi: validasi form, no-op tanpa audit, self-deactivate ditolak, audit tercatat.

### Risiko
- Query agregat `usage_daily` harus memakai batas tanggal WIB (`jakartaDay`/`jakartaMonthStart`) agar konsisten dengan enforcement kuota.

---

## 10. P7 — Hardening, Test & Rilis

### Deliverable
1. **Test target** sesuai `TESTING-QA.md` §4–§8: unit resolver/layout/DAG, service kanvas (DB integration seperti Supabase lokal/Testcontainer bila memungkinkan), API route handler, security lintas workspace, RLS migration assertion, admin overview, UI/komponen (bila ada setup DOM), E2E manual script.
2. **Audit keamanan** berdasarkan checklist `SECURITY.md` §14; perbaiki temuan.
3. **Perbarui dokumentasi**:
   - `docs/use-tool/*` (kanonik) dan mirror `docs/use-tool/*` di root workspace tetap sinkron.
   - Hapus/tandai dokumen lama yang bertentangan (mis. template aktif) atau tambahkan catatan superseded.
4. **Verifikasi rilis**:
   - `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm test`, `npm run db:check`.
   - Uji migrasi di staging dengan data lama; backup sebelum produksi.
   - Cek env Vercel (tanpa `SEED_*` di runtime), bucket privat, health endpoints.
5. **Telegram/report & handoff** (jika dikerjakan agen): kirim ringkasan perubahan + link commit sesuai instruksi global.

### Acceptance
- [ ] Semua test target lulus; build sukses.
- [ ] Smoke test manual §11 lulus di preview deployment.
- [ ] Dokumen kanonik & mirror identik.
- [ ] Tidak ada data demo/secret di commit; `.env*` tidak terlacak.

---

## 11. Smoke Test Manual (Rilis)

1. Login sebagai user demo → `/workspace` tampil; sisa kuota terlihat.
2. Tulis prompt demo multi-frame → masuk `/workspace/{threadId}/{projectName}`; stream event terlihat; 2 frame terbentuk tanpa template.
3. Isi `input_field` → kartu target di frame lain menampilkan nilai + label "dari input"; refresh tetap.
4. Reorder komponen → refresh tetap; undo → kembali; agen mengubah kanvas → undo stack reset.
5. Minta agen mengusulkan perubahan tarif/harga → `approval_required` → tolak (data tidak berubah) → ulangi → setuju (data berubah + audit + undo tersedia).
6. Unggah CSV valid → profil & sampel tersamar; file invalid/duplikat/terlalu besar ditolak dengan kode benar.
7. Habiskan kuota run (atau set limit 0 via admin) → request ditolak `429 DAILY_RUN_LIMIT`; nonaktifkan akun → `403 ACCOUNT_INACTIVE`; aktifkan kembali → jalan.
8. Buka `/admin` sebagai admin → metrik cocok; ubah limit user → audit tampil; non-admin akses `/admin/users` → 404.
9. Cek `GET /api/health`, `/api/supabase/health`, `/api/me/usage`; tidak ada secret di respons.

---

## 12. Handoff Checklist untuk Implementer

- [ ] Baca `README.md`, `PRD.md`, `ARCHITECTURE.md` lebih dulu.
- [ ] Baca `AGENT-TOOL-UI-CONTRACT.md`, `COMPONENT-CATALOG.md`, `DATA-MODEL.md` sebelum menyentuh kode.
- [ ] Patuhi nama tool, field snapshot, kode error, dan enum di dokumen (jangan membuat nama baru tanpa memperbarui dokumen + test).
- [ ] Jangan aktifkan kembali template/`apply_template`/`analisis_bisnis`/`ubah_widget`.
- [ ] Jangan menambah tool eksekusi kode/SQL/HTML.
- [ ] Jangan mengisi angka bisnis dari LLM; `input_value` hanya oleh user.
- [ ] Jangan mem-bypass `periksaTool`, `interrupt()`, cek kepemilikan workspace, atau `preFlightCheckAndIncrementRun`.
- [ ] Jangan membaca tabel bisnis dari service admin.
- [ ] Perbarui kedua salinan dokumen bila mengubah kontrak/skema.
- [ ] Jalankan `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm test` sebelum commit.

---

## 13. Catatan Penjadwalan & Prioritas

- Urutan kritis: **P1 → P2 → (P3 ∥ P4) → P5 → P7**. P6 dapat dikerjakan paralel setelah P4.
- Jika waktu terbatas, P0/P1/P2/P3/P4/P5 adalah jalur demo utama (multi-frame + input + link + reorder + HITL). P6 overview admin dapat disederhanakan ke metrik dasar; P1 fitur P1 PRD (ekspor, dsb.) ditunda.
- Setiap fase sebaiknya di-commit terpisah dengan pesan jelas agar mudah di-review dan di-rollback.
