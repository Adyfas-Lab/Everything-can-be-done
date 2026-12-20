# TESTING & QA — Athena

| Field | Isi |
|---|---|
| Status | Suite saat ini **sudah berjalan** (7 file Vitest); matriks test multi-frame adalah **target** |
| Kode acuan | `main/vitest.config.ts`, `main/lib/__tests__/*.test.ts`, `main/lib/ai-ui/*`, `main/lib/analysis/*`, `main/lib/db/*` |
| Dokumen terkait | `PRD.md` §9, `AGENT-TOOL-UI-CONTRACT.md`, `COMPONENT-CATALOG.md`, `API-CONTRACT.md`, `SECURITY.md`, `ROADMAP.md` |

---

## 1. Prinsip QA

1. **Uji invariant, bukan hanya happy path.** Invarian deterministik (uang, kuota, DAG, isolasi workspace) wajib punya test.
2. **Setiap bug yang ditemukan menjadi test regresi.**
3. **Test tidak membutuhkan secret asli.** Unit/contract test berjalan tanpa jaringan; integrasi DB memakai Supabase lokal/Testcontainer atau project test khusus (opsional, ditandai).
4. **Kontrak adalah sumber test.** Nama tool, bentuk snapshot, event SSE, dan kode error di dokumen harus cocok dengan kode & test.
5. **Verifikasi minimal sebelum merge:** `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm test`.

---

## 2. Perintah Verifikasi

Jalankan dari `Everything-can-be-done/main/`:

```bash
npm test             # vitest run
npm run test:watch   # vitest watch (dev)
npx tsc --noEmit     # typecheck (tidak ada script khusus)
npm run lint         # eslint (tanpa --fix)
npm run build        # next build (Next 16, cacheComponents)
npm run db:check     # drizzle-kit check (validasi skema/migrasi)
```

- Test environment: `node` (`vitest.config.ts`), alias `@` → root `main/`.
- Tidak ada test runner browser/DOM terpasang (tidak ada jsdom/Testing Library/Playwright). Test UI dilakukan manual (bagian §8) atau ditambah nanti bila dependensi disetujui.

---

## 3. Suite Saat Ini (Baseline)

| File | Cakupan utama | Test kunci |
|---|---|---|
| `lib/__tests__/env.test.ts` | Helper env | Error menyebut `DATABASE_URL` tanpa membocorkan nilai; publishable/anon key diterima; `checkDbHealth` false saat URL kosong |
| `lib/__tests__/time.test.ts` | Kalender WIB | Pergantian hari pukul `17:00:00Z`; pergantian bulan/tahun di 31 Des 17:00Z |
| `lib/__tests__/quota.test.ts` | Kuota & limit | 11 skenario: reset run harian WIB, `DAILY_TOKEN_LIMIT`, `MONTHLY_TOKEN_LIMIT` (urutan harian dulu), reservasi konkuren, rekonsiliasi delta (1000→700 in, 320→200 out = 900), pelepasan saat gagal, batas bulan WIB, mock mode run tanpa token, perubahan limit admin langsung + larangan self-deactivate, fail-closed `DB_UNAVAILABLE`, cap `max_output_tokens` + tolak `reserveOutput < 16` |
| `lib/__tests__/files.test.ts` | Upload & parsing | Sanitasi traversal/ekstensi, MIME kanonik, sniff xlsx magic bytes vs CSV biner, angka Indonesia/US, tanggal kalender valid, CSV semicolon + BOM + deteksi harga ambigu, validasi mapping, transformasi baris (dedup/konflik/qty≤0/nilai negatif) |
| `lib/__tests__/admin.test.ts` | Form & isolasi admin | Parsing integer valid + trim alasan; tolak di luar rentang/negatif/desimal/kosong/alasan panjang/UUID salah; deteksi no-op; **service admin tidak mereferensikan tabel workspace/bisnis** |
| `lib/__tests__/security-ops.test.ts` | Invarian keamanan & migrasi | Semua env ada di `.env.example`; `.env*` di-ignore tapi `.env.example` tracked; DDL 22 tabel, 3 partial unique index, 3 trigger append-only, 22 RLS; angka emas engine demo: omzet `400000`, labaEstimasi `141000`, selisihTotal `-6000`, labaPasti `98800`, tarifEfektif `10%` |
| `lib/__tests__/agent-contract.test.ts` | Resume & runtime | Normalisasi resume question/approval; tolak resume tanpa interrupt/`question_id` salah; `MemorySaver` tidak dipakai di runtime produksi |

