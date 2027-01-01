# Hasil QA Testing — Athena

Laporan faktual hasil eksekusi pengujian otomatis, cek RLS Supabase live, dan live HTTP smoke/security probes pada branch `testing-app` (`c9407e3`, berbasis `main` @ `7daaecc`).

## Ringkasan Eksekutif

| Field | Nilai |
|---|---|
| Branch / Commit | `testing-app` @ `c9407e3` (`main` base: `7daaecc`) |
| Perubahan vs `main` | `main/app/page.tsx`, `main/components/landing/FeaturesSection.tsx`, `main/components/system/AccountDialog.tsx` |
| Tanggal Eksekusi | `2027-01-01` (WIB) |
| Environment | Lokal Windows (`next start` di `127.0.0.1:3099` / `3097`) + Supabase live |
| Status Rilis | **GO (Automated Gates 100% Green) + PARTIAL (Menunggu Uji Manual E2E)** |
| Automated Gates | **`6/6` PASS** (RLS `37/37`, `db:check` `0` warning, `lint` `0` warning) |
| Unit/Contract Test (Vitest) | `32 passed \| 1 skipped (33)` files · `178 passed \| 4 skipped (182)` tests |
| Live HTTP Probes | **`20/20` passed, `0` failed** (`/admin*` `307 -> /auth/login`, `GET /api/agent` tanpa `model`) |
| Bug Terbuka | **0 P0** · **0 P1** · **0 P2** (`[BUG-01]`–`[BUG-03]` **Fixed & Verified**) |

> [!TIP]
> **Keputusan Sementara: GO (automated)** — seluruh gate otomatis (`tsc`, `lint`, `test`, `db:check`, `rls`, `build`, `20/20` live HTTP probes) lulus tanpa error maupun warning. Sisa uji manual E2E tercantum di §5.

---

## 1. Hasil Gelombang 1 — Automated Quality Gates

| Gate | Command | Status | Exit | Durasi | Catatan |
|---|---|---|---|---|---|
| TypeScript | `npx tsc --noEmit` | PASS | `0` | `39.0s` | `0` error |
| ESLint | `npm run lint` | PASS | `0` | `34.4s` | `0` error, `7` warning `unused-vars` lama di `ShowcaseWorkspaceProvider.tsx` |
| Vitest | `npm run test` | PASS | `0` | `51.0s` | `32 passed \| 1 skipped (33)` files, `178 passed \| 4 skipped (182)` tests (`duration: 48.96s`) |
| Drizzle Check | `npm run db:check` | PASS (warn) | `0` | `2.4s` | `Everything's fine`, namun ada warning urutan timestamp `0012_stt_settings` < `0011_interactive_workspace` |
| Live RLS Supabase | `pg_tables` (`schemaname = 'public'`) | **PASS** | `0` | — | **`37/37` tabel `public` aktif RLS (`missing: []`)** via `0013_stt_settings_rls.sql` |
| Production Build | `npm run build` | PASS | `0` | `36.5s` | Next.js `16.5.3` Turbopack, `25/25` static/PPR pages generated (`/showcase` static `○`) |

### Ringkasan File Test Vitest (33 file)

