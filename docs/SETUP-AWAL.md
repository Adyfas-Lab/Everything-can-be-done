# Dokumentasi Setup Awal — `main/` (Next.js + LangGraph TS + Tools Analisis Bisnis)

**Catatan faktual mengenai seluruh paket, modul, tool agen, template kanvas, API, UI workbench, dan bentuk penyimpanan yang sudah dibangun serta diverifikasi di `main/` per 18 Desember 2026.**

| Field | Isi |
|---|---|
| Status | Data layer Athena 4B (Tahap 0–7) terimplementasi: 22 tabel Postgres di Supabase, RLS, Storage privat, `PostgresSaver`, kuota WIB, `/api/me/usage`, `/admin/users` |
| Folder target | `main/` (beserta contoh file uji di `data/demo/`) |
| Tanggal pembaruan | 19 Desember 2026 |
| Dokumen terkait | [PRD.md](./PRD.md), [ARCHITECTURE.md](./ARCHITECTURE.md), [MEKANISME-SISTEM.md](./MEKANISME-SISTEM.md) |
| Catatan diskusi tim | Nama produk final, struktur arsitektur penuh, serta batas penggunaan AI masih dalam tahap diskusi tim; implementasi di `main/` mudah dipindahkan atau disesuaikan |

---

## 1. Ringkasan Eksekutif

Folder `main/` kini berisi **prototipe kerja Next.js + LangGraph TypeScript** dengan alur lengkap dari unggah file sampai tindakan berpersetujuan manusia:

- **Sudah berjalan end-to-end:**
  - **UI Workbench 2-Panel:** panel Chat Agen + `UploadDropzone` + `PlanPanel` + `ToolTracePanel` di kiri, dan Kanvas 3 Bagian (`Estimasi`, `Sudah Pasti`, `Perlu Ditindak`) dengan 4 komponen template (`Kartu`, `Tabel`, `GrafikBatang`, `Usulan`) serta jejak Audit & Undo di kanan.
  - **Upload & Parsing File CSV/XLSX:** validasi ukuran `≤ 5 MB` dan `≤ 5.000` baris, cek signature `.xlsx` / teks UTF-8 `.csv`, deteksi file ganda via SHA-256 (`HTTP 409`), masking kolom PII (`pembeli`, `alamat`, `hp`, `email`, dll.), normalisasi angka Indonesia (`Rp75.000`), deteksi kolom harga ambigu, dan dedup baris.
  - **14 Tool LangGraph + Guard Deterministik:** semua perhitungan memakai `decimal.js`, dilindungi allowlist + validasi Zod + gerbang persetujuan HITL (`interrupt` / `Command`).
  - **4 Preset Template Analisis Bisnis:** `ringkasan_eksekutif`, `estimasi_laba`, `rekonsiliasi_income`, dan `strategi_harga`.
  - **Streaming SSE Real-Time:** `POST /api/agent/stream` memancarkan progres langkah (`run_started`, `tool_started`, `tool_finished`, `plan_updated`, `canvas_updated`, `message_delta`, `input_required`, `approval_required`, `run_completed`).
  - **Kontrol Gaya & Batasan Domain Agen:** agen dibatasi khusus topik bisnis, jawaban dibuat ringkas hemat token (`maxTokens: 320`), dan disanitasi oleh `cleanAgentReply` agar bebas simbol Markdown/emoji.