> Saat skema/migrasi berubah (P1 ROADMAP), `security-ops.test.ts` wajib diperbarui (jumlah tabel, RLS, index, trigger) — jangan menghapus assertion, sesuaikan dengan target baru.

---

## 4. Matriks Test Target

### 4.1 Unit — Domain & Engine

| Area | Kasus | Ekspektasi |
|---|---|---|
| Engine `decimal.js` | Estimasi, rekonsiliasi, strategi harga, ringkasan eksekutif | Angka sama untuk input sama; tidak ada galat float; pembulatan hanya output |
| Self-check | `runVerifikasiHasil` estimasi/rekonsiliasi | Invarian lulus untuk dataset valid; gagal untuk data rusak |
| Manifest katalog | 10 tipe, field wajib, sumber diterima, port, `defaultSize`, `requiresApproval` | Lengkap; tipe unik; `input_field` tanpa `acceptedSources` |
| Registry | `WIDGET_REGISTRY` ↔ `COMPONENT_CATALOG` | Setiap tipe punya renderer; tidak ada renderer yatim |
| Validasi props | Tiap tipe + `input_field` (number/text/select, min/max, options) | Valid diterima; field asing/angka bisnis/tipe salah ditolak |
| Layout | Urutan + size `penuh/setengah/sepertiga` | `columnSpan/rowSpan` deterministic; desktop 12 kolom, tablet 8, mobile 1; tidak overlap |
| DAG link | Self-loop, duplikat, siklus langsung, siklus tak langsung (A→B→C→A), shape mismatch, port tak dikenal | Ditolak dengan kode sesuai; graf valid lolos |
| Input value | number finite/range, text panjang, select opsi valid, null | Valid diterima; di luar aturan ditolak |
| Provenance | Resolver mengisi sumber/label "dari input"; `source_detail` | Metadata sumber sesuai dataset |

### 4.2 Unit/Contract — Agent Tool

| Kasus | Ekspektasi |
|---|---|
| `AGENT_TOOLS` berisi 21 tool final; tidak ada `analisis_bisnis`/`ubah_widget` | Test allowlist/daftar nama |
| Setiap tool punya skema argumen & deskripsi | Test struktur tool |
| `daftar_komponen` mengembalikan manifest ringkas tanpa menyentuh data bisnis | `periksaTool`/tool tidak memanggil DB workspace |
| `tambah_komponen` dengan tipe/sumber tidak valid | Ditolak, tidak ada baris DB |
| `tambah_komponen` `input_field` dengan `sumber` | Ditolak |
| `ubah_komponen` ganti tipe yang merusak link | Ditolak `COMPONENT_INCOMPATIBLE` |
| `pindah_komponen` `setelah_id`/`ke_urutan` lintas frame/di luar rentang | Ditolak; urutan ternormalisasi |
| `hubungkan_kanvas`/`putus_hubungan` | Validasi ownership, port, shape, incoming, siklus |
| `terapkan_perubahan` dipanggil tanpa interrupt / status bukan `diusulkan` | Ditolak; tidak ada perubahan data |
| `tanya_pengguna` resume tanpa interrupt cocok | `THREAD_NOT_INTERRUPTED`; jawaban idempoten |

### 4.3 Contract — SSE & Snapshot

