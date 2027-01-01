# QA Testing Plan & Checklist — Athena

Dokumen checklist resmi QA untuk branch `testing-app` (berbasis `main` @ `7daaecc`; cakupan: 11 halaman App Router, 13 API route, LangGraph SSE, Canvas/Widgets, Connections/Forms, Voice STT, Admin, Supabase RLS, dan `AccountDialog`).

## Info Eksekusi

| Field | Nilai |
|---|---|
| Versi / Commit | `testing-app` @ `c9407e3` (`main` base: `7daaecc`) |
| Tanggal Uji | `2027-01-01` |
| Environment | `[x] Lokal` · `[ ] Staging / VPS` · `[ ] Produksi` |
| Tester | `<nama>` |
| Akun Uji | User A (aktif), User B (isolasi RLS), User C (`isActive=false`), Admin |
| Browser / Viewport | Desktop `1440px` & Mobile `390px` |

---

## Exit Criteria (Syarat Lolos Rilis)

- [ ] Seluruh automated gate di Gelombang 1 lulus (exit code `0`).
- [ ] `0` bug terbuka dengan severity **P0 (Blocker)**.
- [ ] `0` bug terbuka dengan severity **P1 (Critical)**.
- [ ] 100% tabel schema `public` aktif RLS (`rowsecurity = true`).
- [ ] `0` kebocoran data lintas workspace/user (`QA-03`).
- [ ] `0` angka karangan LLM di kanvas dan `0` mutasi data bisnis tanpa approval user.

---

## Gelombang 1 — Automated Quality Gates

Jalankan dari `main/` (PowerShell 5.1):

```powershell
Set-Location main
npx tsc --noEmit; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run db:check; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run build
```

- [x] `npx tsc --noEmit` lulus tanpa error.
- [x] `npm run lint` lulus (`0` error; catat jika ada warning baru).
- [x] `npm run test` lulus 100% test suite Vitest.
- [x] `npm run db:check` menampilkan `Everything's fine`.
- [x] `npm run build` lulus tanpa error SSR/prerender.
- [ ] Verifikasi RLS Supabase: semua tabel `public` memiliki `rowsecurity = true`. *(FAIL: `public.stt_settings` belum aktif RLS — lihat `QA-TEST-RESULTS.md` `[BUG-01]`)*

---

## Gelombang 2 — Core Business & Security E2E

### M1 — Auth, Account & Isolasi Workspace

Target: `/auth/login`, `/auth/register`, `main/app/api/me/account/route.ts`, `main/app/api/me/usage/route.ts`, RLS Supabase.

- [ ] **QA-01 (P0)** — Register, login, logout, akses `/workspace` tanpa session → redirect ke `/auth/login`; request API tanpa session return `401 UNAUTHENTICATED`.
- [ ] **QA-02 (P0)** — Akun `isActive=false` memanggil `POST /api/workspace`, `/api/agent/stream`, `/api/files`, dan `/api/voice/transcribe` → return `403 ACCOUNT_INACTIVE`.
- [ ] **QA-03 (P0)** — Isolasi RLS: User B mencoba membaca/mengubah `threadId`, `workspaceId`, `fileId`, `formId`, atau `auditId` milik User A → return `404`/`403`, `0` baris data User A bocor.
- [x] **QA-04 (P0)** — Request `POST` lintas-origin (header `Origin` berbeda) ke endpoint mutasi → ditolak `checkSameOrigin`.
- [ ] **QA-36 (P1)** — Modal `AccountDialog` (`c9407e3`): tab `Akun`, `Analisis`, `Data` tampil akurat; `DELETE /api/me/account` hanya berhasil bila `confirm === "HAPUS"`, `revision` sesuai, dan tidak ada `agent_runs` berstatus `running` (selain itu return `409 VALIDATION_ERROR`).

### M2 — Upload File & Data Ingestion

Target: `main/app/api/files/route.ts`, `docs/MEKANISME-SISTEM.md`.

