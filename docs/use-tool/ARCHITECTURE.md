# ARCHITECTURE — Athena

| Field | Isi |
|---|---|
| Status | Campuran: arsitektur aktual + target multi-frame/tooling |
| Lokasi kode | `Everything-can-be-done/main/` |
| Stack | Next.js 16.5.3 (App Router), React 19.3.1, TypeScript strict, Tailwind v4, LangGraph 1.8, Drizzle ORM 0.45, Supabase Postgres/Auth/Storage, `decimal.js`, Zod 4 |

---

## 1. Prinsip Arsitektur

1. **Satu aplikasi Next.js** — route handler, server component, dan client component berada di `main/`; tidak ada monorepo atau service Fastify/Supabase Edge terpisah pada fase ini.
2. **Backend adalah pemilik kebenaran** — validasi Zod, guard tool, kepemilikan workspace, kuota, dan perhitungan deterministik dijalankan di server. Klien hanya merender snapshot/event.
3. **AI memilih tool, bukan menulis UI/data** — AI tidak mengirim React, HTML, CSS, SQL, atau angka bisnis bebas. AI mengirim argumen terstruktur; service + resolver yang mengubahnya menjadi data tampilan.
4. **Manifest sebagai satu sumber kebenaran** — `main/lib/ai-ui/catalog.ts` mendefinisikan komponen; skema, resolver, layout, renderer registry, dan tool agent mengacu ke sana.
5. **Data bisnis deterministik dan berversi** — engine `decimal.js` menyimpan hasil ke tabel `datasets`; kanvas hanya merujuk `source_key` atau nilai input pengguna.
6. **HITL wajib untuk perubahan bisnis** — `interrupt()` LangGraph menjeda eksekusi; keputusan user disimpan di `approval_decisions` dan hanya setelah itu perubahan diterapkan.
7. **Isolasi berlapis** — setiap query bisnis difilter `workspace_id`; RLS Supabase menjadi lapisan pertahanan tambahan; admin tidak membaca isi bisnis.
8. **Semua state persisten di Postgres/Supabase** — bukan `globalThis`/`MemorySaver` untuk data produksi. Checkpointer memakai `PostgresSaver`.

---

## 2. Diagram Sistem (Target)

```
┌──────────────────────────────────────────────────────────────────────┐
│ Browser (React 19, App Router)                                       │
│                                                                      │
│  /workspace (Welcome)                /workspace/[threadId]/[project] │
│   ├─ WelcomeSidebar                   ├─ WorkspaceSidebar (chat UI)  │
│   ├─ WelcomeComposer                  └─ CanvasWorkspace             │
│   └─ recent sessions (localStorage)       ├─ FrameBoard (multi-frame)│
│                                            ├─ ComponentRenderer       │
│  /auth/login | /auth/register              ├─ ConnectorLayer (SVG)   │
│  /admin/* (server components)              └─ LayoutControls + Undo   │
└───────────────┬──────────────────────────────────────────┬───────────┘
                │ fetch / SSE                              │ server actions
                ▼                                          ▼
┌──────────────────────────────────────────────────────────────────────┐
│ Next.js Route Handlers / Server Components (`app/`)                  │
│  /api/agent, /api/agent/stream   /api/workspace   /api/files         │
│  /api/me/usage  /api/health  /api/supabase/health  /admin/*          │
│  auth: requireUser, checkSameOrigin, getAdminContext                 │
└───────────────┬──────────────────────────────────────────┬───────────┘
                │                                          │
                ▼                                          ▼
┌────────────────────────────────────┐   ┌─────────────────────────────┐
│ Agent Runtime (`lib/agent/`)       │   │ Domain Services (`lib/db/   │
│  StateGraph: agent ↔ tools         │   │ services/`)                 │
│  PostgresSaver checkpointer        │   │  account, workspace, files, │
│  DeepSeek/OpenAI-compatible model  │   │  analysis, approvals, admin │
│  Tool registry + guard             │   │  canvas, layout, link       │
│  HITL interrupt/resume             │   └──────────────┬──────────────┘
│  Trace + SSE emitter               │                  │
└───────────────┬────────────────────┘                  │
                │ tool calls                            │
                ▼                                       ▼
┌────────────────────────────────────┐   ┌─────────────────────────────┐
│ Analysis Engine (`lib/analysis/`)  │   │ Repositories + Drizzle      │
│  decimal.js, versions, self-check  │──▶│ (`lib/db/repositories/`)    │
│  source resolvers                  │   │  workspace scoped queries   │
└────────────────────────────────────┘   └──────────────┬──────────────┘
                                                        │
                        ┌───────────────────────────────┼────────────────────────────┐
                        ▼                               ▼                            ▼
                 Supabase Postgres              Supabase Storage             Supabase Auth
                 (22+ tabel, RLS)               bucket business-files        (sesi/cookie SSR)
```