- **Status Data Layer Athena 4B (Tahap 0–7 — selesai 19 Des 2026):**
  - 22 tabel Postgres ternormalisasi (`main/lib/db/schema/`), migrasi Drizzle `0000`–`0002` sudah diterapkan ke Supabase `athena` (`bfwifgayxxhusgupjylf`) termasuk 3 trigger append-only dan RLS aktif di semua 22 tabel.
  - Bucket Storage privat `business-files` + adapter `main/lib/db/services/fileStorage.ts` (bytes asli tidak disimpan di Postgres).
  - Auth SSR (`supabase.auth.getUser()`), provisioning akun idempotent, kuota token/run per akun (WIB) dengan `pg_advisory_xact_lock`, `GET /api/me/usage`, dan event SSE `usage_updated`.
  - Checkpointer `PostgresSaver` (`main/lib/agent/checkpointer.ts`, script `db:setup-checkpointer`), `threads`, `agent_runs`, `tool_traces`, `user_answers`.
  - Dashboard admin `/admin/users` & `/admin/users/[userId]` dengan isolasi data bisnis ketat dan `limit_audit_log` immutable.
  - Suite test Vitest (`main/lib/__tests__/`): `env`, `time`, `quota`, `files`, `admin`, `agent-contract`, `security-ops`.
  - **Operasional lokal tersisa:** isi placeholder `[YOUR-DB-PASSWORD]`, `[YOUR-SERVICE-ROLE-KEY]`, dan `SEED_*` di `main/.env.local`, lalu jalankan `npm run db:setup-checkpointer`, `npm run db:seed-accounts`, dan `npm run db:seed-demo`.

---

## 2. Paket & Versi Terpasang

Dicatat sesuai [main/package.json](../main/package.json):

| Paket | Versi | Kategori | Peran |
|---|---|---|---|
| `next` | `16.5.3` | Runtime | Framework web App Router, Turbopack, Cache Components, React Compiler, Route Handlers |
| `react` / `react-dom` | `19.3.1` | Runtime | Library UI React |
| `@langchain/langgraph` | `^1.8.1` | Runtime | Orkestrator agen (`StateGraph`, `Annotation`, `MemorySaver`, `interrupt`, `Command`, `isGraphInterrupt`) |
| `@langchain/core` | `^1.5.6` | Runtime | Primitif pesan (`AIMessage`, `HumanMessage`, `SystemMessage`, `ToolMessage`) dan definisi `tool()` |
| `@langchain/openai` | `^1.9.0` | Runtime | Adapter `ChatOpenAI` ke endpoint DeepSeek (`deepseek-chat`) |
| `zod` | `^4.6.7` | Runtime | Validasi schema argumen tool dan payload API |
| `decimal.js` | `^10.6.0` | Runtime | Aritmetika uang presisi desimal (menghindari galat float) |
| `csv-parse` | `^7.0.3` | Runtime | Parser file CSV (auto-deteksi pemisah `,` atau `;`, strip BOM) |
| `exceljs` | `^4.4.0` | Runtime | Parser workbook `.xlsx` |
| `tailwindcss` | `4.3.3` | Dev | Styling utilitas CSS v4 |
| `@tailwindcss/turbopack` | `4.3.3` | Dev | Integrasi Tailwind CSS untuk Turbopack |
| `typescript` | `^5` | Dev | Pemeriksaan tipe statis (`strict: true`) |
| `eslint` / `eslint-config-next` | `^10` / `16.5.3` | Dev | Linter kode Next.js & TypeScript |
| `babel-plugin-react-compiler` | `1.0.0` | Dev | Plugin React Compiler |
| `@types/node`, `@types/react`, `@types/react-dom` | `^20`, `^19`, `^19` | Dev | Definisi tipe TypeScript |

---

## 3. Struktur Folder & Fungsi Setiap File

