# Laporan Quality Control (QC) — Athena

Inspeksi kendali mutu (code, security, database, build, dan review commit `c9407e3`) pada branch `testing-app`.

## Ringkasan Keputusan QC

| Field | Nilai |
|---|---|
| Branch / Commit | `testing-app` @ `c9407e3` (basis `main` @ `7daaecc`) |
| Tanggal Inspeksi | `2027-01-01` (WIB) |
| Acuan Pengujian | [QA-TEST-PLAN.md](./QA-TEST-PLAN.md) · [QA-TEST-RESULTS.md](./QA-TEST-RESULTS.md) |
| **Verdict QC** | **GO (Automated Gates 100% Green; Manual E2E Pending)** |
| Ringkasan Defect | **0 P0** · **0 P1** · **0 P2 terbuka** · **1 P3 (note skipped tests)** — `[QC-01]` s/d `[QC-06]` **Fixed & Verified** |

> [!TIP]
> Seluruh defect blocker/major (`[QC-01]` s/d `[QC-05]`) dan warning lint (`[QC-06]`) sudah diperbaiki dan diverifikasi ulang (`37/37` RLS aktif, `0` warning `db:check` & `lint`, `20/20` live HTTP probes lulus). Tersisa uji manual E2E (2 akun RLS, `AccountDialog` live, dataset §6, mikrofon/VPS STT).

---

## 1. Domain 1 — Security & Authorization QC

| Aspek Pemeriksaan | Cakupan | Status | Bukti |
|---|---|---|---|
| Auth & CSRF pada API route | 13 route `main/app/api/**/route.ts` | **PASS** | Semua handler mutasi (`POST`/`DELETE`) memanggil `checkSameOrigin(request)` dan `requireUser()`; semua `GET` privat memanggil `requireUser()`. Probe cross-origin `Origin: https://evil.example` → `403 FORBIDDEN`; tanpa session → `401 UNAUTHENTICATED`. |
| Otorisasi Server Actions Admin | `app/admin/stt/actions.ts`, `app/admin/users/[userId]/actions.ts` | **PASS** | `saveSttSettingsAction`, `testSttConnectionAction`, dan `updateUserLimitsAction` seluruhnya memvalidasi `getAdminContext()` sebelum eksekusi. |
| Kebersihan Secret & XSS | `main/{app,components,lib}/**/*.{ts,tsx}` | **PASS** | `0` hardcoded key (`sk-`, `sb_secret_`, JWT `eyJhbGciOi`) dan `0` pemakaian `dangerouslySetInnerHTML` di kode produksi (hanya assertion negatif di `security-ops.test.ts`). |
| Row Level Security (RLS) Supabase | 37 tabel schema `public` | **PASS** | **`37/37` aktif RLS** (`missing: []`) setelah migrasi `0013_stt_settings_rls.sql` diterapkan live + `REVOKE ALL FROM anon, authenticated`. (`[QC-01]` Fixed & Verified) |
| Minimasi eksposur metadata | `GET /api/agent` | **PASS** | Response publik: `{"status":"ok","engine":"@langchain/langgraph","mode":"llm"}` tanpa field `model`. (`[QC-02]` Fixed & Verified) |
| Validasi input `DELETE /api/me/account` | `main/app/api/me/account/route.ts` | **PASS** | Guard `try/catch` + cek objek mengembalikan `400 INVALID_JSON` bila body bukan objek JSON valid. (`[QC-03]` Fixed & Verified) |
| Edge redirect route `/admin*` | `main/lib/supabase/proxy.ts`, `main/app/admin/**` | **PASS** | `/workspace`, `/admin`, `/admin/users`, dan `/admin/stt` seluruhnya langsung mengembalikan HTTP `307 -> /auth/login?next=...`. (`[QC-04]` Fixed & Verified) |

---

## 2. Domain 2 — Database & Migration QC

| Aspek Pemeriksaan | Status | Bukti |
|---|---|---|
| Konsistensi schema Drizzle (`npm run db:check`) | **PASS** | `Everything's fine`, `exit 0`, **`0` warning**. |
| Konektivitas DB & Auth live | **PASS** | `GET /api/health` → `200` (`238ms`, `db: "ok"`); `GET /api/supabase/health` → `200` (`1754ms`, `authHealthy: true`). |
| Urutan timestamp journal migrasi | **PASS** | `0012_stt_settings` (`1798622671000`) > `0011_interactive_workspace` (`1798622670291`), `0013_stt_settings_rls` paling baru. (`[QC-05]` Fixed & Verified) |
| RLS `public.stt_settings` | **PASS** | `0013_stt_settings_rls.sql` diterapkan live; `pg_tables` mengonfirmasi `37/37` tabel `public` aktif RLS (`missing: []`). (`[QC-01]` Fixed & Verified) |

---

## 3. Domain 3 — Code Quality, Build & Review Commit `c9407e3`