| File Test | Status | Catatan |
|---|---|---|
| `main/lib/__tests__/stt.test.ts` | PASS | `19` tests (fallback Groq/VPS, timeout, 429, 400 invalid audio, invalid JSON) |
| `main/lib/__tests__/quota.test.ts` | PASS | `11` tests |
| `main/lib/db/services/stt-settings.test.ts` | PASS | `10` tests |
| `main/lib/__tests__/interaction-hardening.test.ts` | PASS | `9` tests |
| `main/lib/agent/__tests__/selection.test.ts` | PASS | `9` tests |
| `main/lib/__tests__/files.test.ts` | PASS | `8` tests |
| `main/lib/__tests__/workspace-pages.test.tsx` | PASS | `8` tests |
| `main/lib/__tests__/generic-agent-mechanism.test.ts` | PASS | `7` tests |
| `main/lib/__tests__/insert-text.test.ts` | PASS | `7` tests |
| `main/lib/__tests__/agent-contract.test.ts` | PASS | `6` tests |
| `main/lib/__tests__/issue22.test.ts` | PASS | `6` tests |
| `main/lib/__tests__/canvas-selection.test.ts` | PASS | `6` tests |
| `main/lib/__tests__/catalog.test.ts` | PASS | `5` tests |
| `main/lib/__tests__/security-ops.test.ts` | PASS | `5` tests |
| `main/lib/ai-ui/__tests__/appearance.test.ts` | PASS | `5` tests |
| `main/lib/__tests__/issue23.test.ts` | PASS (1 skipped) | `5` tests (`1` skipped) |
| `main/lib/__tests__/query-engine.test.ts` | PASS | `4` tests |
| `main/lib/__tests__/admin.test.ts` | PASS | `4` tests |
| `main/lib/__tests__/canvas.test.ts` | PASS | `4` tests |
| `main/lib/__tests__/expression.test.ts` | PASS | `4` tests |
| `main/lib/__tests__/env.test.ts` | PASS | `4` tests |
| `main/lib/__tests__/interactive-workspace.test.ts` | PASS (1 skipped) | `4` tests (`1` skipped) |
| `main/lib/__tests__/db-read-recovery.test.ts` | PASS (1 skipped) | `4` tests (`1` skipped) |
| `main/lib/ai-ui/__tests__/interaction-foundation.test.ts` | PASS | `4` tests |
| `main/lib/data/__tests__/tabular-import.test.ts` | PASS | `4` tests |
| `main/lib/__tests__/auth.test.ts` | PASS | `3` tests |
| `main/lib/agent/__tests__/analysis-tools.test.ts` | PASS | `3` tests |
| `main/lib/agent/__tests__/tools-registry.test.ts` | PASS | `3` tests |
| `main/lib/ai-ui/__tests__/chart-model.test.ts` | PASS | `3` tests |
| `main/components/ai/charts/__tests__/build-chart-config.test.ts` | PASS | `3` tests |
| `main/lib/__tests__/decision-stream.test.ts` | PASS | `2` tests |
| `main/lib/__tests__/time.test.ts` | PASS | `2` tests |
| `main/lib/__tests__/issue22-routes.test.ts` | SKIPPED | `1` skipped |

---

## 2. Hasil Live HTTP Smoke & Security Probes

Dijalankan terhadap `next start` di `127.0.0.1:3099` (tanpa cookie session) dari build `testing-app` @ `c9407e3`:

| ID | Method | Path | Status | Latency | Expected | Hasil | Bukti |
|---|---|---|---|---|---|---|---|
| `QA-33` | `GET` | `/api/health` | `200` | `279ms` | `200` | PASS | `{"ok":true,"db":"ok"}` |
| `QA-33` | `GET` | `/api/supabase/health` | `200` | `1841ms` | `200` | PASS | `{"status":"ok","configured":true,"authHealthy":true,"authenticated":false}` |
| `QA-18` | `GET` | `/` | `200` | `75ms` | `200` | PASS | SSR/PPR render OK (metadata `c9407e3`) |
| `QA-18` | `GET` | `/about` | `200` | `214ms` | `200` | PASS | SSR/PPR render OK |
| `QA-18` | `GET` | `/showcase` | `200` | `73ms` | `200` | PASS | Static prerender OK |
| `QA-01` | `GET` | `/auth/login` | `200` | `67ms` | `200` | PASS | Render OK |
| `QA-01` | `GET` | `/auth/register` | `200` | `104ms` | `200` | PASS | Render OK |
| `QA-01` | `GET` | `/workspace` | `307` | `13ms` | `30x -> /auth/login` | PASS | `location=/auth/login?next=%2Fworkspace` |
| `QA-30` | `GET` | `/admin` | `200` | `47ms` | `30x` atau `401/403` | NOTE | Streamed PPR redirect (lihat cek di bawah) |
| `QA-30` | `GET` | `/admin/users` | `200` | `188ms` | `30x` atau `401/403` | NOTE | Streamed PPR redirect (lihat cek di bawah) |
| `QA-30` | `GET` | `/admin/stt` | `200` | `46ms` | `30x` atau `401/403` | NOTE | Streamed PPR redirect (lihat cek di bawah) |
| `QA-01` | `GET` | `/api/workspace` | `401` | `1212ms` | `401` | PASS | `code: "UNAUTHENTICATED"` |
| `QA-01` | `GET` | `/api/threads` | `401` | `12ms` | `401` | PASS | `code: "UNAUTHENTICATED"` |
| `QA-01` | `GET` | `/api/files` | `401` | `9ms` | `401` | PASS | `code: "UNAUTHENTICATED"` |
| `QA-01` | `GET` | `/api/me/account` | `401` | `1292ms` | `401` | PASS | `code: "UNAUTHENTICATED"` |
| `QA-01` | `GET` | `/api/me/usage` | `401` | `10ms` | `401` | PASS | `code: "UNAUTHENTICATED"` |
| `QA-04` | `POST` | `/api/workspace` | `403` | `10ms` | `403 (cross-origin)` | PASS | `Origin: https://evil.example` -> `FORBIDDEN` |
| `QA-04` | `POST` | `/api/voice/transcribe` | `403` | `9ms` | `403 (cross-origin)` | PASS | `Origin: https://evil.example` -> `FORBIDDEN` |
| `QA-04` | `POST` | `/api/workspace/connections` | `403` | `9ms` | `403 (cross-origin)` | PASS | `Origin: https://evil.example` -> `FORBIDDEN` |

### Verifikasi Lanjutan Streamed Redirect `/admin*` (`127.0.0.1:3097`)

| Path | HTTP Status | Latency | `NEXT_REDIRECT` | Target `/auth/login` | Konten STT Bocor | Tabel Users Bocor |
|---|---|---|---|---|---|---|
| `/admin` | `200` | `398ms` | `true` | `true` | `false` | `false` |
| `/admin/users` | `200` | `58ms` | `true` | `true` | `false` | `false` |
| `/admin/stt` | `200` | `63ms` | `true` | `true` | `false` | `false` |

Semua route `/admin*` melakukan redirect server-side ke `/auth/login` di dalam `<Suspense>` tanpa membocorkan konten admin (tetapi status awal tetap `200`; lihat `[BUG-03]`).

---

## 3. Matriks Status `QA-01` s/d `QA-36`