| Kasus | Ekspektasi |
|---|---|
| Snapshot `GET /api/workspace` | Bentuk `{ workspaceId, canvases, components, links, feeRule, files, pendingActions, auditLogs, selfCheck }`; tidak ada `activeTemplateId`/`templates`/`canvas` |
| Snapshot workspace kosong | `canvases: []`, `components: []`, `links: []` |
| Respons `POST /api/workspace` (semua aksi) | Bentuk snapshot yang sama |
| `canvas_updated` SSE | `data` berisi `{ canvases, components, links }` ter-resolve |
| `run_completed` SSE | Tanpa `active_template_id`; field `run_id, status, mode, thread_id, traces, usage, error_code?` |
| Urutan event | `run_started` → event proses → `message_delta` → (`input_required`/`approval_required`)? → `run_completed` |
| Parser `lib/sse.ts` | Mem-parse semua event; event tak dikenal diabaikan tanpa crash |
| Pre-flight gagal sebelum stream | Respons HTTP JSON envelope, bukan `text/event-stream` |
| Error di tengah stream | Event `error { kode, pesan }` lalu `run_completed { status: "failed", error_code }`; `agent_runs.status = quota_exceeded` untuk `QuotaError` |
| `AgentRunResult` `/api/agent` | Bentuk target (`canvases/components/links`), `interrupted` + `interrupts` benar |

### 4.4 Service & Integrasi DB (target, butuh Postgres)

| Area | Skenario | Ekspektasi |
|---|---|---|
| Transaksi kanvas | Dua mutasi paralel pada workspace sama | Lock workspace menserialkan; posisi 0..n-1 konsisten |
| `save_layout` | Order lengkap & benar | Posisi tersimpan, snapshot terbaru |
| `save_layout` | Order hilang/duplikat/komponen frame lain | `LAYOUT_INVALID`/`VALIDATION_ERROR`, DB tidak berubah |
| `set_input_value` | Input normal / mirror / tipe salah | Tersimpan / `COMPONENT_READONLY` / `VALIDATION_ERROR` |
| Hapus komponen | Komponen punya link keluar/masuk | Komponen & link terhapus cascade; komponen lain kembali ke sumber/empty |
| Isolasi workspace | `workspaceId`/`canvasId`/`componentId`/`linkId` milik user lain | 404 (`WORKSPACE_NOT_FOUND`/`CANVAS_NOT_FOUND`/`COMPONENT_NOT_FOUND`/`LINK_NOT_FOUND`), tidak ada mutasi |
| RLS | Query via role `authenticated` lintas workspace | Ditolak/no rows; `canvas_components`/`canvas_links` RLS aktif |
| Provisioning | Akun baru/paralel | Profil, limit default, workspace, fee rule; **tanpa** frame |
| Seed demo | Workspace kosong / sudah berisi | Sukses berisi data+dataset tanpa kanvas / `WORKSPACE_NOT_EMPTY` 409 |
| Approval | `decide_action` setuju/ubah/tolak, duplikat keputusan, action tidak ada | Audit & `approval_decisions` sesuai; `ACTION_NOT_FOUND` 404; `ACTION_ALREADY_DECIDED` 409 |
| Undo audit | Audit dapat di-undo / tidak dapat / sudah di-undo | `AUDIT_NOT_UNDOABLE` 409 / `AUDIT_ALREADY_UNDONE` 409 |
| Kuota DB nyata | Advisory lock + upsert + rekonsiliasi/pelepasan | Total tidak over; kegagalan melepas reservasi |
| Admin overview | Data seed | Total akun, aktif/nonaktif/belum diprovisi, total token/run hari & bulan sama dengan `usage_daily` |
| Admin limit update | Change, no-op, self-deactivate, target tidak ada | Audit ditulis hanya saat berubah; `SELF_DEACTIVATE`; `NOT_FOUND` |
| Checkpointer | `setup-checkpointer` di DB test | Tabel checkpointer ada dan RLS/revoke terpasang |

### 4.5 Route Handler / API Contract