| Gate / File | Status | Bukti |
|---|---|---|
| TypeScript (`npx tsc --noEmit`) | **PASS** | `exit 0`, `0` error. |
| ESLint (`npm run lint`) | **PASS** | `exit 0`, **`0` error, `0` warning**. (`[QC-06]` Fixed & Verified) |
| Vitest (`npm run test`) | **PASS** | `32 passed \| 1 skipped (33)` files, `178 passed \| 4 skipped (182)` tests (`39.06s`) → **`[QC-07]` (P3 note)**. |
| Production Build (`npm run build`) | **PASS** | Next.js `16.5.3` Turbopack, `25/25` static/PPR pages generated. |
| Live HTTP Smoke Probes (`qa-smoke.mts`) | **PASS** | **`20/20 passed, 0 failed`** (`127.0.0.1:3099`). |
| `main/app/page.tsx` (`c9407e3`) | **PASS** | Perubahan metadata judul/deskripsi landing bersih (`"Workspace AI untuk Analisis Bisnis"`). |
| `main/components/landing/FeaturesSection.tsx` (`c9407e3`) | **PASS** | Memakai semantik `<table>` + `<caption className="sr-only">`, `aria-live="polite"`, `aria-pressed`, `tabular-nums`, dan bebas hydration hazard. |
| `main/components/system/AccountDialog.tsx` (`c9407e3`) | **PASS** | Memakai `<dialog>` native, `aria-labelledby`, fokus terlihat, 3 tab (`Akun`, `Analisis`, `Data`), serta konfirmasi hapus 2 tahap (`"HAPUS"`) + `revision` lock. |

---

## 4. Matriks Defect & Prioritas Perbaikan

| ID | Severity | Lokasi | Dampak | Aksi Perbaikan Spesifik |
|---|---|---|---|---|
| **`[QC-01]`** | **P0 (Blocker)** | `main/drizzle/0012_stt_settings.sql` & Supabase live | Tabel `public.stt_settings` (berisi `groq_api_key_enc`, `vps_api_key_enc`, `vps_url`) belum dilindungi RLS (`36/37` tabel aktif). | Buat migrasi baru: `ALTER TABLE "public"."stt_settings" ENABLE ROW LEVEL SECURITY;` dan `REVOKE ALL ON TABLE "public"."stt_settings" FROM anon, authenticated;`, terapkan live, lalu verifikasi `37/37` aktif RLS. |
| **`[QC-02]`** | **P2 (Major)** | `main/app/api/agent/route.ts` | `GET /api/agent` tanpa auth membocorkan nama model LLM aktif. | Hapus field `model` dari response publik atau lindungi dengan `requireUser()`. |
| **`[QC-03]`** | **P2 (Major)** | `main/app/api/me/account/route.ts` | `DELETE /api/me/account` memanggil `request.json()` tanpa penanganan parse error (`400`), berisiko `500` untuk body invalid. | Bungkus parsing JSON dengan `try/catch` (return `400 INVALID_JSON`) dan validasi `{ confirm, revision }` dengan Zod. |
| **`[QC-04]`** | **P2 (Major)** | `main/lib/supabase/proxy.ts` | `/admin*` belum di-redirect HTTP `307` di edge (baru streamed `<Suspense>` redirect HTTP `200`). | Tambahkan pengecekan `/admin` dan `/admin/` di `updateSession` agar konsisten dengan `/workspace` (cek role admin tetap di Server Component). |
| **`[QC-05]`** | **P2 (Major)** | `main/drizzle/meta/_journal.json` | Timestamp `when` pada `0012_stt_settings` lebih kecil dari `0011_interactive_workspace`, berisiko dilewati migrator Drizzle. | Naikkan `when` entry `0012_stt_settings` menjadi `> 1798622670291`, lalu jalankan ulang `npm run db:check` (pastikan bebas warning). |
| **`[QC-06]`** | **P3 (Minor)** | `main/components/showcase/ShowcaseWorkspaceProvider.tsx` | `7` ESLint warning `@typescript-eslint/no-unused-vars` (`sampleAuditLogs`, `sampleCanvases`, `sampleComponents`, `sampleFiles`, `sampleLinks`, `samplePendingActions`, `sampleSelfCheck`). | Hapus import yang tidak terpakai agar output lint bersih. |
| **`[QC-07]`** | **P3 (Minor)** | `issue22-routes.test.ts`, `issue23.test.ts`, `interactive-workspace.test.ts`, `db-read-recovery.test.ts` | `4` test integrasi di-skip pada eksekusi lokal standar. | Dokumentasikan env flag pengaktifan test integrasi di CI atau jalankan suite integrasi sebelum rilis final. |

---

## 5. Checklist Menuju Status GO

- [x] **`[QC-01]`** (Wajib) Aktifkan RLS & revoke grant `anon`/`authenticated` pada `public.stt_settings`, lalu re-check `pg_tables` (`37/37` aktif).
- [x] **`[QC-05]`** (Disarankan) Perbaiki timestamp `when` di `_journal.json` agar `npm run db:check` bebas warning.
- [x] **`[QC-02]`**, **`[QC-03]`**, **`[QC-04]`** (Disarankan) Rapikan eksposur `GET /api/agent`, guard JSON `DELETE /api/me/account`, dan edge redirect `/admin*` di `proxy.ts`.
- [x] **`[QC-06]`** Bersihkan 7 unused imports di `ShowcaseWorkspaceProvider.tsx` (`0` warning ESLint).
- [ ] Selesaikan uji manual tersisa di [QA-TEST-RESULTS.md](./QA-TEST-RESULTS.md#5-sisa-uji-manual-yang-perlu-dijalankan) (2 akun RLS, `AccountDialog` live `QA-36`, dataset sintetis §6, mikrofon + failover `athena-stt`, mobile `390px`).
- [x] Re-run gate akhir (`tsc`, `lint`, `test`, `db:check`, `rls`, `build`, `20/20` live HTTP probes).

---

## Sign-off QC

| Peran | Nama | Keputusan | Tanggal |
|---|---|---|---|
| QC Inspector | | `[x] GO (automated)` · `[ ] NO-GO` | `2027-01-01` |
| Developer | | `[ ] GO` · `[ ] NO-GO` | |