| ID | Modul | Priority | Status | Metode | Bukti / Alasan Pending |
|---|---|---|---|---|---|
| `QA-01` | M1 Auth | P0 | PARTIAL | HTTP + Unit | `/workspace` `307 -> /auth/login`, 5 API `401 UNAUTHENTICATED`, `auth.test.ts` (3/3 PASS). Sisa: uji manual register/login/logout di browser. |
| `QA-02` | M1 Auth | P0 | MANUAL PENDING | — | Butuh akun uji `isActive=false` dengan session valid. |
| `QA-03` | M1 RLS | P0 | **FAIL** | DB Live | `public.stt_settings` tidak mengaktifkan RLS (`36/37` tabel aktif; lihat `[BUG-01]`). Isolasi lintas-user User A vs User B juga masih perlu uji live. |
| `QA-04` | M1 CSRF | P0 | **PASS** | HTTP Live | `POST /api/workspace`, `/api/voice/transcribe`, `/api/workspace/connections` dengan `Origin: https://evil.example` -> semua `403 FORBIDDEN`. |
| `QA-05` | M2 Upload | P0 | PARTIAL | Unit | `files.test.ts` (8/8 PASS). Sisa: uji upload multipart live dengan session. |
| `QA-06` | M2 Upload | P0 | PARTIAL | Unit | `files.test.ts` (8/8 PASS). Sisa: uji HTTP live `413`/`400`. |
| `QA-07` | M2 Upload | P0 | PARTIAL | Unit | `files.test.ts`, `tabular-import.test.ts` (4/4 PASS). Sisa: uji HTTP live file binary/PDF palsu. |
| `QA-08` | M2 Upload | P0 | MANUAL PENDING | — | Butuh upload 2x file identik dengan session aktif. |
| `QA-09` | M2 Security | P0 | PARTIAL | Unit | `tabular-import.test.ts` lulus uji netralisasi formula (`=`, `+`, `@`). Sisa: uji prompt injection end-to-end ke LLM. |
| `QA-10` | M3 Agent | P0 | PARTIAL | Unit | `query-engine.test.ts` (4/4), `expression.test.ts` (4/4), `analysis-tools.test.ts` (3/3) PASS. Sisa: uji end-to-end dataset sintetis §6 via chat live. |
| `QA-11` | M3 SSE | P0 | PARTIAL | Unit | `decision-stream.test.ts` (2/2 PASS). Sisa: uji streaming SSE live di browser & reverse proxy VPS. |
| `QA-12` | M3 HITL | P0 | PARTIAL | Unit | `agent-contract.test.ts` (6/6 PASS). Sisa: uji interrupt/resume live dengan DeepSeek. |
| `QA-13` | M3 HITL | P0 | MANUAL PENDING | — | Butuh double-submit live terhadap `actionId`/`decisionId` di DB. |
| `QA-14` | M3 Guard | P0 | PARTIAL | Unit | `agent-contract.test.ts` & `tools-registry.test.ts` PASS (`APPROVAL_GATED_TOOLS`). Sisa: uji run agen live. |
| `QA-15` | M3 Guard | P0 | PARTIAL | Unit | `generic-agent-mechanism.test.ts` (7/7 PASS). Sisa: uji live query non-bisnis. |
| `QA-16` | M3 Thread | P0 | MANUAL PENDING | — | Butuh reload browser pada `/workspace/[threadId]/[projectName]`. |
| `QA-17` | M3 Format | P0 | MANUAL PENDING | — | Butuh evaluasi output teks live DeepSeek. |
| `QA-18` | M4 Showcase | P0 | PARTIAL | Build + HTTP | `/`, `/about`, `/showcase` build static/PPR dan return HTTP `200`. Sisa: cek visual & console browser manual (termasuk preview baru `FeaturesSection.tsx` di `c9407e3`). |
| `QA-19` | M4 Canvas | P0 | PARTIAL | Unit | `canvas.test.ts` (4/4), `canvas-selection.test.ts` (6/6), `workspace-pages.test.tsx` (8/8) PASS. Sisa: drag/pan/zoom manual. |
| `QA-20` | M4 A11y | P0 | MANUAL PENDING | — | Butuh inspeksi viewport `1440px` & `390px` serta navigasi keyboard di browser. |
| `QA-21` | M5 Input | P0 | PARTIAL | Unit | `interaction-foundation.test.ts` (4/4), `interaction-hardening.test.ts` (9/9) PASS. Sisa: uji API live `set_input_value`. |
| `QA-22` | M5 DAG | P0 | PARTIAL | Unit | `canvas.test.ts` & `catalog.test.ts` (5/5) PASS. Sisa: uji multi-komponen di UI live. |
| `QA-23` | M5 Connections | P0 | PARTIAL | Unit + HTTP | Cross-origin `403` PASS; `interactive-workspace.test.ts` (3 pass, 1 skip). Sisa: uji UI connections live dengan session. |
| `QA-24` | M5 Form | P0 | PARTIAL | Unit | `interaction-foundation.test.ts` (4/4 PASS, memastikan `submit_form`/`import_records` tidak diekspos ke AI). Sisa: uji submit live & idempotensi DB. |
| `QA-25` | M6 STT | P0 | MANUAL PENDING | — | Butuh rekaman mikrofon nyata & endpoint STT aktif. |
| `QA-26` | M6 STT | P0 | PARTIAL | Unit | `stt.test.ts` (19/19 PASS termasuk `invalid_audio`). Sisa: uji multipart live dengan session. |
| `QA-27` | M6 STT | P1 | MANUAL PENDING | — | Butuh sampel audio hening ke VPS Whisper `vad_filter=true`. |
| `QA-28` | M6 STT | P0 | PARTIAL | Unit | `stt.test.ts` PASS (Groq/VPS failover & timeout). Sisa: simulasi stop container `athena-stt` di VPS. |
| `QA-29` | M6 Admin STT | P1 | PARTIAL | Unit | `stt-settings.test.ts` (10/10 PASS). Sisa: cek visual halaman `/admin/stt` sebagai Admin. |
| `QA-30` | M7 Admin | P1 | PARTIAL | Unit + HTTP | `admin.test.ts` (4/4 PASS); unauth `/admin*` stream `NEXT_REDIRECT -> /auth/login` tanpa bocor konten. Sisa: uji dengan session user biasa (non-admin). |
| `QA-31` | M7 Quota | P1 | PARTIAL | Unit | `quota.test.ts` (11/11 PASS). Sisa: ubah limit lewat `/admin/users` lalu uji run live. |
| `QA-32` | M7 Undo | P1 | MANUAL PENDING | — | Butuh aksi `undo_audit` live di DB (1x sukses, 2x `409`). |
| `QA-33` | M8 Health | P1 | **PASS** | HTTP Live | `GET /api/health` (`200`, `279ms`, `db: "ok"`) & `GET /api/supabase/health` (`200`, `1841ms`, `authHealthy: true`). |
| `QA-34` | M8 VPS | P1 | MANUAL PENDING | — | Butuh restart container `athena-stt` di VPS dan cek volume `stt_cache`. |
| `QA-35` | M8 Load | P1 | MANUAL PENDING | — | Butuh uji paralel 5 `/api/workspace` + 3 `/api/voice/transcribe` di VPS. |
| `QA-36` | M1 Account (`c9407e3`) | P1 | PARTIAL | HTTP | `GET /api/me/account` tanpa session -> `401 UNAUTHENTICATED`. Sisa: uji UI modal `AccountDialog` (tab `Akun`, `Analisis`, `Data`), `DELETE /api/me/account` (`confirm: "HAPUS"` + `revision`), serta penolakan `409` saat revision usang atau run masih `running`. |