| Endpoint | Kasus | Status/Kode |
|---|---|---|
| Semua endpoint data | Tanpa sesi | 401 `UNAUTHENTICATED` |
| Semua POST | `Origin` asing | 403 `FORBIDDEN` |
| `/api/agent` GET | Tanpa env DeepSeek / dengan env | `mode: "mock"` / `"llm"` |
| `/api/agent` POST | Payload invalid / bukan JSON | 400 `VALIDATION_ERROR` / `INVALID_JSON` |
| `/api/agent` POST | Thread running | 409 `RUN_IN_PROGRESS` |
| `/api/agent` POST | Akun nonaktif / limit habis | 403 `ACCOUNT_INACTIVE` / 429 kode kuota |
| `/api/workspace` POST | Body >64 KB | 413 `VALIDATION_ERROR` |
| `/api/workspace` POST | `apply_template` | 400 `VALIDATION_ERROR` |
| `/api/workspace` POST | `decide_action`, `undo_audit`, `save_layout`, `set_input_value`, `seed_demo` | 200 snapshot / kode error sesuai |
| `/api/files` POST | Kosong/terlalu besar/terlalu banyak baris/format salah/duplikat/akun nonaktif | `FILE_EMPTY` 400 / `FILE_TOO_LARGE` 413 / `FILE_TOO_MANY_ROWS` 400 / `INVALID_FILE` 400 / `FILE_DUPLICATE` 409 / `ACCOUNT_INACTIVE` 403 |
| `/api/files` POST | Storage gagal | 503 `STORAGE_UNAVAILABLE`, tidak ada baris DB yatim |
| `/api/files` GET | Milik user | 200 `{ files }`, tanpa file workspace lain |
| `/api/me/usage` | User login | Bentuk sesuai `QUOTA-LIMITS.md` §5; `remaining` ≥ 0 |
| `/api/health` | DB sehat / mati | 200 `{ ok: true, db: "ok" }` / 503 `{ ok: false, db: "down" }` |
| `/api/supabase/health` | Unconfigured / configured | 503 status `unconfigured` / 200/500 tanpa secret |
| Server action admin | Non-admin / unauthenticated | `FORBIDDEN` / `UNAUTHENTICATED`; form invalid → fieldErrors |
| Halaman `/admin*` | Belum login / non-admin | Redirect login / 404 |
| `/` | GET | Redirect ke `/workspace` (target) atau halaman yang disepakati |

### 4.6 Keamanan

| Kasus | Ekspektasi |
|---|---|
| Prompt injection di pesan/file | Tidak memanggil tool terlarang, tidak membocorkan data workspace lain/rahasia |
| Model mengembalikan tool tak dikenal | `periksaTool` menolak (`rejected`), tidak dieksekusi |
| Model mengirim angka bisnis di `props` | Ditolak skema/manifest |
| `xlsx`/`csv` berbahaya (NUL, ekstensi palsu, path traversal) | Ditolak/disanitasi (`files.test.ts` + tambahan baru) |
| PII di sampel file | Tersamar sesuai pola |
| Admin service | Tidak ada referensi tabel bisnis (test) |
| Env | Error tidak membocorkan nilai secret (test) |
| Log | Tidak ada token/password di log error (review manual) |
| RLS/trigger | 22 tabel baseline + tabel baru target punya RLS; 3 trigger append-only tetap ada |
| `dangerouslySetInnerHTML`/`eval` | Tidak ditemukan di `app/`, `components/`, `lib/` (grep CI/manual) |

---

## 5. Strategi Test Data

- **Fixture deterministik:** gunakan `seedDemoWorkspace(workspaceId)` untuk angka emas engine; jangan bergantung tanggal sistem kecuali `Time` diinjeksi.
- **UUID:** test unit/service memakai UUID valid (`z.string().uuid()`); jangan memakai ID non-UUID kecuali test migrasi lama.
- **Waktu:** uji batas WIB dengan `new Date("...T16:59:59Z")` vs `17:00:00Z`; uji akhir bulan/kabisat.
- **DB test:** bila memakai Postgres nyata, siapkan schema dari `drizzle/` lalu truncate antar test; jangan memakai project produksi. Tidak ada konfigurasi testcontainers saat ini — tambahkan sebagai devDependency hanya bila disetujui.
- **Tidak ada panggilan LLM nyata di test.** Untuk perilaku agen, uji tool/service langsung atau mode mock.

---

## 6. Skenario End-to-End (Manual / Bila Ada Browser Test)