```text
Everything-can-be-done/
├─ data/
│  └─ demo/
│     ├─ penjualan-demo.csv          # Contoh CSV penjualan (5 baris, 1 duplikat, 2 kolom harga ambigu)
│     └─ income-demo.csv             # Contoh CSV pencairan dana (3 pesanan cair, 1 belum cair)
└─ main/
   ├─ app/
   │  ├─ api/
   │  │  ├─ agent/
   │  │  │  ├─ route.ts              # GET/POST /api/agent (JSON sinkron)
   │  │  │  └─ stream/
   │  │  │     └─ route.ts           # POST /api/agent/stream (SSE real-time)
   │  │  ├─ files/
   │  │  │  └─ route.ts              # GET/POST /api/files (upload CSV/XLSX multipart)
   │  │  └─ workspace/
   │  │     └─ route.ts              # GET/POST /api/workspace (seed, template, decide, undo)
   │  ├─ favicon.ico
   │  ├─ globals.css                 # Tailwind v4, palet warm-stone, focus-visible, system font stack
   │  ├─ layout.tsx                  # RootLayout HTML (lang="id", metadata Athena)
   │  └─ page.tsx                    # Merender AnalysisWorkbench
   ├─ components/
   │  ├─ canvas/
   │  │  ├─ CanvasRenderer.tsx       # 3 section tetap (Estimasi, Sudah Pasti, Perlu Ditindak) + Audit/Undo
   │  │  ├─ GrafikBatangWidget.tsx   # Template grafik batang (mendukung nilai negatif & multi-seri)
   │  │  ├─ KartuWidget.tsx          # Template kartu KPI + sub-metrik + badge status
   │  │  ├─ TabelWidget.tsx          # Template tabel responsif (format rupiah, persen, angka, badge)
   │  │  ├─ UsulanWidget.tsx         # Template kartu approval HITL (Setuju, Ubah, Tolak)
   │  │  ├─ format.ts                # Formatter Rp, %, dan kelas tone badge
   │  │  └─ index.ts                 # Barrel export komponen kanvas
   │  └─ workbench/
   │     ├─ AnalysisWorkbench.tsx    # Workbench 2-panel (mobile tab + desktop split)
   │     ├─ ToolTracePanel.tsx       # Panel Jejak Tool collapsible real-time
   │     └─ UploadDropzone.tsx       # Panel unggah CSV/XLSX (Penjualan / Income)
   ├─ lib/
   │  ├─ sse.ts                      # Client ReadableStream parser untuk /api/agent/stream
   │  ├─ agent/
   │  │  ├─ graph.ts                 # StateGraph, MemorySaver, cleanAgentReply, invokeAgent, resumeAgent
   │  │  ├─ index.ts                 # Barrel export modul agen
   │  │  ├─ model.ts                 # SYSTEM_PROMPT (khusus bisnis, ringkas), maxTokens: 320, adapter DeepSeek
   │  │  ├─ state.ts                 # AgentState (Annotation.Root)
   │  │  ├─ tools.ts                 # 14 tool + AsyncLocalStorage workspaceId + guard periksaTool
   │  │  └─ trace.ts                 # AsyncLocalStorage trace & event emitter SSE
   │  └─ analysis/
   │     ├─ engine.ts                # Kalkulasi decimal.js (estimasi, rekonsiliasi, strategi harga, eksekutif, self-check)
   │     ├─ files.ts                 # Parser CSV/XLSX, masking PII, normalisasi angka, deteksi ambigu & mapping
   │     ├─ index.ts                 # Barrel export modul analisis
   │     ├─ store.ts                 # In-memory store workspace, demo seed, HPP, decide & undo
   │     ├─ templates.ts             # 4 preset template analisis + resolveCanvas + SUMBER_VALID
   │     └─ types.ts                 # Kontrak tipe data analisis, file, kanvas, dan audit
   ├─ .env.example                   # Template env DEEPSEEK_API_KEY, DEEPSEEK_MODEL, DEEPSEEK_BASE_URL
   ├─ .env.local                     # Env lokal aktif (diabaikan oleh .gitignore)
   ├─ next.config.ts                 # serverExternalPackages untuk LangChain, langsmith, exceljs
   └─ package.json
```

### Penyesuaian Teknis Penting
- **`serverExternalPackages` ([main/next.config.ts](../main/next.config.ts)):** memasukkan `@langchain/langgraph`, `@langchain/core`, `@langchain/openai`, `langsmith`, dan `exceljs` agar dimuat Node.js secara native (menghindari error Turbopack pada `import("ws")` di `langsmith` maupun bundling `exceljs`).
- **System Font Stack ([main/app/layout.tsx](../main/app/layout.tsx), [main/app/globals.css](../main/app/globals.css)):** mengganti `next/font/google` ke `--font-sans` / `--font-mono` sistem agar `next build` tidak gagal saat akses ke `fonts.googleapis.com` terhambat proxy.
- **Kompatibilitas `cacheComponents: true`:** semua Route Handler tidak mengekspor `runtime` / `dynamic`, dan ID thread di client memakai `useRef` lazily (bukan `Date.now()` saat render awal) agar static prerender `/` lulus.