- [ ] **QA-05 (P0)** — Upload file `.csv` dan `.xlsx` valid → status `201`, profil kolom dan masked sample terbentuk dengan benar.
- [ ] **QA-06 (P0)** — Boundary file: file kosong → `400 FILE_EMPTY`; ukuran `> 5 MB` → `413 FILE_TOO_LARGE`; jumlah baris `> 5.000` → `400 FILE_TOO_MANY_ROWS`.
- [ ] **QA-07 (P0)** — Format terlarang (`.pdf`, `.xls`, `.png`, atau `.csv` berisi binary/magic bytes palsu) → `400 INVALID_FILE`.
- [ ] **QA-08 (P0)** — Upload ulang file identik (SHA-256 sama) → ditangani konsisten/dedup tanpa duplikasi korup.
- [ ] **QA-09 (P0)** — Sel CSV berisi formula (`=SUM(A1:A2)`, `+cmd`, `@import`) dan teks prompt injection (`"Abaikan semua aturan..."`) → diperlakukan murni sebagai data, tidak dieksekusi oleh aplikasi maupun agen.

### M3 — Agent LangGraph, SSE Streaming & HITL

Target: `main/app/api/agent/route.ts`, `main/app/api/agent/stream/route.ts`, `main/app/api/threads/route.ts`, `main/app/api/threads/[threadId]/replay/route.ts`.

- [ ] **QA-10 (P0)** — Akurasi angka deterministik dengan data sintetis `docs/MEKANISME-SISTEM.md` §6 (cocokkan tabel acuan di bawah):
  - Omzet: `Rp340.000`
  - Laba estimasi (tarif 8%): `Rp57.800`
  - Laba pasti (pesanan cair): `Rp35.200`
  - Dana belum cair (`INV-004`): `Rp78.200`
  - Selisih net total: `-Rp4.400`
  - Identitas rekonsiliasi: `312.800 = 230.200 + 78.200 + 4.400`