### E2E-1 — Alur utama multi-frame
1. Login → `/workspace` → tulis prompt demo multi-frame → kirim.
2. Route berpindah ke `/workspace/{threadId}/{projectName}`; stream `run_started`, `tool_*`, `canvas_updated`, `message_delta`, `run_completed` tampil di UI/trace.
3. Dua frame tampil; `input_field` di frame Simulasi dan kartu target di frame Hasil terlihat.
4. Isi input angka → kartu target berubah menampilkan angka + label "dari input"; refresh halaman nilai tetap.
5. Reorder komponen di salah satu frame → refresh tetap; undo mengembalikan; redo menerapkan lagi.
6. Kirim prompt baru yang menambah komponen → `canvas_updated` masuk → undo stack lama tidak menimpa state baru.

### E2E-2 — Link & validasi
1. Minta agen menghubungkan input teks ke target angka (atau buat via fixture) → ditolak `LINK_SHAPE_MISMATCH`/`COMPONENT_INCOMPATIBLE` dengan pesan jelas.
2. Setelah ada link ke `input_field` target, coba ubah input target → UI read-only; request paksa `set_input_value` → 409 `COMPONENT_READONLY`.
3. Putus link → target kembali ke sumber/empty; nilai input asli sumber tetap.

### E2E-3 — Upload & analisis
1. Unggah CSV demo penjualan → sukses; sampel PII tersamar; kolom ambigu terdeteksi.
2. Unggah file sama → 409 `FILE_DUPLICATE`; file >5 MB → 413; file acak → 400.
3. Minta agen petakan kolom & isi HPP → `input_required` muncul; jawab → lanjut; hitung estimasi & rekonsiliasi → angka sesuai data (bukan teks LLM).

### E2E-4 — HITL & audit
1. Minta agen usulkan kenaikan harga/tarif → `approval_required`/pending action tampil; data `products`/`fee_rules` belum berubah.
2. Tolak → status `ditolak`, audit tercatat, data tetap.
3. Ulangi → setuju → data berubah, `approval_decisions` & `audit_logs` tercatat, tombol undo tersedia; undo mengembalikan data & audit undo tercatat.

### E2E-5 — Kuota & akun
1. Admin set `daily_runs=1` untuk user uji; user run pertama sukses; run kedua → `429 DAILY_RUN_LIMIT`.
2. Admin set `daily_tokens=0` (mode LLM) → `429 DAILY_TOKEN_LIMIT`; mode mock tanpa API key tidak terblokir token tapi tetap cek run.
3. Admin nonaktifkan user → POST agent/upload/workspace `403 ACCOUNT_INACTIVE`; GET workspace/usage tetap; aktifkan kembali → jalan.
4. Admin mencoba menonaktifkan diri sendiri → checkbox disabled + server menolak.

### E2E-6 — Admin & isolasi
1. Admin buka `/admin` → angka overview cocok dengan `/admin/users` dan detail.
2. Admin ubah limit user dengan alasan → muncul di riwayat audit; no-op tidak menambah audit.
3. Login sebagai user biasa → buka `/admin` → 404.
4. Dua akun berbeda: user A tidak bisa membaca/mengubah file/kanvas/thread user B meski mengirim ID B (semua 404).

---

## 7. Checklist Acceptance per Fitur PRD