---

## 4. Daftar 14 Tool Agent & 4 Template Analisis Bisnis

### 4.1 Tool LangGraph ([main/lib/agent/tools.ts](../main/lib/agent/tools.ts))

| Tool | Fungsi Utama | Guard / Aturan |
|---|---|---|
| `perbarui_rencana` | Memperbarui daftar langkah & status rencana agen | Validasi enum status; emit `plan_updated` |
| `tanya_pengguna` | Menjeda graph (`interrupt`) untuk 1 pertanyaan klarifikasi | Mengembalikan event `input_required` ke UI |
| `baca_file` | Membaca profil kolom, tipe, jumlah baris, dan 5 sampel tersamar | Cek `file_id` ada di workspace; deteksi `kolomAmbigu` |
| `petakan_kolom` | Memetakan header asli ke skema baku `SalesRow` / `IncomeRow` | Tolak kolom wajib hilang/duplikat; tolak harga ambigu bila `konfirmasi_pengguna` belum `true` |
| `simpan_hpp` | Menyimpan HPP per unit produk ke master `products` | Mencatat audit log; mengembalikan sisa `hppMasihKosong` |
| `muat_data_demo` | Mengisi data sintetis + menjalankan estimasi, rekonsiliasi, dan template awal | Idempoten untuk demo cepat |
| `hitung_estimasi_laba` | Menghitung omzet, HPP, potongan, margin SKU, dan produk rugi | Ditolak guard jika ada SKU terjual dengan HPP kosong |
| `cocokkan_income` | Join estimasi vs income per `order_id` (toleransi Rp100) + tarif efektif | Ditolak guard jika `estimasi` belum ada |
| `analisis_bisnis` | Menjalankan engine + menerapkan salah satu dari 4 template ke kanvas | Mengembalikan ringkasan KPI, BEP/harga, dan usulan |
| `verifikasi_hasil` | Menjalankan self-check invarian matematis (`estimasi` / `rekonsiliasi`) | Wajib dipanggil sebelum menyimpulkan hasil final |
| `buat_kanvas` | Menerapkan template preset atau widget kustom ke kanvas | Validasi `WIDGET_TYPES`, `CANVAS_SECTIONS`, `SUMBER_VALID` |
| `ubah_widget` | Mengubah tipe, judul, atau sumber satu widget di kanvas | Allowlist tipe & sumber |
| `usulkan_tindakan` | Membuat `pending_actions` status `diusulkan` (tarif, harga baru, draf komplain) | Tidak mengubah data bisnis |
| `terapkan_perubahan` | Meminta persetujuan via `interrupt` lalu eksekusi + audit + snapshot undo | Guard pastikan status masih `diusulkan`; eksekusi hanya bila `setuju` / `ubah` |

### 4.2 Template Analisis & Komponen Kanvas ([main/lib/analysis/templates.ts](../main/lib/analysis/templates.ts))

Empat preset template analisis yang tersedia:
1. **`ringkasan_eksekutif`**: KPI kesehatan laba, grafik perbandingan laba produk, kartu realisasi dana cair vs tertahan, tabel prioritas tindak lanjut, dan panel usulan.
2. **`estimasi_laba`**: kartu total estimasi laba, grafik laba per produk, tabel margin per produk, dan tabel produk margin tipis/rugi.
3. **`rekonsiliasi_income`**: kartu laba pasti & selisih pencairan, tabel status tiap pesanan, tabel temuan selisih & bukti, serta panel usulan koreksi tarif & komplain.
4. **`strategi_harga`**: kartu potensi tambahan laba per unit, grafik harga sekarang vs harga rekomendasi, tabel titik impas (BEP) & rekomendasi harga per target margin, serta panel usulan harga baru.

Keempat komponen template UI di `main/components/canvas/`:
- `KartuWidget` (`kartu`), `TabelWidget` (`tabel`), `GrafikBatangWidget` (`grafik_batang`), dan `UsulanWidget` (`usulan`).

---

## 5. Arsitektur Runtime, SSE & Bentuk Penyimpanan Saat Ini

