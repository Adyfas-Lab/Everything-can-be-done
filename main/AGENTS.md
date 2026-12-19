<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Athena — Project Instructions (`main/`)

## Naming rules (mandatory)

- The official global name of this application is **Athena**. Use it in UI copy, metadata, system prompts, and documentation.
- `lib/brand.ts` (`export const APP_NAME = "Athena"`) is the single source of truth for the brand. Import `APP_NAME` instead of hardcoding "Athena" or any other name.
- Never reintroduce previous product names/branding in code, metadata, prompts, UI, or docs.
- **Domain exception:** `labaPasti` / "Laba Pasti" in `lib/analysis` and docs is the financial metric for realized profit (money actually disbursed), not branding. Do not rename it to Athena.
- Chat message roles stay protocol values: `"user" | "assistant" | "system"`. Brand text is rendered from `APP_NAME`, never stored in `role`.
- When changing the brand, update `lib/brand.ts` and the docs copies (`../docs/` and workspace-root `docs/`) together.

## System mechanism

```text
Upload CSV/XLSX → POST /api/files → ingestUploadedFile → in-memory workspace
Chat message    → POST /api/agent[/stream] → LangGraph StateGraph
                → agent (DeepSeek) ↔ tools → lib/analysis engine → datasets
                → resolveCanvas → SSE events → UI
Approval        → interrupt → resume / POST /api/workspace → audit + undo
```

### 1. API layer (`app/api/`)

- `GET /api/agent` — status and active mode (`llm` if `DEEPSEEK_API_KEY` is set, otherwise `mock`).
- `POST /api/agent` — synchronous invoke `{ message, threadId?, workspaceId? }` or resume `{ threadId, resume }`.
- `POST /api/agent/stream` — same contract as SSE (`text/event-stream`).
- `GET /api/files` — list uploaded files in a workspace.
- `POST /api/files` — multipart upload (`file`, `jenis`: `penjualan` | `income`, `workspaceId`). Validates size ≤ 5 MB and rows ≤ 5,000, checks CSV UTF-8 / XLSX signature, rejects duplicate files via SHA-256 with HTTP 409, masks PII columns, normalizes Indonesian numbers, detects ambiguous price columns, and dedupes rows.
- `GET /api/workspace?workspaceId=...&seed=1` — workspace snapshot (canvas, pending actions, audit logs, self-check).
- `POST /api/workspace` — actions `seed_demo`, `apply_template`, `decide_action`, `undo_audit`.
- All payloads are validated with Zod; `workspaceId` defaults to `"default"`.
- Route handlers must not export `runtime`/`dynamic` (`cacheComponents: true`), and initial render must avoid `Date.now()`/random IDs.

### 2. Agent runtime (`lib/agent/`)

- `graph.ts` — LangGraph `StateGraph`: `START → agent → (tools → agent)` loop, `recursionLimit: 25`. `agentNode` injects `SYSTEM_PROMPT` + workspace context; without `DEEPSEEK_API_KEY` it returns a mock reply and makes no LLM call. `toolsNode` runs the deterministic guard before each tool and records traces. `invokeAgent` / `resumeAgent` are the entrypoints.
- `model.ts` — `ChatOpenAI` pointed at DeepSeek (`DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL` default `deepseek-chat`, `DEEPSEEK_BASE_URL` default `https://api.deepseek.com`), `temperature: 0.1`, `maxTokens: 320`, bound to `AGENT_TOOLS`. Prompt restricts the agent to business topics and concise Indonesian plain-text replies; `cleanAgentReply` in `graph.ts` strips Markdown, emoji, arrows, and em dashes.
- `tools.ts` — 14 tools: `perbarui_rencana`, `tanya_pengguna`, `muat_data_demo`, `hitung_estimasi_laba`, `cocokkan_income`, `analisis_bisnis`, `verifikasi_hasil`, `buat_kanvas`, `ubah_widget`, `usulkan_tindakan`, `terapkan_perubahan`, `baca_file`, `petakan_kolom`, `simpan_hpp`. Workspace identity is passed via `AsyncLocalStorage` (`runWithWorkspaceId`).
- `periksaTool` guard: rejects tools outside `TOOL_ALLOWLIST`; `baca_file`/`petakan_kolom` require an existing `file_id`; `hitung_estimasi_laba` is rejected while any sold SKU has no HPP; `cocokkan_income` requires an existing estimasi; `terapkan_perubahan` requires a pending action with status `diusulkan`.
- Adding a tool requires: definition + `TOOLS_BY_NAME` in `lib/agent/tools.ts`, inclusion in `AGENT_TOOLS` (bound to the model), guard rules in `periksaTool`, and SSE/canvas side effects in `graph.ts` if any.
- `trace.ts` — `AsyncLocalStorage` run trace and SSE emitter. Event types: `run_started`, `plan_updated`, `tool_started`, `tool_finished`, `canvas_updated`, `message_delta`, `input_required`, `approval_required`, `run_completed`, `error`. Client parser lives in `lib/sse.ts` (currently unused by the UI).
- HITL: `tanya_pengguna` and `terapkan_perubahan` pause the graph via LangGraph `interrupt()`; resume with `Command({ resume })`. `terapkan_perubahan` only executes after explicit approval — never bypass the interrupt or the pending-action status check.