---

## 3. Lapisan & Tanggung Jawab

| Lapisan | Lokasi | Tanggung jawab | Larangan |
|---|---|---|---|
| UI presentational | `components/Canvas/`, `components/Sidebar/`, `components/Welcome/`, `components/ai/widgets/` | Render snapshot/event, kontrol pengguna, aksesibilitas | Tidak mengimpor `lib/agent`/`lib/analysis` langsung; tidak menghitung angka bisnis |
| UI container | `components/system/WorkspaceContext.tsx`, `AppShell.tsx`, `CanvasRenderer` (dipertahankan/diubah) | Ambil snapshot, berlangganan SSE, kirim aksi ke `/api/workspace` | Tidak memanggil LLM atau DB |
| Route handler/API | `app/api/**`, `app/admin/**/actions.ts` | Auth, same-origin, parsing payload, pemetaan error | Tidak berisi logika bisnis panjang |
| Agent runtime | `lib/agent/` | Graph, prompt, tool binding, guard, HITL, SSE, quota hooks | Tidak mengimpor komponen React |
| Domain services | `lib/db/services/` | Transaksi, aturan domain, validasi manifest/port/link, audit | Tidak memanggil `fetch` ke route internal |
| Repositories | `lib/db/repositories/` | Query Drizzle ter-scope `workspace_id`, lock baris | Tidak mengakses request/session |
| Engine deterministik | `lib/analysis/` | Perhitungan `decimal.js`, dataset berversi, self-check, resolver sumber | Tidak memanggil LLM atau DB |
| AI-UI contracts | `lib/ai-ui/` | Manifest katalog, skema props, layout, resolver snapshot, registry | Tidak boleh menyimpan state |
| Shared/auth/util | `lib/auth/`, `lib/supabase/`, `lib/api-error.ts`, `lib/time.ts`, `lib/brand.ts` | Sesi, admin guard, Supabase client, error envelope, waktu WIB, nama brand | — |

---

## 4. Frontend

### 4.1 Halaman

| Route | Komponen | Status sekarang | Target |
|---|---|---|---|
| `/` | redirect/placeholder | placeholder | redirect ke `/workspace` (atau pertahankan redirect) |
| `/workspace` | `WorkspaceWelcome` | welcome view + sidebar + composer; sesi lokal | pertahankan desain; setelah submit masuk ke route kanvas dan kirim prompt awal |
| `/workspace/[threadId]/[projectName]` | `AppShell` | kerangka UI + state lokal; belum terhubung penuh ke API | render snapshot multi-frame, SSE, komponen, link, reorder/undo |
| `/auth/login`, `/auth/register` | halaman auth | placeholder | form Supabase Auth fungsional |
| `/admin` | overview | `notFound()` | dashboard metrik |
| `/admin/users` | daftar user | berfungsi (server component) | pertahankan + sempurnakan |
| `/admin/users/[userId]` | detail + edit limit | berfungsi | pertahankan + audit/usage |

### 4.2 Kanvas Multi-Frame

Struktur target:

```
CanvasWorkspace
├─ FrameBoard (satu container, banyak frame)
│  ├─ Frame 1 (CanvasFrame) ── daftar komponen sesuai urutan & layout
│  ├─ Frame 2 (CanvasFrame)
│  └─ ...
├─ ConnectorLayer (SVG overlay)
│  └─ menggambar garis dari port output ke port input; label tipe/port
├─ LayoutControls
│  └─ tombol naik/turun, pilih ukuran (jika diizinkan), Undo/Redo
└─ ComponentRenderer
   └─ registry[component_type] → komponen React
```

- **Tanpa tab template / navbar multi-canvas.** Frame ditampilkan dalam satu papan yang dapat di-scroll/di-zoom; setiap frame memiliki judul dan area komponen.
- **Grid layout** memakai kelas responsif yang sudah ada (`RESPONSIVE_LAYOUT_SCHEMA`, `CANVAS_GRID_CLASS`) dengan 12 kolom desktop / 8 tablet / 1 mobile.
- **Sidebar** tetap komponen presentasional dengan desain kaca mengambang; state thread/prompt lokal; tidak memanggil API agen secara langsung (container yang meneruskan aksi).
- **Undo/redo reorder** murni di klien: setiap perubahan urutan mendorong snapshot urutan ke stack; `canvas_updated` dari agen mereset stack. Persistensi dikirim ke `save_layout` (boleh optimistis dengan rollback saat gagal).
- **Input field** merender input sesuai `input_type`, menampilkan status read-only bila menerima link, dan memanggil `set_input_value` saat nilai berubah (debounce/blur).
- **Sumber angka**: props komponen tidak berisi angka bisnis; `resolved.data` dihitung server; komponen hanya memformat.