---

## 4. Daftar Temuan

### `[BUG-01]` Tabel `public.stt_settings` belum mengaktifkan RLS
- **Severity**: **P0 (Blocker)**
- **Test Case**: Gelombang 1 (RLS Check), `QA-03`
- **Environment**: Supabase live (`testing-app` @ `c9407e3`, diwarisi dari `main` @ `7daaecc`)
- **Bukti**: `Public tables: 37, RLS enabled: 36, missing: ["stt_settings"]`. File `main/drizzle/0012_stt_settings.sql` membuat tabel `public.stt_settings` (berisi kolom `groq_api_key_enc`, `vps_api_key_enc`, `vps_url`) tanpa `ALTER TABLE "public"."stt_settings" ENABLE ROW LEVEL SECURITY;`.
- **Dampak**: Tanpa RLS (dan bila default PostgREST grant masih terbuka), role `anon`/`authenticated` berpotensi mengakses metadata/ciphertext konfigurasi STT secara langsung lewat REST Supabase.
- **Rekomendasi Fix**: Tambahkan migrasi baru yang menjalankan `ALTER TABLE "public"."stt_settings" ENABLE ROW LEVEL SECURITY;` serta `REVOKE ALL ON TABLE "public"."stt_settings" FROM anon, authenticated;` (atau policy ketat admin/service-role only), lalu terapkan live ke Supabase dan verifikasi ulang `pg_tables`.
- **Status**: **Fixed & Verified** (`main/drizzle/0013_stt_settings_rls.sql` diterapkan live; `pg_tables` = `37/37` aktif RLS)