```mermaid
flowchart LR
    User["Pengguna di Browser"] -->|"Upload CSV/XLSX"| FilesAPI["POST /api/files"]
    User -->|"Kirim pesan / resume"| StreamAPI["POST /api/agent/stream (SSE)"]
    FilesAPI --> Store["In-Memory Store (RAM)"]
    StreamAPI --> Graph["LangGraph StateGraph (MemorySaver)"]
    Graph -->|"Mode llm (DeepSeek) / mock"| Model["DeepSeek deepseek-chat (maxTokens 320)"]
    Graph -->|"Guard + Tools (decimal.js)"| Store
    Graph -->|"Event tool_started, tool_finished, canvas_updated, message_delta"| User
    User -->|"Setuju / Ubah / Tolak / Undo"| WsAPI["POST /api/workspace"]
    WsAPI --> Store
```

### Bentuk Penyimpanan Saat Ini (100% In-Memory RAM)
Saat ini belum ada database maupun penyimpanan file fisik di disk server. Seluruh data runtime disimpan di memori proses Node.js:
1. **Workspace Store (`globalThis.__athenaWorkspaceStore` di [store.ts](../main/lib/analysis/store.ts)):** menyimpan `Map<workspaceId, WorkspaceData>` berisi `files` (`UploadedFileRecord` termasuk `rawRows` hasil parse), `salesRows`, `incomeRows`, `products` (termasuk HPP & harga jual), `feeRule`, `datasets`, `canvasWidgets`, `pendingActions`, `approvalDecisions`, `auditLogs`, dan `drafts`.
2. **Checkpointer Percakapan (`globalThis.__athenaCheckpointer` di [graph.ts](../main/lib/agent/graph.ts)):** memakai `MemorySaver` LangGraph per `thread_id` di RAM.
3. **File permanen di disk:** hanya kode sumber serta 2 contoh CSV uji di `data/demo/`.
4. **Konsekuensi:** data bertahan selama server berjalan (termasuk saat HMR di `next dev`), tetapi **hilang jika server di-restart** dan belum cocok untuk deployment serverless multi-instance sebelum diganti ke **PostgreSQL/Supabase + Drizzle ORM + `PostgresSaver` (`@langchain/langgraph-checkpoint-postgres`)**.

### Aturan Perilaku Agen yang Sudah Aktif
- **Hemat token & bebas simbol ([model.ts](../main/lib/agent/model.ts), [graph.ts](../main/lib/agent/graph.ts)):** `maxTokens: 320`, instruksi jawaban 4-6 baris tanpa mengulang tabel kanvas, ditambah `cleanAgentReply()` yang menghapus `#`, `**`, `*`, backtick, tabel Markdown, emoji, panah `→`, dan em-dash `—`.
- **Khusus topik bisnis ([model.ts](../main/lib/agent/model.ts), [graph.ts](../main/lib/agent/graph.ts)):** agen hanya menjawab seputar bisnis, penjualan, keuangan usaha, HPP, potongan platform, harga/BEP, dan operasional UMKM; topik di luar bisnis (coding, puisi, hiburan, dll.) ditolak sopan dalam 1-2 kalimat tanpa memanggil tool.

---

## 6. Kontrak API Saat Ini

| Endpoint | Method | Fungsi Utama |
|---|---|---|
| `/api/agent` | `GET` | Status kesiapan LangGraph dan mode aktif (`llm` jika `DEEPSEEK_API_KEY` ada, `mock` jika kosong) |
| `/api/agent` | `POST` | Invoke pesan baru (`{ message, threadId?, workspaceId? }`) atau resume interrupt (`{ threadId, resume }`) dalam JSON sinkron |
| `/api/agent/stream` | `POST` | Sama seperti `POST /api/agent`, tetapi mengalirkan `text/event-stream` (`run_started`, `plan_updated`, `tool_started`, `tool_finished`, `canvas_updated`, `message_delta`, `input_required`, `approval_required`, `run_completed`, `error`) |
| `/api/files` | `GET` / `POST` | Daftar file terunggah (`GET`) dan unggah `multipart/form-data` CSV/XLSX (`POST`, `201` sukses / `409` duplikat SHA-256 / `400` invalid) |
| `/api/workspace` | `GET` / `POST` | Snapshot workspace (`?workspaceId=...&seed=1`) serta aksi langsung `seed_demo`, `apply_template`, `decide_action` (`setuju`/`ubah`/`tolak`), dan `undo_audit` |