### 4.3 State Klien

| State | Lokasi | Catatan |
|---|---|---|
| Sesi percakapan terbaru | `localStorage` (`athena:recent-sessions`) | Hanya metadata navigasi; bukan sumber kebenaran data |
| Prompt tertunda | `sessionStorage` | Dipindahkan ke thread saat kanvas dibuka |
| Snapshot workspace | State container dari `/api/workspace` | Sumber tampilan kanvas, file, pending actions, audit |
| Event SSE | Handler stream | `canvas_updated` mengganti snapshot kanvas; `input_required`/`approval_required` membuka panel keputusan |
| Stack undo/redo layout | State kanvas | Direset saat snapshot agen baru datang |
| Draft input | State komponen | Dikirim ke server; jika gagal, tampilkan error dan pertahankan nilai |

---

## 5. Backend & Data

### 5.1 Route Handler

| Endpoint | Metode | Ringkasan |
|---|---|---|
| `/api/agent` | GET/POST | health mode agen; invoke/resume non-streaming |
| `/api/agent/stream` | POST | invoke/resume dengan SSE |
| `/api/workspace` | GET/POST | snapshot workspace; aksi `seed_demo`, `decide_action`, `undo_audit`, target: `save_layout`, `set_input_value` (hapus `apply_template`) |
| `/api/files` | GET/POST | daftar file; upload multipart |
| `/api/me/usage` | GET | pemakaian & sisa kuota pengguna |
| `/api/health` | GET | cek koneksi DB |
| `/api/supabase/health` | GET | cek konfigurasi/health Supabase |
| `/admin/*` | page/action | dashboard admin & edit limit (server action) |

Detail kontrak ada di `API-CONTRACT.md`.

### 5.2 Skema Database

Sekarang: 22 tabel (`profiles`, `user_limits`, `usage_daily`, `limit_audit_log`, `workspaces`, `fee_rules`, `products`, `files`, `file_mappings`, `sales_rows`, `income_rows`, `datasets`, `canvases`, `canvas_widgets`, `threads`, `pending_actions`, `approval_decisions`, `drafts`, `audit_logs`, `agent_runs`, `tool_traces`, `user_answers`).

Target: `canvases` menjadi banyak frame per workspace; `canvas_widgets` diganti `canvas_components`; tambah `canvas_links`. Detail DDL, RLS, migrasi ada di `DATA-MODEL.md`.

### 5.3 Alur Data Kanvas

```
POST /api/agent/stream
  → guard auth + same-origin + kuota
  → LangGraph agent memanggil tool (mis. tambah_komponen)
  → service validasi manifest + ownership + transaksi DB
  → loadWorkspaceSnapshot(workspaceId)
  → resolveCanvasSnapshot(ws)  // sumber + link + layout
  → emit SSE canvas_updated { canvases, components, links }
```

Untuk `set_input_value`:

```
POST /api/workspace { action: "set_input_value", componentId, value }
  → auth + active + ownership
  → validasi tipe input_field + read-only? tolak jika mirror
  → simpan input_value
  → resolveCanvasSnapshot (nilai mengalir lewat link secara deterministik)
  → Response snapshot terbaru
```

---

## 6. Agent Runtime

### 6.1 Graf LangGraph

`lib/agent/graph.ts` membangun `StateGraph(AgentState)` dengan node `agent` dan `tools`, edge kondisional `agent → tools` jika ada `tool_calls`, lalu `tools → agent`. Checkpointer memakai `@langchain/langgraph-checkpoint-postgres` (`PostgresSaver`) dengan `CHECKPOINTER_DATABASE_URL` atau koneksi DB.

State minimal (`lib/agent/state.ts`):
- `messages` (MessagesAnnotation)
- `workspaceId`, `threadId`
- `plan: PlanTask[]`
- `canvasSummary`, `datasetRefs`, `pendingInterrupt`

### 6.2 Model & Mode