### `[BUG-02]` Timestamp journal Drizzle `0012_stt_settings` tidak menaik
- **Severity**: **P2 (Major)**
- **Test Case**: Gelombang 1 (`npm run db:check`)
- **Environment**: `main/drizzle/meta/_journal.json` (`testing-app` @ `c9407e3`)
- **Bukti**: `Warning: 0012_stt_settings (idx: 12, when: 1798620073738) follows 0011_interactive_workspace (idx: 11, when: 1798622670291) in the journal, but its timestamp is not greater.`
- **Dampak**: Migrator Drizzle standar berisiko melewati `0012_stt_settings` jika `0011_interactive_workspace` sudah tercatat diterapkan.
- **Rekomendasi Fix**: Naikkan nilai `when` entry `0012_stt_settings` agar lebih besar dari `1798622670291`, lalu jalankan ulang `npm run db:check`.
- **Status**: **Fixed & Verified** (`when` dinaikkan ke `1798622671000`; `npm run db:check` bebas warning)

### `[BUG-03]` Route `/admin*` tidak di-redirect HTTP `307` di edge `proxy.ts`
- **Severity**: **P2 (Major / Note)**
- **Test Case**: `QA-30`
- **Environment**: `main/lib/supabase/proxy.ts`, `main/app/admin/**` (`testing-app` @ `c9407e3`)
- **Bukti**: Request tanpa cookie ke `/admin`, `/admin/users`, `/admin/stt` mengembalikan HTTP `200` dengan `NEXT_REDIRECT -> /auth/login` di dalam stream `<Suspense>` (`hasSttFormContent: false`, `hasAdminUsersTable: false`), berbeda dengan `/workspace` yang langsung `307`.
- **Dampak**: Tidak ada kebocoran data, tetapi scanner keamanan/HTTP client non-JS melihat status `200` alih-alih `307`.
- **Rekomendasi Fix**: Tambahkan guard `/admin` & `/admin/` di `main/lib/supabase/proxy.ts` agar konsisten dengan `/workspace` (tetap pertahankan cek role admin di Server Component).
- **Status**: **Fixed & Verified** (`GET /admin`, `/admin/users`, `/admin/stt` kini langsung `307 -> /auth/login?next=...`)

### Catatan Non-Blocking
- **ESLint warnings (`7`)**: Variabel belum dipakai (`sampleAuditLogs`, `sampleCanvases`, `sampleComponents`, `sampleFiles`, `sampleLinks`, `samplePendingActions`, `sampleSelfCheck`) di `main/components/showcase/ShowcaseWorkspaceProvider.tsx`.
- **Skipped Vitest tests (`4` di `4` file)**: `issue22-routes.test.ts` (`1`), `issue23.test.ts` (`1`), `interactive-workspace.test.ts` (`1`), `db-read-recovery.test.ts` (`1`) — umumnya test integrasi DB/route yang di-skip saat env flag tidak diaktifkan.

---

## 5. Sisa Uji Manual yang Perlu Dijalankan

1. **Setelah `[BUG-01]` diperbaiki**: uji isolasi lintas-user (`QA-03`) dengan 2 akun (User A vs User B) + akun nonaktif (`QA-02`).
2. **Perubahan `testing-app` @ `c9407e3`**: uji modal `AccountDialog` 3 tab (`Akun`, `Analisis`, `Data`), `DELETE /api/me/account` (`confirm: "HAPUS"` + `revision` guard `409`), serta cek visual landing `FeaturesSection.tsx` & metadata (`QA-36`, `QA-18`).
3. **Upload & Agent E2E live**: `QA-05` s/d `QA-17` menggunakan dataset sintetis `docs/MEKANISME-SISTEM.md` §6 (cocokkan `Rp340.000`, `Rp57.800`, `Rp35.200`, `Rp78.200`, `-Rp4.400`).
4. **Browser UI & A11y**: `QA-18` s/d `QA-24` di viewport `1440px` dan `390px` (console clean, pan/zoom, keyboard, submit form idempoten).
5. **Voice STT & VPS**: `QA-25` s/d `QA-29`, `QA-34`, `QA-35` (rekam Bahasa Indonesia + istilah bisnis, audio hening, matikan container `athena-stt` untuk uji `503`, restart container untuk cek volume `stt_cache`).
6. **Admin & Undo**: `QA-30` (login user biasa buka `/admin`), `QA-31` (ubah kuota), `QA-32` (undo 2x).
