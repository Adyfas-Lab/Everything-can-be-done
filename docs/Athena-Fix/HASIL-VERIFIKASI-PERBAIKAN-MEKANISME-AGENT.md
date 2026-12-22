# Hasil Verifikasi Perbaikan Mekanisme Agent

> Status keseluruhan: **TERVERIFIKASI DENGAN CATATAN (menunggu keputusan dan tanda tangan Owner)**.
> Tanggal verifikasi: 22 Desember 2026.
> Acuan: [VERIFIKASI-PERBAIKAN-MEKANISME-AGENT.md](file:///c:/Users/akbar/Documents/Everything-can-be-done/docs/Athena-Fix/VERIFIKASI-PERBAIKAN-MEKANISME-AGENT.md) dan [BASELINE-M0.md](file:///c:/Users/akbar/Documents/Everything-can-be-done/docs/Athena-Fix/BASELINE-M0.md).
> Peran: Verifier Independen (audit read-only atas kode aplikasi; tidak ada perubahan pada `main/lib/`, `main/app/`, `main/components/`, `main/drizzle/`, `main/scripts/`, atau `main/fixtures/`).

---

## 3. Artefak, lingkungan, dan status prasyarat

| Item | Nilai |
|---|---|
| Repo / branch | `Everything-can-be-done` / `main` |
| Commit dasar (HEAD) | `a3d0448e7572254a3e54478b69c443d566d9a9cf` (`Document: Athena Fix v0.1`, dengan working tree perubahan implementasi yang belum di-commit) |
| Tanggal | 2026-12-22 |
| Environment | Lokal (Windows, Node.js terhubung ke Supabase remote `eu-west-1` dan API DeepSeek live) |
| URL | Pengujian langsung terhadap modul runtime (`ingestGenericFile`, `invokeAgent`, `replayThreadSession`, `executeQuerySpec`) dan DB Supabase live; route `GET /api/agent` diaudit di kode |
| Node / npm | `v26.8.2` / `11.19.1` |
| Model (`DEEPSEEK_MODEL`) | `deepseek-chat` (`mode: "llm"`, terkonfirmasi via `hasLlmCredentials() === true`) |
| `ATHENA_LOG_LEVEL` | `debug` selama pengambilan bukti log |
| Proyek Supabase | Workspace uji `61becca7-034c-4561-96e5-61477cef6ad7` (remote `eu-west-1`; kredensial tidak dicatat) |
| Migrasi terakhir yang diterapkan | `0005_generic_agent_mechanism.sql`, `0006_generic_agent_rls.sql` (seluruh 7 file `0000`–`0006` valid via `npm run db:check`) |
| Versi fixture | `main/fixtures/retail_income.csv`, `service_invoices.csv`, `clinic_invoices.xlsx` + `shipment_holdout.csv` (in-memory khusus verifier, tidak ditulis ke repo) |
| Tautan baseline M0 | [BASELINE-M0.md](file:///c:/Users/akbar/Documents/Everything-can-be-done/docs/Athena-Fix/BASELINE-M0.md) (7 run pra-overhaul, commit `1a5e3bb`) |
| Perintah tes otomatis | `npm run test` (`vitest run`), `npm run db:check`, `npx tsc --noEmit`, `npm run lint`, `npm run build` |

Checklist prasyarat:

- [x] `npm run lint` lulus (`EXIT_LINT=0`), `npx tsc --noEmit` lulus (`EXIT_TSC=0`), `npm run build` lulus (`EXIT_BUILD=0`, Next.js 16.5.3 Turbopack, 18/18 halaman).
- [x] Perintah tes otomatis tersedia: `npm run test` — **13 test files passed (13), 66 tests passed (66)** (`EXIT_TEST=0`), `npm run db:check` — `Everything's fine` (`EXIT_DB=0`).
- [x] `app/api/agent/route.ts` mengembalikan `mode: isLlm ? "llm" : "mock"`; pengujian live berjalan pada `mode: "llm"`, `model: "deepseek-chat"`.
- [x] Migrasi `0005` dan `0006` tersedia dan aktif; thread uji baru (`f6304449-6d91-4874-81b4-68e3c18c3d41`) terverifikasi memiliki `0` dataset sebelum unggah.
- [x] Baseline M0 tersedia ([BASELINE-M0.md](file:///c:/Users/akbar/Documents/Everything-can-be-done/docs/Athena-Fix/BASELINE-M0.md)).

---

## 7. Pengukuran kinerja (V-15, V-19, V-22)

Sumber data: 10 run terukur S-01 langkah 1 di thread baru (`main/fixtures/e2e-report.json`, seluruh 15 `run_id` S-01/S-02/S-03/benchmark terkonfirmasi ada di tabel `agent_runs` Supabase live: `14 completed`, `1 interrupted`), dibandingkan terhadap 7 run pra-overhaul di [BASELINE-M0.md](file:///c:/Users/akbar/Documents/Everything-can-be-done/docs/Athena-Fix/BASELINE-M0.md).

### Perbandingan M0 Baseline vs Sesudah Perbaikan

| Metrik | M0 Baseline p50 | M0 Baseline p95 | Sesudah p50 | Sesudah p95 | Perubahan (p50 / p95) | Target rencana §6.5 | Verdict |
|---|---:|---:|---:|---:|---|---|---:|
| Umpan balik UI (respons pertama) | N/A | N/A | N/A (UI di luar lingkup) | N/A | — | ≤ 300 ms | **N/A** (server `firstPhaseMs` S-04 direct invoke: `2.210 ms` krn hidrasi remote) |
| Operasi tool deterministik (komputasi engine `query.end`) | N/A | N/A | `1–4 ms` | `8 ms` | — | p95 ≤ 300 ms | **PASS** (engine saja) |
| Operasi tool deterministik (total `tool.call.end` dgn write Supabase `eu-west-1`) | `19.343 ms` (run) | `514.229 ms` (run) | `9.455 ms` (4 tool) | `10.043 ms` (4 tool); ~`1.488–1.802 ms`/tool | −51,1% / −98,0% | p95 ≤ 300 ms | **FAIL** (deviasi RTT DB remote) |
| Token pertama model (`llm_ttft_ms`) | N/A (non-streaming) | N/A (non-streaming) | `616 ms` | `733 ms` | Baru (streaming aktif) | p50 ≤ 1,5 s; p95 ≤ 3 s | **PASS** |
| Jeda event (`max_event_gap_ms`) | N/A | N/A | `1.639 ms` | `1.808 ms` | Baru (heartbeat) | ≤ 2 s | **PASS** |
| Request sederhana (`wall_ms`, S-01 step 1, n=10) | `45.840 ms` | `616.462 ms` | `15.249 ms` | `16.026 ms` | −66,7% / −97,4% | p50 ≤ 3 s | **FAIL** (deviasi RTT DB + 3 LLM turn) |
| Request satu kueri (`wall_ms`, S-02 / S-03 / S-04) | `45.840 ms` | `616.462 ms` | `5.288–7.558 ms` | — | −83,5% s.d. −88,5% | p50 ≤ 3 s (2-turn ≤ 8 s) | **PASS** (2-turn ≤ 8 s) |
| `db_ms` (hidrasi snapshot per run) | N/A | N/A | `1.040 ms` | `3.034 ms` | — | — | Info |
| `hydrate_count` per run | `3–12+` | `12–20+` | `1` | `1` | Turun drastis | ≤ 1 | **PASS** |
| `llm_calls` per pesan (S-01 step 1, n=10) | N/A | N/A | `3` | `3` | — | normal ≤ 2; maks 4 | **DEVIASI** (di atas normal 2, di bawah maks 4; S-02/S-03/S-04 = `2`) |
| `tool_calls` per pesan (S-01 step 1, n=10) | `2` | `4` | `4` | `4` | — | ≤ 12 | **PASS** |
| `prompt_tokens` (S-01 step 1) | `32.417` | `98.735` | `30.758` (rentang `29.341–32.818`) | `32.818` | −5,1% / −66,8% | — | Info |
| `completion_tokens` (S-01 step 1) | `60` | `772` | `820` | `832` | — | — | Info |

Sampel repeat cache di thread yang sama (`e2e-report.json`):
- Run `754aec12-ae19-4439-b8b7-dc24ac45eb10`: `wall_ms = 16.901 ms`, `llm_calls = 3`, `tool_calls = 4`, `hydrate_count = 1`.
- Run `d4f33c9a-a670-4cc5-bd1e-a96e4eafb124`: `wall_ms = 7.408 ms`, `llm_calls = 2`, `tool_calls = 2`, `hydrate_count = 1` (−56% dari run pertama karena cache).

---

## 10. Lembar hasil dan tanda tangan

Ringkasan otomatis diisi verifier:

| PASS | FAIL | BLOCKED | N/A |
|---:|---:|---:|---:|
| 21 | 1 | 0 | 0 |

| Test ID | Status | Yang teramati | Bukti (`run_id` / file / log) | Catatan |
|---|---|---|---|---|
| V-01 | **PASS** | `vitest run` 13/13 file (66/66 test), `db:check` OK, `tsc --noEmit` exit 0, `eslint` exit 0, `next build` exit 0 (18/18 route). Baseline M0 tersedia (`wall_ms` p50 `45.840 ms`, p95 `616.462 ms`). | Output task `npm run test`, `db:check`, `tsc`, `lint`, `build`; [BASELINE-M0.md](file:///c:/Users/akbar/Documents/Everything-can-be-done/docs/Athena-Fix/BASELINE-M0.md) | `llm_ttft_ms` & `llm_calls` pra-M0 tidak tercatat karena non-streaming. |
| V-02 | **PASS** | `executeQuerySpec` deterministik (tanpa LLM) lulus seluruh 4 fixture: F-RETAIL (12 baris, `1.280.000`, qty `20`; lunas A `525.000`/B `400.000`/C `160.000`; laba dgn biaya A `175.000`/B `250.000`/C `80.000`/total `505.000` di `query-engine.test.ts`), F-SERVICE (A `2.000.000`/10j, B `1.500.000`/10j, total `3.500.000`), F-CLINIC (Konsultasi `420.000`/3, Scaling `750.000`/2, Tambal `250.000`/1, total `1.420.000`), **F-HOLDOUT** (Reguler `4`/`72.000`, Express `1`/`25.000`, total `5`/`97.000`; semua status `7`/`192.000`). | Output skrip independen (`query.end` 0–8 ms) + `lib/__tests__/query-engine.test.ts` | F-HOLDOUT dijalankan in-memory tanpa perubahan kode dan tanpa menyimpan file ke repo. |
| V-03 | **PASS** | Kolom hilang (`non_existent_cost`) mengembalikan `{ ok: false, code: "COLUMN_NOT_FOUND", field: "non_existent_cost", suggestions: [...] }`. Tipe salah (`sum` pada `produk`) mengembalikan `{ ok: false, code: "INVALID_TYPE", field: "produk", suggestions: [...] }`. Tidak ada penolakan terkait HPP. | Output skrip independen + `lib/__tests__/query-engine.test.ts` + log `validation.failed` | Peringatan duplicate join key juga lulus unit test. |
| V-04 | **PASS** | S-01 (F-RETAIL): Step 1 `tabel_pencairan` 12 baris (termasuk `O-010` `batal`) & `total_semua_status` = `12` / `1.280.000`, tanpa pertanyaan HPP sebelum tabel tampil. Step 2 interrupt `dec_1591bad4` (`kind: "input_data"`, opsi `kirim_biaya_per_produk` `recommended: true`), bukan penolakan/recursion limit. Step 3 `laba_bersih_per_produk_lunas`: A `175.000` (qty 7), B `250.000` (qty 5), C `80.000` (qty 4), total `505.000`. | Thread `d3c86f06-5155-478a-b1c1-1fac2a1b3b26`; Step 1 `a01d29d9-1e61-4916-8a53-2525fef80ab5`, Step 2 `aa8ab43e-26d0-4734-978a-df35c83325c9`, Step 3 `ba454de4-ff79-4c3d-af66-1ae2c8c5fd55` (terkonfirmasi di DB) | Catatan minor: poin 3 balasan teks Step 1 hanya menyebut `lunas dan cair` (melewatkan kata `batal` di narasi), tetapi data tabel 12 baris & total `1.280.000` benar. |
| V-05 | **PASS** | S-02 (F-SERVICE): Klien A `10` jam / `2.000.000` (3 inv), Klien B `10` jam / `1.500.000` (2 inv), total `3.500.000`; Klien C batal tidak dihitung. `llm_calls=2`, `tool_calls=2`, `hydrate_count=1`, `wall_ms=5.602 ms`. | Thread `28e2adbe-60a7-42d2-87b5-11ed473cf7c7`; `run_id`: `a2f83dcc-bb8f-4313-b391-e87bd638186f` (terkonfirmasi di DB) | — |
| V-06 | **PASS** | S-03 (F-CLINIC XLSX): Scaling `750.000` (2), Konsultasi `420.000` (3), Tambal `250.000` (1), total `1.420.000`. `llm_calls=2`, `tool_calls=1`, `hydrate_count=1`, `wall_ms=5.288 ms`. | Thread `65fa2c23-6533-428b-b759-577ee42e26f1`; `run_id`: `7b4c5dbc-d0f8-4827-8b35-3d45453cc437` (terkonfirmasi di DB) | — |
| V-07 | **PASS** | **S-04 Holdout (Live Independen)**: Fresh thread (`0` dataset sebelum unggah), `shipment_holdout.csv` di-ingest in-memory (`dataset_id`: `091099f4-870f-45f5-8351-6076a6151146`, 7 baris), prompt persis `"Hitung total ongkos kirim per layanan untuk status terkirim."`. Hasil derived dataset `ongkos_kirim_terkirim_per_layanan` (`c5eafe36-0731-45b9-a7f2-915c5a83ff17`): **Reguler 4 / `72.000`**, **Express 1 / `25.000`**, **Total 5 / `97.000`**. `llm_calls=2`, `tool_calls=1`, `hydrate_count=1`, `wall_ms=7.558 ms`, `llm_ttft_ms=716 ms`, `max_event_gap_ms=1.810 ms`, `messageDeltas=106`, `forbiddenSseCount=0`. | Thread `f6304449-6d91-4874-81b4-68e3c18c3d41`; `run_id`: `e31cf1e7-250b-4687-96f7-6248712bb082` | Zero perubahan kode; file holdout tidak pernah ditulis ke `main/fixtures/` atau `main/lib/`. |
| V-08 | **PASS** | Grep di seluruh runtime (`lib/`, `app/`, `components/` non-test): **0 kecocokan** untuk `SUMBER_VALID`. `lib/ai-ui/binding-resolver.ts` mengikat widget langsung ke `datasetId` + `mapping` (dataset `raw` dan `derived` teruji di unit test). | Hasil grep + `lib/ai-ui/binding-resolver.ts` + `lib/__tests__/generic-agent-mechanism.test.ts` | Catatan: modul legacy (`lib/ai-ui/resolver.ts`, `components/ai/templates/*`) masih memuat key sumber lama (`rekonsiliasi.*`, `strategi_harga.*`) untuk kompatibilitas kanvas lama. |
| V-09 | **PASS** | Isolasi resep per thread terverifikasi di DB live: thread S-01 (`d3c86f06-...`) memiliki `1` resep (`dc8ef420-50f2-40bb-8009-08567fbeb4aa`), thread S-02 (`28e2adbe-...`) memiliki `0` resep. | Query DB `listThreadRecipes` + [e2e-report.json](file:///c:/Users/akbar/Documents/Everything-can-be-done/main/fixtures/e2e-report.json) | — |
| V-10 | **PASS** | Error path dibatasi: `RunBudget.recordToolError` mengizinkan maks 1 pengulangan error yang sama (`maxSameErrorRetries: 1`) lalu berhenti dengan `STEP_LIMIT`. Kode error terstruktur (`COLUMN_NOT_FOUND`, `INVALID_TYPE`, dll.) dan tidak loop. | `lib/agent/budget.ts`, `lib/agent/graph.ts`, `lib/__tests__/generic-agent-mechanism.test.ts` | — |
| V-11 | **PASS** | Isolasi dataset antar-thread terverifikasi di DB live: sebelum copy thread B memiliki `0` dataset (`v11_datasetsInB_beforeCopy: 0`); thread S-01 memiliki `5` dataset terpisah dari thread S-02 (`2` dataset). | Query DB `listThreadDatasets` + `e2e-report.json` | — |
| V-12 | **PASS** | Snapshot lintas-thread terverifikasi di DB live: dataset hasil salin `e358fef7-9cc6-40f1-a77d-6db1537bb639` di thread `3d1cd319-5bc6-4f3b-a6e9-0712e2274e86` adalah baris independen (`kind: "raw"`, `rowCount: 12`) dengan `provenance.parents: [{ threadId: "d3c86f06-5155-478a-b1c1-1fac2a1b3b26", datasetId: "0ba8ed5a-befb-47f2-a75c-286ebf6edfe1", version: 1 }]`. | `copyDatasetSnapshotToThread` (`lib/db/repositories/generic-datasets.ts`) + query tabel `datasets` | — |
| V-13 | **PASS** | `AgentState.messages` dibatasi `MAX_STATE_MESSAGES = 10` (mencegah orphan `ToolMessage`) dan isi `ToolMessage` dipangkas ke `MAX_TOOL_MESSAGE_CHARS = 1500`. Lulus uji 20 pesan berukuran 4.000 karakter. | `lib/agent/state.ts` + `lib/__tests__/generic-agent-mechanism.test.ts` | — |
| V-14 | **PASS** | Uji unit `RunBudget` (`STEP_LIMIT`, `DUPLICATE_TOOL_CALL`) **dan uji live LangGraph** dengan `budgetConfig: { maxLlmCalls: 0, maxToolCalls: 0 }` berhenti bersih dengan `status: "partial"`, `budgetReason: "STEP_LIMIT: Model call budget (0) reached."`, event log `budget.exhausted`, tanpa error recursion limit. | Live `run_id`: `012bce8f-dc09-4a39-a83e-652c3527b63b`, thread `71e16153-bfc3-4eb9-aff4-652c3527b63b` | — |
| V-15 | **FAIL** | Peningkatan besar dibanding M0 (`wall_ms` p50 −66,7%, p95 −97,4%; `hydrate_count = 1`; `llm_ttft_ms` p50 `616 ms`/p95 `733 ms`; `max_event_gap_ms` p50 `1.639 ms`/p95 `1.808 ms`), **tetapi 3 target ketat §6.5 tidak terpenuhi**: (1) `wall_ms` p50 `15.249 ms` vs `≤ 3.000 ms` (S-02/S-03/S-04: `5.288–7.558 ms`); (2) `tool.call.end` dgn write Supabase remote `1.488–1.802 ms`/tool (p95 agregat `10.043 ms`) vs `≤ 300 ms` (walau komputasi engine `query.end` hanya `0–8 ms`); (3) S-01 step 1 `llm_calls` p50=`3` vs normal `≤ 2`. | Tabel §7 + `e2e-report.json` (10 run terverifikasi di `agent_runs`) + [BASELINE-M0.md](file:///c:/Users/akbar/Documents/Everything-can-be-done/docs/Athena-Fix/BASELINE-M0.md) | Wajib keputusan Owner untuk menerima deviasi latensi RTT Supabase `eu-west-1` atau menindaklanjuti optimasi. |
| V-16 | **PASS** | `replayThreadSession` pada thread S-01 (`d3c86f06-...`) menghasilkan ulang sesi lengkap dengan `llmCalls: 0` (`messagesCount: 6`, `datasetsCount: 5`, `recipesCount: 1`, `revisionsCount: 34`, `hasFinalCanvas: true`). | Output skrip independen + `lib/replay/service.ts` | Jumlah `revisionsCount` naik dari `8` ke `34` karena run benchmark berikutnya di workspace bersama. |
| V-17 | **PASS** | 35 baris log JSON terstruktur terekam (`ATHENA_LOG_LEVEL=debug`) berisi `run.start/end`, `llm.call.start/end`, `tool.call.start/end`, `query.start/end`, `validation.failed`, `dataset.created`, `ingest.start/end`, `workspace.hydrated`, `budget.exhausted`. Semua membawa korelasi (`workspace_id`, `thread_id`, `run_id`, `step`, `trace_id`), `args_hash`, `args_keys`; **tidak ada kebocoran secret/PII** (`hasSecretLeak: false`). | Log stdout skrip independen + `lib/observability/log.ts` + unit test redaksi | — |
| V-18 | **PASS** | **0 kecocokan** `"tool_started"`/`"tool_finished"` di seluruh kode runtime SSE/agent/API dan `forbiddenSseCount: 0` di seluruh run live (S-01–S-04). Event `phase`, `plan_updated`, `message_delta` bertahap (`106–167` chunk), `decision_required`, `canvas_updated`, `usage_updated`, `run_completed` terkonfirmasi. | Hasil grep + `lib/agent/trace.ts` + `app/api/agent/stream/route.ts` + stream S-04 live | — |
| V-19 | **PASS** | S-02 (`llm_calls=2`, `tool_calls=2`, `hydrate_count=1`), S-03 (`llm_calls=2`, `tool_calls=1`, `hydrate_count=1`), S-04 (`llm_calls=2`, `tool_calls=1`, `hydrate_count=1`) seluruhnya memenuhi batas normal. Benchmark S-01 step 1: `hydrate_count=1`, `tool_calls=4` (≤ 12), `llm_calls=3` (≤ maks 4). | `agent_runs.metrics` di DB live + `e2e-report.json` + S-04 live | Catatan deviasi: S-01 step 1 (multi-tool query + bangun widget kanvas) memakai `llm_calls=3`, melampaui target normal `≤ 2` namun masih di bawah maks `4`. |
| V-20 | **PASS** | `muat_data_demo` tidak ada di `TOOL_ALLOWLIST` dan action `seed_demo` sudah dihapus dari `app/api/workspace/route.ts`. `seedDemoWorkspaceDb` hanya dipanggil skrip CLI manual `scripts/seed-demo.ts`. Fresh thread (`f6304449-...`) memiliki `0` dataset sebelum unggah. | Grep caller `seedDemo` + `lib/agent/tools.ts` + `app/api/workspace/route.ts` + DB thread baru | Catatan: workspace uji lama `61becca7-...` masih menyimpan baris `penjualan-demo.csv` dan `income-demo.csv` dari seeding pra-overhaul di tabel `files`. |
| V-21 | **PASS** | Audit statis seluruh modul baru (`lib/data`, `lib/observability`, `lib/replay`, `lib/agent`, `lib/ai-ui/binding-resolver.ts`, repository baru, `services/ingest.ts`, `app/api/threads/`) tidak menemukan istilah domain (`hpp`, `hppKosong`, `estimasi_laba`, `cocokkan_income`, `rekonsiliasi`, `strategi_harga`, `ringkasan_eksekutif`, `SUMBER_VALID`, `muat_data_demo`). Nama fungsi, tipe, enum, kode error, event, dan log berbahasa Inggris. | Lampiran A di bawah + hasil grep | Catatan transparan: `lib/data/profiler.ts:10-18` memakai kata kunci regex kolom Indonesia (`tarif`, `ongkos`, `harga`, `biaya`, `diskon`, dll.) murni untuk inferensi role/unit heuristik; label fase SSE di `tools.ts:1394-1411` berbahasa Indonesia untuk tampilan pengguna. |
| V-22 | **PASS** | Uji live `budgetConfig: { maxLlmCalls: 0, maxToolCalls: 0 }` menghasilkan `status: "partial"`, `budgetReason: "STEP_LIMIT: Model call budget (0) reached."`, dan pesan dapat ditindaklanjuti (`"Proses dihentikan sementara karena batas langkah atau waktu tercapai. Kirim lanjutkan untuk meneruskan hasil yang sudah ada."`). `app/api/agent/stream/route.ts` meneruskan `status` dan `error_code: "STEP_LIMIT"` di `run_completed`. | Live `run_id`: `012bce8f-dc09-4a39-a83e-652c3527b63b` + `app/api/agent/stream/route.ts` | — |

### Structured Verdict Array (§8)

```json
[
  {"test_id":"V-01","status":"PASS","observed":{"vitest_files":"13/13","vitest_tests":"66/66","db_check":0,"tsc":0,"eslint":0,"build":0,"baseline_m0_runs":7},"evidence":{"file":"docs/Athena-Fix/BASELINE-M0.md"},"notes":"llm_ttft_ms and llm_calls not recorded pre-M0 (non-streaming)."},
  {"test_id":"V-02","status":"PASS","observed":{"retail_all":{"rows":12,"total_net":1280000,"qty":20},"service_total":3500000,"clinic_total":1420000,"holdout":{"reguler_rows":4,"reguler_cost":72000,"express_rows":1,"express_cost":25000,"total_rows":5,"total_cost":97000,"all_rows":7,"all_cost":192000}},"evidence":{"test_file":"main/lib/__tests__/query-engine.test.ts","script":"independent-report.json"},"notes":"F-HOLDOUT executed in-memory with zero code changes."},
  {"test_id":"V-03","status":"PASS","observed":{"missing_col_code":"COLUMN_NOT_FOUND","missing_col_field":"non_existent_cost","bad_type_code":"INVALID_TYPE","bad_type_field":"produk"},"evidence":{"script":"independent-report.json","test_file":"main/lib/__tests__/query-engine.test.ts"},"notes":""},
  {"test_id":"V-04","status":"PASS","observed":{"step1_rows":12,"step1_total":1280000,"step2_status":"interrupted","step2_decision_id":"dec_1591bad4","step3_profit":{"A":175000,"B":250000,"C":80000,"total":505000}},"evidence":{"run_id":"a01d29d9-1e61-4916-8a53-2525fef80ab5","step2_run_id":"aa8ab43e-26d0-4734-978a-df35c83325c9","step3_run_id":"ba454de4-ff79-4c3d-af66-1ae2c8c5fd55","db":"agent_runs"},"notes":"Step 1 prose bullet omitted mentioning status 'batal', though table dataset has all 12 rows including O-010 batal and exact total 1,280,000."},
  {"test_id":"V-05","status":"PASS","observed":{"klien_a":{"hours":10,"revenue":2000000},"klien_b":{"hours":10,"revenue":1500000},"total":3500000,"llm_calls":2,"wall_ms":5602},"evidence":{"run_id":"a2f83dcc-bb8f-4313-b391-e87bd638186f","db":"agent_runs"},"notes":""},
  {"test_id":"V-06","status":"PASS","observed":{"konsultasi":420000,"scaling":750000,"tambal":250000,"total":1420000,"llm_calls":2,"wall_ms":5288},"evidence":{"run_id":"7b4c5dbc-d0f8-4827-8b35-3d45453cc437","db":"agent_runs"},"notes":""},
  {"test_id":"V-07","status":"PASS","observed":{"fresh_thread_datasets_before":0,"reguler_rows":4,"reguler_cost":72000,"express_rows":1,"express_cost":25000,"total_rows":5,"total_cost":97000,"llm_calls":2,"tool_calls":1,"hydrate_count":1,"wall_ms":7558,"llm_ttft_ms":716,"max_event_gap_ms":1810,"forbidden_sse_count":0},"evidence":{"thread_id":"f6304449-6d91-4874-81b4-68e3c18c3d41","dataset_id":"091099f4-870f-45f5-8351-6076a6151146","derived_dataset_id":"c5eafe36-0731-45b9-a7f2-915c5a83ff17","run_id":"e31cf1e7-250b-4687-96f7-6248712bb082"},"notes":"Live end-to-end holdout run with in-memory shipment_holdout.csv; zero code changes."},
  {"test_id":"V-08","status":"PASS","observed":{"sumber_valid_runtime_matches":0,"dynamic_raw_binding":"ready"},"evidence":{"file":"main/lib/ai-ui/binding-resolver.ts","test_file":"main/lib/__tests__/generic-agent-mechanism.test.ts"},"notes":"Legacy source-key strings remain in legacy templates/resolver for pre-existing canvases."},
  {"test_id":"V-09","status":"PASS","observed":{"recipes_in_thread_a":1,"recipes_in_thread_b":0},"evidence":{"recipe_id":"dc8ef420-50f2-40bb-8009-08567fbeb4aa","db":"recipes"},"notes":""},
  {"test_id":"V-10","status":"PASS","observed":{"max_same_error_retries":1,"stop_code":"STEP_LIMIT"},"evidence":{"file":"main/lib/agent/budget.ts","test_file":"main/lib/__tests__/generic-agent-mechanism.test.ts"},"notes":""},
  {"test_id":"V-11","status":"PASS","observed":{"datasets_in_b_before_copy":0,"datasets_in_s01":5,"datasets_in_s02":2},"evidence":{"db":"datasets","report":"main/fixtures/e2e-report.json"},"notes":""},
  {"test_id":"V-12","status":"PASS","observed":{"copied_dataset_id":"e358fef7-9cc6-40f1-a77d-6db1537bb639","row_count":12,"provenance_parent_dataset_id":"0ba8ed5a-befb-47f2-a75c-286ebf6edfe1","provenance_parent_version":1},"evidence":{"db":"datasets","file":"main/lib/db/repositories/generic-datasets.ts"},"notes":""},
  {"test_id":"V-13","status":"PASS","observed":{"max_state_messages":10,"max_tool_message_chars":1500},"evidence":{"file":"main/lib/agent/state.ts","test_file":"main/lib/__tests__/generic-agent-mechanism.test.ts"},"notes":""},
  {"test_id":"V-14","status":"PASS","observed":{"status":"partial","budget_reason":"STEP_LIMIT: Model call budget (0) reached.","llm_calls":0,"tool_calls":0},"evidence":{"run_id":"012bce8f-dc09-4a39-a83e-652c3527b63b","thread_id":"71e16153-bfc3-4eb9-aff4-652c3527b63b"},"notes":"Verified both via unit test and live LangGraph run."},
  {"test_id":"V-15","status":"FAIL","observed":{"wall_ms_p50":15249,"wall_ms_p95":16026,"m0_wall_ms_p50":45840,"query_engine_ms_max":8,"tool_call_end_ms_range":"1488-1802","llm_ttft_ms_p50":616,"llm_ttft_ms_p95":733,"max_event_gap_ms_p50":1639,"max_event_gap_ms_p95":1808,"hydrate_count_p50":1,"s01_llm_calls_p50":3},"evidence":{"report":"main/fixtures/e2e-report.json","baseline":"docs/Athena-Fix/BASELINE-M0.md","db":"agent_runs"},"notes":"Substantial speedup vs M0 (-66.7% p50 / -97.4% p95), but misses strict §6.5 targets for wall_ms <= 3s, persisted tool_ms <= 300ms (remote Supabase eu-west-1 RTT), and normal llm_calls <= 2 on S-01 step 1."},
  {"test_id":"V-16","status":"PASS","observed":{"llm_calls":0,"messages":6,"datasets":5,"recipes":1,"revisions":34,"has_final_canvas":true},"evidence":{"thread_id":"d3c86f06-5155-478a-b1c1-1fac2a1b3b26","file":"main/lib/replay/service.ts"},"notes":""},
  {"test_id":"V-17","status":"PASS","observed":{"captured_lines":35,"events_count":14,"has_secret_leak":false},"evidence":{"file":"main/lib/observability/log.ts","run_id":"e31cf1e7-250b-4687-96f7-6248712bb082"},"notes":"Verified structured JSON correlation fields and redaction."},
  {"test_id":"V-18","status":"PASS","observed":{"forbidden_runtime_matches":0,"forbidden_sse_count":0,"s04_message_deltas":106},"evidence":{"file":"main/lib/agent/trace.ts","route":"main/app/api/agent/stream/route.ts","run_id":"e31cf1e7-250b-4687-96f7-6248712bb082"},"notes":""},
  {"test_id":"V-19","status":"PASS","observed":{"s02_llm_calls":2,"s03_llm_calls":2,"s04_llm_calls":2,"s01_bench_llm_calls_p50":3,"hydrate_count":1,"tool_calls_max":4},"evidence":{"db":"agent_runs","report":"main/fixtures/e2e-report.json"},"notes":"S-01 step 1 multi-step benchmark uses 3 LLM calls (above normal <=2, within max <=4)."},
  {"test_id":"V-20","status":"PASS","observed":{"muat_data_demo_in_allowlist":false,"seed_demo_in_workspace_route":false,"fresh_thread_datasets":0,"preexisting_workspace_demo_files":["penjualan-demo.csv","income-demo.csv"]},"evidence":{"file":"main/lib/agent/tools.ts","route":"main/app/api/workspace/route.ts","thread_id":"f6304449-6d91-4874-81b4-68e3c18c3d41"},"notes":"Pre-existing test workspace retains legacy demo file rows from prior seeding; new threads have 0 demo datasets."},
  {"test_id":"V-21","status":"PASS","observed":{"forbidden_hits_in_new_logic":0,"profiler_regex_note":"lib/data/profiler.ts:10-18 uses Indonesian column-name keywords for heuristic role inference only"},"evidence":{"file":"main/lib/data/profiler.ts","checklist":"Lampiran A"},"notes":"New code identifiers/types/errors/events/logs are English."},
  {"test_id":"V-22","status":"PASS","observed":{"status":"partial","budget_reason":"STEP_LIMIT: Model call budget (0) reached.","actionable_message":true},"evidence":{"run_id":"012bce8f-dc09-4a39-a83e-652c3527b63b","route":"main/app/api/agent/stream/route.ts"},"notes":""}
]
```

### Tanda tangan

| Peran | Nama | Tanggal | Keputusan |
|---|---|---|---|
| Implementer | (agen implementer — tidak berwenang menandai PASS final) | 2026-12-22 | laporan implementasi diserahkan |
| Verifier | Independent Verification Auditor (AI — perlu peninjauan manusia per §2) | 2026-12-22 | 21 PASS (dgn catatan), 1 FAIL (`V-15`), direkomendasikan review deviasi §6.5 oleh Owner |
| Owner | | | |

### Deviasi dari rencana dan temuan yang tersisa

1. **Deviasi `V-15` (target latensi §6.5 vs kondisi remote DB)**:
   - `wall_ms` p50 benchmark S-01 step 1: `15.249 ms` vs target `≤ 3.000 ms` (meski turun **66,7%** dari baseline M0 `45.840 ms`, dan p95 turun **97,4%** dari `616.462 ms` ke `16.026 ms`). Run satu kueri (S-02/S-03/S-04) selesai dalam `5.288–7.558 ms` (memenuhi target dua putaran `≤ 8.000 ms`).
   - Persisted `tool.call.end.duration_ms`: `1.488–1.802 ms`/tool (agregat benchmark `tool_ms` p95 `10.043 ms` untuk 4 tool) vs target `p95 ≤ 300 ms`, disebabkan oleh RTT jaringan ke Supabase `eu-west-1` untuk persistensi `dataset_rows` + widget. Komputasi deterministik engine (`query.end.duration_ms`) hanya `0–8 ms`.
   - `llm_calls` S-01 step 1: p50/p95 `3` vs target normal `≤ 2` (masih dalam batas maks `≤ 4`; S-02, S-03, S-04 seluruhnya `2`).
2. **Catatan `V-04` (narasi teks S-01 step 1)**: bullet ke-3 balasan teks hanya menyebut status `lunas dan cair` (melewatkan kata `batal`), namun dataset `tabel_pencairan` memuat semua 12 baris (termasuk `O-010` `batal`) dan `total_semua_status` tepat `1.280.000`.
3. **Catatan `V-08` & `V-20` (sisa data/kode legacy)**: `SUMBER_VALID` dan `muat_data_demo` sudah hilang total dari runtime, namun workspace uji lama `61becca7-034c-4561-96e5-61477cef6ad7` masih menyimpan record `penjualan-demo.csv` dan `income-demo.csv` dari seeding pra-overhaul, dan `lib/ai-ui/resolver.ts` serta `components/ai/templates/*` masih menyimpan key sumber legacy untuk kompatibilitas kanvas lama.
4. **Catatan `V-21` (heuristik profiler)**: `lib/data/profiler.ts:10-18` memuat kata kunci nama kolom berbahasa Indonesia (`tarif`, `ongkos`, `harga`, `biaya`, `diskon`, dsb.) khusus untuk regex inferensi role/satuan spreadsheet Indonesia (bukan guard/logika bisnis/kontrak tool).
5. **Persyaratan manusia (§2)**: Baris Owner sengaja dikosongkan. Minimal satu verifier manusia dan tanda tangan Owner tetap diperlukan sebelum status final dinyatakan `TERVERIFIKASI`.

---

## Lampiran A — Daftar periksa review kode (V-21)

- [x] Modul baru (`lib/data`, `lib/observability`, `lib/replay`, `lib/agent`, `lib/ai-ui/binding-resolver.ts`, `lib/db/repositories/{generic-datasets,messages,recipes,revisions}.ts`, `lib/db/services/ingest.ts`, `app/api/threads/`) tidak memakai istilah domain sebagai nama/logika: `hpp`, `hppKosong`, `estimasi_laba`, `cocokkan_income`, `rekonsiliasi`, `strategi_harga`, `ringkasan_eksekutif`, `SUMBER_VALID`. *(Catatan: `lib/data/profiler.ts:10-18` hanya berisi regex inferensi kolom Indonesia seperti `tarif`, `ongkos`, `harga`, `biaya`, `diskon`.)*
- [x] Tidak ada guard yang menolak karena HPP/estimasi belum ada (hanya validasi tipe, referensi, izin, dan batas anggaran).
- [x] Argumen tool generik: `dataset_id`, nama kolom dari data, `QuerySpec`; tidak ada field bernama bisnis (`hpp`, `tarif`, `produk`) di kontrak tool (`lib/agent/tools.ts`).
- [x] Nama fungsi/tipe/field/enum/kode error/event/tabel/komentar/log baru berbahasa Inggris. *(Label fase SSE untuk pengguna akhir di `tools.ts:1394-1411` berbahasa Indonesia.)*
- [x] `QuerySpec` tidak punya cabang khusus untuk satu jenis bisnis (`lib/data/query-engine.ts`, `lib/data/types.ts`).
- [x] `SUMBER_VALID`/nama sumber tetap sudah tidak dipakai (0 kecocokan di seluruh `lib/`, `app/`, `components/` non-test); widget baru menunjuk `datasetId` + `mapping` via `lib/ai-ui/binding-resolver.ts`.
- [x] `muat_data_demo` tidak ada di daftar tool (`TOOL_ALLOWLIST.has("muat_data_demo") === false`).