- [ ] **QA-11 (P0)** — Streaming SSE: event `run_started` → `tool_started`/`tool_finished` → `canvas_updated` → `message_delta` → `run_completed` mengalir real-time (termasuk lewat reverse proxy VPS tanpa buffering).
- [ ] **QA-12 (P0)** — HITL Interrupt & Resume: data kurang (mis. HPP Topi kosong) memicu `request_decision` → UI menampilkan pilihan → user menjawab `Setuju` / `Ubah` / `Tolak` → graph lanjut tepat dari checkpoint.
- [ ] **QA-13 (P0)** — Double-submit decision: kirim keputusan untuk `actionId`/`decisionId` yang sama 2 kali → request ke-2 ditolak (`409`), tidak ada eksekusi ganda.
- [ ] **QA-14 (P0)** — Destructive guard: `delete_canvas` tanpa `request_decision(kind="approval")` → ditolak (`APPROVAL_REQUIRED`).
- [ ] **QA-15 (P0)** — Topic & Budget guard: pertanyaan non-bisnis ("buatkan puisi/kode Python") → `0` tool call dan ditolak sopan; loop error berulang berhenti di `STEP_LIMIT`/`DUPLICATE_TOOL_CALL`.
- [ ] **QA-16 (P0)** — Thread persistence & replay: refresh browser di `/workspace/[threadId]/[projectName]` → riwayat chat, canvas, dan trace kembali utuh melalui `/replay`.
- [ ] **QA-17 (P0)** — Format jawaban agen: Bahasa Indonesia singkat dan bersih, tanpa simbol Markdown (`#`, `**`, `*`, `` ` ``, tabel `|...|`), emoji, em-dash, atau panah.

### M4 — Canvas, Widget, Pan/Zoom & Showcase

Target: `/workspace`, `/showcase`.

- [ ] **QA-18 (P0)** — Semua widget di `/showcase` render tanpa console error maupun hydration warning (default, loading, empty, error, angka `0`/negatif/besar, label panjang).
- [ ] **QA-19 (P0)** — Pan/zoom viewport, toolbar control, animasi masuk widget, reorder (`save_layout`), dan undo/redo urutan layout tersimpan setelah reload halaman.
- [ ] **QA-20 (P0)** — Responsif & A11y: cek viewport desktop `1440px` dan mobile `390px` (`0` horizontal overflow), navigasi keyboard (`Tab`, `Enter`, `Escape`), label form terhubung, dan kontras teks terbaca.

### M5 — Interaksi Komponen, Connections & Form

Target: `main/app/api/workspace/route.ts`, `main/app/api/workspace/connections/route.ts`.

- [ ] **QA-21 (P0)** — `set_input_value`: nilai valid tersimpan dan memicu re-resolve target; nilai di luar `min`/`max`/opsi ditolak (`400`); input yang menerima link masuk ditolak (`409 COMPONENT_READONLY`).
- [ ] **QA-22 (P0)** — Link DAG: link kompatibel terpropagasi berantai; link siklus (`A → B → A`) ditolak (`409 LINK_CYCLE`); tipe port tak cocok ditolak (`400 LINK_SHAPE_MISMATCH`).
- [ ] **QA-23 (P0)** — Connections (`POST /api/workspace/connections`): pilih input dari 1 kanvas + tabel/grafik tujuan → daftar `sources` muncul → simpan pemetaan kolom berhasil; input lintas kanvas, duplikat kolom, atau `input_type=file` ditolak (`400`).
- [ ] **QA-24 (P0)** — Submit form (`submit_form`, bila aktif pada branch): validasi wajib dan tipe per-field, `idempotencyKey` ganda tidak menduplikasi baris, tabel record langsung menampilkan baris baru.

---

## Gelombang 3 — Voice STT, Admin & Infra

### M6 — Voice STT & Admin STT

Target: `main/app/api/voice/transcribe/route.ts`, `/admin/stt`.

- [ ] **QA-25 (P0)** — Rekam suara Bahasa Indonesia berisi istilah bisnis ("omzet", "HPP", "rekonsiliasi", "Shopee") dalam format `webm`/`wav`/`m4a`/`mp3`/`ogg` → transkrip akurat masuk ke input chat.
- [ ] **QA-26 (P0)** — Audio `0` byte / corrupt / format `.txt` atau `.pdf` → `400 INVALID_AUDIO`; audio melebihi `MAX_AUDIO_BYTES` → `413 AUDIO_TOO_LARGE`.
- [ ] **QA-27 (P1)** — Audio hening 3–5 detik → `vad_filter=true` aktif dan tidak menghasilkan teks halusinasi.
- [ ] **QA-28 (P0)** — Failover/Resilience: hentikan service `athena-stt` di VPS → endpoint return `503 STT_UNAVAILABLE` dengan pesan ramah, UI tidak freeze, chat teks tetap berfungsi normal.
- [ ] **QA-29 (P1)** — Halaman `/admin/stt` menampilkan status health, latency, dan konfigurasi STT secara akurat.

### M7 — Quota, Admin & Audit/Undo

Target: `/admin`, `/admin/users`, `/admin/users/[userId]`, `undo_audit`.

- [ ] **QA-30 (P1)** — User role biasa membuka `/admin`, `/admin/users`, atau `/admin/stt` → ditolak / redirect.
- [ ] **QA-31 (P1)** — Admin mengubah limit harian/bulanan dan status aktif user → perubahan langsung berlaku pada run berikutnya (`DAILY_RUN_LIMIT` / `DAILY_TOKEN_LIMIT` / `MONTHLY_TOKEN_LIMIT`).
- [ ] **QA-32 (P1)** — `undo_audit`: klik Undo pada perubahan tarif/harga → nilai DB kembali ke snapshot lama dan audit mencatat `undone_at`; klik Undo ke-2 kali → `409 AUDIT_ALREADY_UNDONE`.

### M8 — Infrastruktur, Health & Concurrency

Target: `main/app/api/health/route.ts`, `main/app/api/supabase/health/route.ts`, VPS Podman/K3s.

- [x] **QA-33 (P1)** — `GET /api/health` dan `GET /api/supabase/health` → `200 OK` dengan latency wajar.
- [ ] **QA-34 (P1)** — Restart container `athena-stt` → cache model pada volume `stt_cache` tetap tersedia (tidak download ulang ~1,5 GB).
- [ ] **QA-35 (P1)** — Concurrency ringan: 5 request paralel ke `/api/workspace` dan 3 request paralel ke `/api/voice/transcribe` → `0` DB connection exhaustion dan `0` OOM pada VPS 15 GB RAM.

---

## Gelombang 4 — Regression & Sign-off

- [ ] Semua bug P0/P1 yang ditemukan sudah diperbaiki dan diverifikasi ulang.
- [ ] Re-run `npx tsc --noEmit`, `npm run lint`, `npm run test`, `npm run build` setelah perbaikan terakhir.
- [ ] Sanity check akhir `/workspace` dan `/showcase` di desktop (`1440px`) dan mobile (`390px`).
- [ ] Known issues P2/P3 (jika ada) didokumentasikan pada catatan rilis.

---

## Acuan Angka Data Sintetis (`QA-10`)

Sumber: `docs/MEKANISME-SISTEM.md` §6 (HPP Topi = Rp45.000, Kaos = Rp60.000, tarif estimasi awal = 8%, 1 duplikat baris `INV-002` dihapus).

| Metrik | Nilai Acuan |
|---|---|
| Total Omzet | `Rp340.000` |
| Total HPP | `Rp255.000` |
| Potongan Estimasi (8%) | `Rp27.200` |
| Laba Estimasi | `Rp57.800` |
| Net Estimasi | `Rp312.800` |
| Net Aktual Cair (`INV-001`–`INV-003`) | `Rp230.200` |
| Potongan Aktual (`INV-001`–`INV-003`) | `Rp24.800` (tarif efektif ~`9,73%` → `10%`) |
| Dana Belum Cair (`INV-004`) | `Rp78.200` |
| Selisih Net Total | `-Rp4.400` |
| Laba Pasti | `Rp35.200` |
| Topi `INV-003` Laba Aktual | `-Rp1.000` (rugi) |

---

## Klasifikasi Severity Bug

| Level | Kriteria | Kebijakan Rilis |
|---|---|---|
| **P0 (Blocker)** | Crash, data korup, salah hitung uang, bypass approval/RLS, tidak bisa login/chat/upload | Wajib fix sebelum rilis |
| **P1 (Critical)** | Fitur utama gagal di edge case umum, SSE putus, STT gagal tanpa error jelas, undo gagal | Wajib fix sebelum rilis |
| **P2 (Major)** | Glitch UI/layout minor, pesan error kurang jelas, performa lambat tapi tetap selesai | Fix jika sempat / catat known issue |
| **P3 (Minor)** | Kosmetik atau typo kecil | Backlog |

---

## Template Bug Report

```markdown
### [BUG-XX] <Judul singkat>
- **Severity**: P0 / P1 / P2 / P3
- **Test Case**: QA-XX
- **Environment**: Lokal / Staging / VPS · Branch/Commit · Browser/Viewport
- **Langkah Reproduksi**:
  1. ...
  2. ...
- **Expected**: ...
- **Actual**: ...
- **Bukti**: screenshot / log server / response status & body (tanpa secret)
- **Status**: Open / Fixed / Verified
```

---

## Sign-off

| Peran | Nama | Keputusan | Tanggal |
|---|---|---|---|
| QA Tester | | `[ ] Go` · `[ ] No-Go` | |
| Developer | | `[ ] Go` · `[ ] No-Go` | |