- `hasLlmCredentials()` memeriksa `DEEPSEEK_API_KEY`; jika kosong, agen berjalan `mode: "mock"` tanpa memanggil LLM.
- Model dibuat lewat `createAgentModel()` (ChatOpenAI-compatible, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL` default `deepseek-chat`, temperature 0.1, `maxTokens` default 320, timeout 60s) dan di-bind ke `AGENT_TOOLS`.
- Prompt sistem (`SYSTEM_PROMPT`) membatasi topik bisnis, gaya jawaban polos, larangan Markdown/emoji, aturan tool, dan aturan HITL. Prompt sistem harus diperbarui untuk menyebut tool kanvas baru dan menolak template.

### 6.3 Tool Execution & Guard

1. Model mengembalikan `tool_calls`.
2. Node `tools` membuat trace (`tool_started`), mencatat `tool_traces` status `running`.
3. `periksaTool(name, args, guardCtx)` menolak tool tak dikenal, file/aksi tidak memiliki, HPP belum lengkap, estimasi belum ada, status approval tidak valid, serta (target) validasi manifest/port/ownership.
4. Tool dijalankan dalam `runWithRunContext` (userId, workspaceId, threadId, runId, actorId).
5. Hasil sukses/gagal dicatat (`tool_finished`, trace selesai). Tool yang memanggil `interrupt()` melempar `GraphInterrupt` → run berstatus `interrupted`.
6. Setelah tool pengubah kanvas sukses, node memuat ulang snapshot dan mengirim `canvas_updated`.
7. Event `usage_updated` dikirim saat pemakaian token berubah; `run_completed` di akhir.

### 6.4 HITL

- `tanya_pengguna` memanggil `interrupt({ type: "question", ... })`; jawaban disimpan idempoten di `user_answers` (`saveAnswerOnce`).
- `terapkan_perubahan` memvalidasi pending action berstatus `diusulkan`, memanggil `interrupt({ type: "approval", ... })`, lalu `decidePendingActionService` mengeksekusi sesuai keputusan.
- Resume dikirim lewat `POST /api/agent` atau `/api/agent/stream` dengan payload `resume` yang dinormalisasi terhadap interrupt tertunda (`normalizeResumePayload`). Thread yang tidak sedang interrupted ditolak `THREAD_NOT_INTERRUPTED`.
- UI dapat memutuskan approval lewat `POST /api/workspace` action `decide_action` (mode `http`) tanpa resume agen.

---

## 7. Engine Deterministik & Resolver

### 7.1 Engine (`lib/analysis/engine.ts`)

- Semua operasi uang memakai `decimal.js`; pembulatan hanya di output.
- Dataset: `estimasi`, `rekonsiliasi`, `strategi_harga`, `ringkasan_eksekutif`, disimpan berversi di `datasets` (`version`, `is_active`, `payload`).
- `runVerifikasiHasil` memeriksa invarian (konservasi baris, total, kelengkapan selisih) untuk self-check.
- `seedDemoWorkspace` membuat data sintetis untuk mode demo; tidak boleh dipakai di produksi tanpa izin.

### 7.2 Resolver Kanvas

Target resolusi:

```
workspace data (datasets, files, feeRule, pendingActions, selfCheck)
    + canvases, canvas_components, canvas_links
        ↓
1. Validasi manifest setiap komponen
2. Resolve source_key → data mentah dari dataset (deterministik)
3. Build graf link (DAG) & urutan topologis
4. Untuk setiap link: salin nilai port sumber ke port target
5. Terapkan override port (mirror / value override)
6. Hitung layout responsif dari urutan + size hint
        ↓
ResolvedCanvasComponent[] + CanvasFrame[] + CanvasLink[]
```

Aturan penting:
- Komponen `input_field` tidak punya `source_key`; nilainya `input_value` (atau nilai mirror dari link).
- `source_key` yang tidak valid/tidak diterima komponen → komponen menampilkan error state, bukan angka karangan.
- Link tidak mengubah dataset/engine pada v1; hanya mengubah tampilan nilai port target.
- Jika sumber mengembalikan `null`/kosong, target menampilkan state "Belum ada nilai", bukan 0.

---

## 8. Kuota & Akun

Alur pre-flight (`preFlightCheckAndIncrementRun`):
1. `getLimits(userId)` → `user_limits`.
2. `is_active = false` → `ACCOUNT_INACTIVE` (403).
3. Mode LLM: cek token harian & bulanan tersisa (`usage_daily` dihitung per hari WIB; bulan dimulai tanggal 1 WIB). Nol/negatif → `DAILY_TOKEN_LIMIT`/`MONTHLY_TOKEN_LIMIT` (429).
4. `incrementRun` atomik (`usage_daily.runs < daily_runs`); gagal → `DAILY_RUN_LIMIT` (429).
5. Sebelum panggilan model: `reserveLlmCall` mengunci baris per user (`pg_advisory_xact_lock`), menghitung estimasi input `ceil(chars/3)+32`, menyisihkan output sampai `max_output_tokens`, dan menolak bila sisa tidak cukup (`QUOTA_EXCEEDED`/limit).
6. Setelah panggilan: `reconcileLlmUsage` menyesuaikan selisih estimasi vs aktual.

Detail di `QUOTA-LIMITS.md`.

---

## 9. Auth, Admin, & Keamanan

- `requireUser()` membaca sesi Supabase via cookie SSR (`lib/supabase/server.ts`).
- `resolveAccountContext(user, requestedWorkspaceId)` memprovisi akun bila belum lengkap dan menolak workspace yang bukan milik user (`WORKSPACE_NOT_FOUND`).
- `getAdminContext()` memeriksa `profiles.role === "admin"` di DB; admin pages redirect ke login bila unauthenticated, `notFound()` bila bukan admin.
- Semua mutasi memeriksa `checkSameOrigin`; payload dibatasi (mis. POST workspace 64 KB).
- Detail threat model, RLS, upload, prompt injection di `SECURITY.md`.

---

## 10. Deployment & Lingkungan

- Target deploy: Vercel (Next.js) + Supabase (Postgres, Auth, Storage).
- Env wajib lihat `SETUP-AWAL.md`; `DEEPSEEK_API_KEY` opsional (tanpa itu mode mock).
- `next.config.ts`: `cacheComponents: true`; `serverExternalPackages` mempertahankan LangChain, `langsmith`, `exceljs`; route handler tidak boleh mengekspor `runtime`/`dynamic`; hindari `Date.now()`/random di render awal.
- Checkpointer Postgres memakai koneksi terpisah bila `CHECKPOINTER_DATABASE_URL` diset.
- Tidak ada state produksi di `globalThis` atau memory proses; restart tidak boleh menghilangkan data.

---

## 11. Peta Direktori Penting

```
main/
├─ app/
│  ├─ api/{agent,workspace,files,me/usage,health,supabase/health}/
│  ├─ workspace/[threadId]/[projectName]/page.tsx
│  ├─ auth/{login,register}/page.tsx
│  └─ admin/{page,users,users/[userId]}/
├─ components/
│  ├─ Canvas/                 # papan/kanvas interaktif
│  ├─ Sidebar/                # sidebar presentasional
│  ├─ Welcome/                # halaman sambutan
│  ├─ ai/widgets/             # 9 widget + (target) InputFieldWidget
│  └─ system/                 # container/AppShell/CanvasRenderer
├─ lib/
│  ├─ agent/{graph,tools,trace,model,resume,state,checkpointer}.ts
│  ├─ ai-ui/{catalog,schemas,layout,resolver,registry}.ts
│  ├─ analysis/{engine,templates,files,store,types}.ts
│  ├─ db/{client.ts,schema/,repositories/,services/}
│  ├─ quota/index.ts
│  ├─ auth/{server,admin}.ts
│  ├─ supabase/{client,server,admin,proxy,env}.ts
│  └─ api-error.ts, brand.ts, time.ts, sse.ts
├─ scripts/{seed-accounts,seed-demo,setup-checkpointer}.ts
└─ drizzle/0000..0002 + migrasi baru
```

---

## 12. Keputusan Arsitektur yang Mengikat

| Keputusan | Alasan |
|---|---|
| Tidak ada template aktif | Kebutuhan AI membangun kanvas dari komponen; template lama menghalangi fleksibilitas |
| `canvas_components` + `canvas_links` terpisah dari `datasets` | Memisahkan data bisnis deterministik dari konfigurasi tampilan |
| Layout dihitung engine dari urutan + size hint | Mencegah posisi piksel karangan AI dan menjaga responsivitas |
| Link satu arah DAG, maksimal satu link masuk per port target | Menghindari ambiguitas nilai dan loop |
| `input_value` di luar `props` | Membedakan data pengguna dari konfigurasi komponen dan mencegah AI mengisi angka bisnis |
| HITL via `interrupt()` | Menjamin perubahan bisnis hanya terjadi setelah persetujuan eksplisit |
| Snapshot tunggal `{ canvases, components, links }` | Memudahkan konsistensi SSE, API, dan UI |