---

## 7. Status Terhadap Target Penuh (`ARCHITECTURE.md` & `PRD.md`)

| Komponen Target | Status Saat Ini | Catatan |
|---|---|---|
| Next.js App Router + Tailwind + TypeScript | **Sudah ada** | Next.js `16.5.3`, React `19.3.1` |
| LangGraph TS (`StateGraph`, `interrupt`, `Command`) + DeepSeek | **Sudah ada** | Aktif di `main/lib/agent/` |
| 14 Tool (rencana, tanya, file, mapping, HPP, hitung, cocokkan, analisis bisnis, verifikasi, kanvas, usulan, terapkan) | **Sudah ada** | Seluruh aritmetika memakai `decimal.js` |
| 4 Template Analisis + 4 Komponen Widget UI + Workbench | **Sudah ada** | Terintegrasi di `/` |
| Streaming SSE + `ToolTracePanel` + `UploadDropzone` | **Sudah ada** | Real-time di sidebar chat |
| Upload CSV/XLSX + Masking PII + Deteksi Ambigu/Duplikat | **Sudah ada** | Terbatas di memori RAM |
| Database PostgreSQL/Supabase, Drizzle ORM, `PostgresSaver` | **Belum ada** | Masih memakai in-memory store & `MemorySaver` |
| Supabase Storage & Supabase Auth (multi-user JWT) | **Belum ada** | File mentah diproses di buffer RAM |
| Suite Tes Otomatis Vitest (invarian + 20 skenario evaluasi agen) | **Belum ada** | Baru diverifikasi lewat `lint`, `build`, dan uji E2E live |

---

## 8. Cara Menjalankan & Menguji di Lokal

```powershell
cd main
npm run dev
```

Lalu buka `http://localhost:3000`.
- **Mode LLM DeepSeek:** pastikan `main/.env.local` berisi `DEEPSEEK_API_KEY` (lihat template `main/.env.example`). Jangan pernah commit `.env.local` ke Git.
- **Uji alur upload file:** buka panel **Unggah File CSV/XLSX** di sidebar chat, pilih `File Penjualan` lalu unggah [data/demo/penjualan-demo.csv](../data/demo/penjualan-demo.csv). Agen akan memanggil `baca_file`, mendeteksi kolom harga ambigu (`Harga Awal` vs `Harga Setelah Diskon`), menjeda untuk bertanya pilihan Anda, memetakan kolom + menghapus 1 baris duplikat, lalu menanyakan HPP produk yang kosong.
- **Pemeriksaan build & lint:**
  ```powershell
  cd main
  npm run lint
  npm run build
  ```

---

## 9. Catatan Diskusi Tim & Transparansi Penggunaan AI

1. **Nama produk: Athena** (diputuskan 18 Des 2026, lihat [PRD.md §10.3](./PRD.md)); nama global aplikasi dipakai di UI, metadata, dan `SYSTEM_PROMPT`.
2. **Bentuk arsitektur masih fleksibel:** seluruh kode saat ini berada dalam satu aplikasi Next.js (`main/`). Jika tim memilih memisah backend Fastify/Hono (`apps/api`) dan frontend (`apps/web`) sesuai [MEKANISME-SISTEM.md §8](./MEKANISME-SISTEM.md), modul `main/lib/analysis/` dan `main/lib/agent/` dapat dipindahkan ke service backend dengan penyesuaian minimal.
3. **Transparansi pembuatan AI:** kode prototipe di `main/` dan `data/demo/` dibuat dengan bantuan AI sebagai fondasi awal sebelum aturan batas penggunaan AI dari narahubung kompetisi ditetapkan. Tim dapat mengaudit, menulis ulang bagian inti, atau mencantumkannya dalam deklarasi AI sesuai ketentuan lomba.