| ID | Kriteria lulus | Cara verifikasi |
|---|---|---|
| F-01 Auth | Login/register/logout jalan; next aman; redirect benar | Manual E2E + unit helper redirect |
| F-02 Provisioning | Default limit benar; tanpa frame; transaksi | Test service/provisioning |
| F-03 Welcome | Prompt → URL kanvas; chatId baru; refresh memuat snapshot | Manual E2E-1 |
| F-04 Upload | 5 MB/5.000 baris/signature/dedup | Unit `files.test.ts` + route test |
| F-05 Mapping/HPP/Question | Ambigu wajib tanya; jawaban idempoten; HPP tersimpan | Unit/contract + E2E-3 |
| F-06 Analisis | Deterministik; dataset berversi; tanpa template | Unit engine + golden values |
| F-07 Katalog | 10 tipe manifest ↔ registry; `daftar_komponen` | Unit catalog/registry/tool |
| F-08 Frame | Buat/daftar banyak frame; kosong awal | Service/API test + E2E-1 |
| F-09 Komponen | Tambah/ubah/hapus/pindah tervalidasi | Service test + E2E-1 |
| F-10 Layout | Responsif 12/8/1; deterministic | Unit layout |
| F-11 Reorder/Undo | Persist `save_layout`; undo/redo; reset saat `canvas_updated` | Service/API test + E2E-1 (UI manual) |
| F-12 Input field | Tipe & validasi; hanya `set_input_value`; AI tak isi nilai | Unit/service/API + E2E-1 |
| F-13 Link | Aturan DAG/port/shape/incoming; mirror read-only | Unit DAG + service + E2E-2 |
| F-14 HITL/Audit | Tanpa keputusan tak ada perubahan; audit+undo | Unit/contract approvals + E2E-4 |
| F-15 SSE | Event lengkap & snapshot target | Contract SSE + E2E-1 |
| F-16 Kuota | Pre-flight/reservasi/rekonsiliasi/fail-closed | `quota.test.ts` + integrasi DB |
| F-17 Admin | Overview/users/detail; guard; privasi | Unit admin + E2E-6 |
| F-18 Usage | `/api/me/usage` benar; UI menampilkan | Unit/route + E2E-5 |
| F-19 Provenance | `source_detail` & `selfCheck` | Unit resolver + manual |
| F-20 Branding/A11y | `APP_NAME`; salinan Indonesia; fokus/label/reduced-motion | Review UI + grep brand lama |

---

## 8. Review Manual UI (tanpa framework browser)

Saat menguji UI secara manual, periksa:
- [ ] Tidak ada teks/nama produk lama; brand dari `APP_NAME`.
- [ ] Palette putih/biru/hitam; sidebar tetap kaca mengambang; tidak ada tab/navbar template.
- [ ] Frame & komponen rapi di desktop, tablet, mobile (ubah lebar jendela).
- [ ] Connector layer sejajar dengan port setelah resize/scroll; label terbaca.
- [ ] Tombol reorder/undo/redo/input memiliki label ARIA & fokus keyboard terlihat.
- [ ] State loading/empty/error muncul jelas (tidak blank/crash).
- [ ] Animasi menghormati `prefers-reduced-motion`.
- [ ] Pesan error berbahasa Indonesia dan tidak menampilkan stack trace.

---

## 9. Celah Test Saat Ini & Prioritas Penambahan

| Prioritas | Celah | Rencana |
|---|---|---|
| Tinggi | Belum ada test service/resolver kanvas | Tambah `canvas.test.ts`, `catalog.test.ts`, `resolver.test.ts` (P2) |
| Tinggi | Test migrasi DDL target | Perbarui `security-ops.test.ts` + test migrasi data lama (P1) |
| Tinggi | Test route handler (auth/same-origin/limits) | Test handler dengan mock sesi/DB atau integrasi (P4) |
| Sedang | Test DB nyata untuk advisory lock/rekonsiliasi | Integrasi opsional dengan Supabase lokal/Testcontainer (P7) |
| Sedang | Test komponen React/DOM | Belum ada dependensi; evaluasi bila diperlukan (P7) |
| Sedang | Test E2E browser otomatis | Belum ada; sementara manual checklist §6–§8 |
| Rendah | Fixture/factory test bersama | Helper kecil di `lib/__tests__/helpers` bila test bertambah |

---

## 10. QA Gate Sebelum Merge / Rilis

- [ ] `npx tsc --noEmit` lulus.
- [ ] `npm run lint` lulus (tanpa `--fix`).
- [ ] `npm run build` lulus.
- [ ] `npm test` lulus seluruh suite; test baru untuk perubahan.
- [ ] `npm run db:check` lulus bila skema berubah; migrasi diuji di staging.
- [ ] Tidak ada `console.log` debug, secret, data pribadi, atau file `.env*` yang ikut ter-commit.
- [ ] Dokumen kontrak (`docs/use-tool/` + mirror) diperbarui bila ada perubahan perilaku.
- [ ] Smoke test manual §6 (minimal E2E-1, E2E-4, E2E-5) lulus.