### 3. Deterministic analysis and storage (`lib/analysis/`)

- `engine.ts` — all business math (`runHitungEstimasiLaba`, `runCocokkanIncome`, `runStrategiHarga`, `runRingkasanEksekutif`, `runVerifikasiHasil` self-check) uses `decimal.js`; round only at output boundaries. The LLM proposes tools/arguments; it never supplies business numbers.
- `store.ts` — **in-memory only** `Map<workspaceId, WorkspaceData>` on `globalThis.__athenaWorkspaceStore`. Holds `files`, `salesRows`, `incomeRows`, `products`, `feeRule`, `datasets`, `activeTemplateId`, `canvasWidgets`, `pendingActions`, `approvalDecisions`, `auditLogs`, `drafts`. Includes `seedDemoWorkspace`, `decidePendingAction`, `undoAuditEntry`. State is lost on restart and is not safe for multi-instance/serverless deployment; there is no DB, object storage, or auth yet.
- `files.ts` — CSV/XLSX parsing, PII masking, number normalization, ambiguity detection, mapping helpers.
- `templates.ts` — 4 presets (`ringkasan_eksekutif`, `estimasi_laba`, `rekonsiliasi_income`, `strategi_harga`), widget types (`kartu`, `tabel`, `grafik_batang`, `usulan`), fixed canvas sections (Estimasi, Sudah Pasti, Perlu Ditindak), and allowlists `WIDGET_TYPES`, `CANVAS_SECTIONS`, `SUMBER_VALID`. `resolveCanvas` fills widget data from `datasets`; a new widget type or data source also needs resolver + UI renderer support. Canvas never accepts numbers from LLM text.
- `types.ts` — data contracts for rows, datasets, widgets, pending actions, audit logs, files.

### 4. UI state (`app/`, `components/Sidebar/`)

- `/` (`app/page.tsx`) is a placeholder ("testing data").
- `/workspace` mounts `WorkspaceSidebar` (pure UI) from `components/Sidebar/WorkspaceSidebar.tsx` with demo threads from `components/Sidebar/sidebar-data.ts`; canvas UI lives in `components/Canvas/`. Every TSX/CSS module stays under 200 lines.
- `WorkspaceSidebar` and `SidebarMessageList` are presentational: local thread/prompt state only — no `fetch`, no `/api/*`, no LangGraph/AI imports. Feature panels were removed.
- The backend routes above remain implemented and building, but the UI does not call them yet. Reconnecting the UI to `/api/agent/stream` requires explicit work using `lib/sse.ts`.
- UI types live in `lib/type/sidebar-types.ts` with no imports from `lib/agent` or `lib/analysis`.
- Import alias `@/*` maps to the `main/` root; the folder is `components/` (lowercase) — imports are case-sensitive on Linux/Vercel.

### 5. End-to-end flow (intended behavior)

1. User uploads a sales or income CSV/XLSX (or asks for demo data → `muat_data_demo`); file rows land in the in-memory workspace.
2. User chats with a `threadId` and `workspaceId`; LangGraph runs the agent, which plans with `perbarui_rencana`.
3. Agent reads/maps files via `baca_file` → `petakan_kolom`; ambiguous price columns or missing HPP trigger `tanya_pengguna` interrupts (one question at a time).
4. `simpan_hpp` stores product HPP; `hitung_estimasi_laba` computes deterministic profit; `cocokkan_income` reconciles per-order disbursement; optional `analisis_bisnis`/`buat_kanvas`/`ubah_widget` update the canvas datasets and template.
5. `verifikasi_hasil` self-check is required before concluding final numbers.
6. `usulkan_tindakan` creates a pending action (`diusulkan`); `terapkan_perubahan` interrupts for approval, then applies changes, writes an audit log and undo snapshot. `undo_audit` via `/api/workspace` restores it.

## Commands and environment

Run from `Everything-can-be-done/main`:

```bash
npm run dev          # http://localhost:3000
npm run lint         # eslint, no --fix
npx tsc --noEmit     # no typecheck script
npm run build
```

- No test runner or test files are configured. Verify with lint, tsc, build, and a manual flow.
- Create `.env.local` with `DEEPSEEK_API_KEY` to enable LLM mode; absent it, the agent runs in `mock` mode. `.env*` is gitignored.
- `next.config.ts` keeps `cacheComponents: true`, `partialPrefetching: true`, `reactCompiler: true`, and `serverExternalPackages` for LangChain, `langsmith`, and `exceljs`.
- `next dev` rewrites the two Next.js blocks at the top of this file. Preserve them.

## References

- `../docs/SETUP-AWAL.md` — most accurate current-state reference (packages, tools, API, in-memory caveat), but its old UI tree and `data/demo/*.csv` paths no longer exist.
- `../docs/AGENT-TOOL-UI-CONTRACT.md` — agent → tool → dataset → canvas → UI contract.
- `../docs/MEKANISME-SISTEM.md`, `../docs/ARCHITECTURE.md`, `../docs/PRD.md` — product mechanism, target architecture, requirements (target design is Fastify + Supabase; current code is the single Next.js app).
