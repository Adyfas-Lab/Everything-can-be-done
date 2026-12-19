# 05 — Kontrak Repository, Read Model, dan Mutasi

Dokumen ini menjembatani kode saat ini (mutasi sinkron pada `WorkspaceData` di memori) dengan Postgres 4B. Prinsipnya: **engine tetap sinkron dan deterministik**, sedangkan **semua baca/tulis database melewati repository di dalam service yang mengelola transaksi**. Tidak ada "simpan seluruh WorkspaceData" di produksi.

---

## 1. Lapisan

```text
Route handler / Server Action / Tool LangGraph
        │  (validasi input, auth, kuota)
        ▼
Service  (lib/db/services/*)        ← pemilik batas transaksi & aturan bisnis
        │  db.transaction(async (tx) => { ... })
        ▼
Repository (lib/db/repositories/*)  ← hanya SQL/Drizzle, tanpa aturan bisnis
        │
        ▼
Postgres (Supabase)                 ← constraint, FK, partial unique, trigger
```

Aturan lapisan:
- Route tidak memanggil repository langsung untuk mutasi multi-tabel; selalu lewat service.
- Repository tidak memanggil LLM/Storage/network; hanya menerima `tx` atau `db`.
- Tool agen memanggil service yang sama dengan route (tidak ada logika tulis khusus agen).
- `lib/analysis/engine.ts` tetap fungsi murni-terhadap-`WorkspaceData` (hanya menulis `ws.datasets.*`); service yang menyusun DTO, memanggil engine, lalu menyimpan hasilnya secara eksplisit.

---

## 2. Read model `WorkspaceData` (DTO)

`WorkspaceData` tetap dipakai engine/tools, dengan penyesuaian kecil:

```ts
// lib/analysis/types.ts (perubahan dari kondisi sekarang)
type WorkspaceData = {
  workspaceId: string;                       // UUID
  feeRule: FeeRule;
  products: Map<string, ProductMaster>;
  salesRows: SalesRow[];                     // id = UUID dari DB
  incomeRows: IncomeRow[];                   // + rowHash?: string (tidak wajib untuk engine)
  files: UploadedFileSummary[];              // TANPA rawRows
  datasets: {
    estimasi?: EstimasiDataset;
    rekonsiliasi?: RekonsiliasiDataset;
    strategiHarga?: StrategiHargaDataset;
    ringkasanEksekutif?: RingkasanEksekutifDataset;
  };
  activeTemplateId: AnalysisTemplateId;      // dari canvases.template_id ?? "ringkasan_eksekutif"
  canvasWidgets: CanvasWidgetSpec[];         // id = widget_key, urut position
  pendingActions: PendingAction[];           // id = UUID
  approvalDecisions: Map<string, ApprovalDecision>;
  auditLogs: AuditLogEntry[];                // urut created_at desc; undoneAt diturunkan
  drafts: Array<{ id: string; target: string; isi: string; createdAt: string; archived?: boolean }>;
};
```

`UploadedFileRecord` (dengan `rawRows`) hanya hidup sementara di service upload/mapping; bytes mentah diambil dari Storage saat dibutuhkan. `UploadedFileSummary` tetap seperti sekarang dikurangi `rawRows`.

### 2.1 Aturan konversi tipe

| DB | DTO | Aturan |
|---|---|---|
| `uuid` | `string` | Apa adanya |
| `numeric(14,2)` | `number` | Driver mengembalikan string → `new Decimal(str)` → validasi ≤ 2^53 → `toNumber()`. Untuk perhitungan pakai `Decimal`. Menulis: `new Decimal(value).toFixed(2)` (bukan interpolasi float) |
| `integer` | `number` | Apa adanya |
| `date` | `string` `YYYY-MM-DD` | Format eksplisit dari DB (`to_char` atau parser tanggal) — jangan konversi lewat `new Date()` lokal. Menulis: string `YYYY-MM-DD` hasil helper WIB |
| `timestamptz` | ISO string | `.toISOString()`; menulis ISO string/`now()` |
| `jsonb` | objek/array | Payload camelCase apa adanya (tanpa transformasi key) |
| `bigint` (usage) | `number` | `Number(str)`; batas wajar kuota < 2^53 |
| `boolean` | `boolean` | Apa adanya |

Helper wajib di `lib/db/mappers.ts`: `toDecimal(value)`, `toRupiahNumber(dec)`, `toIso(ts)`, `toDateOnly(value)`.

### 2.2 Hidrasi

`loadWorkspaceData(dbOrTx, workspaceId)` menjalankan query berurutan di dalam **satu transaksi read-only `repeatable read`** (konsisten antar-query):

1. `workspaces` + `fee_rules` (left join) → workspace & feeRule (fallback `FeeRule` default bila baris fee belum ada: `Marketplace Default`, 8%, 0).
2. `products` where workspace → `Map<name, ProductMaster>` (harga terurut `name`).
3. `files` where workspace order `uploaded_at desc` + left join `file_mappings` → `UploadedFileSummary[]`.
4. `sales_rows` where workspace, join `files` order `files.uploaded_at asc, sales_rows.source_row_index asc` → `SalesRow[]` (hanya ada satu file aktif efektif; urutan deterministik).
5. `income_rows` where workspace, join `files` order sama → `IncomeRow[]`.
6. `datasets` where workspace AND `is_active` → peta ke 4 key (konversi kind → nama key; `versi = version`, `createdAt = created_at` menimpa isi JSONB).
7. `canvases` where workspace + `canvas_widgets` order `position asc` → `activeTemplateId`, `canvasWidgets` (`id = widget_key`, `judul = title`, `sumber = source_key`, `opsi = options`).
8. `pending_actions` where workspace order `created_at desc`; `approval_decisions` where workspace; `drafts` order `created_at desc`; `audit_logs` where workspace order `created_at desc` (+ join subquery baris undo untuk mengisi `undoneAt`).
9. Susun `WorkspaceData`; `approvalDecisions` = `Map(actionId → decision)`.

Total ±10 query per hidrasi (bukan N+1; tidak query per produk/aksi). Untuk workspace kosong tetap jalan. Semua filter wajib menyertakan `workspace_id` (defense-in-depth) meski tabel turunan sudah terhubung.

`loadWorkspaceSnapshot(workspaceId)` (untuk GET /api/workspace & response aksi):
- memakai `loadWorkspaceData` lalu `resolveCanvas(ws)` + `runVerifikasiHasil` di memori;
- tidak menulis apa pun.

---

## 3. Konteks run agen

Ganti `AsyncLocalStorage<workspaceId>` + `getOrCreateWorkspace()` global dengan konteks per-run yang memuat identitas dan kemampuan mutasi eksplisit:

```ts
type RunContext = {
  userId: string;
  workspaceId: string;
  threadId: string;
  runId: string;
  mode: "message" | "resume";
  actorId: string;              // = userId untuk audit actor_id
};
```

- `tools.ts` menerima `RunContext` lewat `AsyncLocalStorage<RunContext>` (bukan global Map). Setiap tool:
  - baca: `loadWorkspaceData(db, ctx.workspaceId)` (atau service baca khusus yang lebih ringan);
  - tulis: memanggil service (`analysisService`, `fileService`, `approvalService`, `auditService`, `canvasService`) dengan `ctx.workspaceId` & `ctx.userId`.
- Tidak ada tool yang menerima `workspaceId` dari argumen LLM.
- `periksaTool` tetap murni sinkron: konteks guard (`GuardContext`) dihitung oleh service `getGuardContext(workspaceId)` sebelum tiap `model.invoke`/tool call (cek file milik workspace, `hppKosong`, `adaEstimasi`, keputusan aksi) — bukan lagi membaca Map global.

---

## 4. Aturan transaksi & konkurensi

### 4.1 Lock baris workspace

Semua transaksi yang memutasi data workspace diawali:

```sql
select id from workspaces where id = $1 for update;
```

- Service memverifikasi kepemilikan user terhadap workspace **sebelum** lock (atau query `where id=$1 and owner_id=$2 for update` → 0 baris = 404).
- Efek: semua mutasi dalam satu workspace terserialisasi (aman untuk double-submit approval, versioning dataset, mapping vs approval, apply template vs decide, dsb.). Beban kecil untuk ukuran MVP.
- Lock dilepas saat commit/rollback; **tidak boleh** ada panggilan LLM, Storage, atau HTTP jaringan lain selama transaksi berjalan. Karena itu:
  - Parsing/transformasi baris dilakukan **sebelum** transaksi; transaksi hanya menulis hasil.
  - Recompute engine (CPU, mis. 5.000 baris) boleh di dalam transaksi setelah lock: biasanya < 100 ms; untuk file maksimum tetap dapat diterima. Jika kelak berat, pindahkan ke pola compare-and-swap versi.
  - Panggilan LLM selalu di luar transaksi.

### 4.2 Transaksi baca

Hidrasi snapshot memakai `repeatable read`, read-only. Tidak perlu lock workspace agar pembaca tidak memblokir penulis.

### 4.3 Quota

Lihat 06: advisory lock per user (`pg_advisory_xact_lock`) dalam transaksi pendek terpisah dari lock workspace.

### 4.4 Error constraint → kode domain

Repository menangkap error Postgres (`23505` unique violation, `23503` FK, `23514` check, `40P01` deadlock) dan memetakan ke error domain yang dikenal service:

| Constraint/trigger | Kode domain |
|---|---|
| `approval_decisions_action_id_key` | `ACTION_ALREADY_DECIDED` |
| `audit_logs_undo_of_audit_id_key` / sudah ada undo | `AUDIT_ALREADY_UNDONE` |
| `pending_actions_one_open_per_target` | bukan error: `ON CONFLICT DO NOTHING` lalu SELECT existing |
| `datasets_one_active_per_kind` | retry sekali setelah lock (seharusnya tidak terjadi karena lock workspace) |
| `agent_runs_one_running_per_thread` | `RUN_IN_PROGRESS` |
| `files_workspace_id_sha256_key` | `FILE_DUPLICATE` |
| Trigger `prevent_row_mutation` | `INTERNAL_ERROR` (bug pemrograman; tidak boleh terjadi di alur normal) |

---

## 5. Interface repository (kontrak minimum)

Tipe `Db = PostgresJsDatabase<typeof schema>`; `Tx = Parameters<Parameters<Db["transaction"]>[0]>[0]`; `DbOrTx = Db | Tx`.

```ts
// lib/db/repositories/workspaces.ts
export interface WorkspaceRepository {
  getOwnedByUser(db: DbOrTx, userId: string): Promise<WorkspaceRow | null>;
  lockWorkspace(tx: Tx, workspaceId: string, ownerId: string): Promise<WorkspaceRow | null>;
  loadReadModel(db: DbOrTx, workspaceId: string): Promise<WorkspaceData>;
}

// lib/db/repositories/products.ts
export interface ProductRepository {
  listByWorkspace(db: DbOrTx, workspaceId: string): Promise<ProductRow[]>;
  upsertFromSalesRows(tx: Tx, workspaceId: string, rows: SalesRow[]): Promise<void>; // harga dari baris non-duplikat terakhir
  saveHpp(tx: Tx, workspaceId: string, items: Array<{ produk: string; hpp: number; actorId: string }>): Promise<SaveHppResult>;
  updatePrice(tx: Tx, workspaceId: string, productId: string, newPrice: string): Promise<ProductRow>;
  restorePrice(tx: Tx, workspaceId: string, productId: string, previousPrice: string): Promise<void>;
}

// lib/db/repositories/feeRules.ts
export interface FeeRuleRepository {
  get(tx: DbOrTx, workspaceId: string): Promise<FeeRuleRow | null>;
  updatePercent(tx: Tx, workspaceId: string, feePercent: string): Promise<FeeRuleRow>;
  restorePercent(tx: Tx, workspaceId: string, feePercent: string): Promise<FeeRuleRow>;
  seedDefault(tx: Tx, workspaceId: string): Promise<void>;
}

// lib/db/repositories/datasets.ts
export interface DatasetRepository {
  deactivateActive(tx: Tx, workspaceId: string, kinds: DatasetKind[]): Promise<void>; // set is_active=false, tidak menghapus
  saveNewVersion(tx: Tx, input: {
    workspaceId: string;
    kind: DatasetKind;
    parameters: Record<string, unknown>;
    payload: Record<string, unknown>;
    sourceFileIds: string[];
    createdBy: string;
  }): Promise<DatasetRow>; // version = max+1; deactivate old kind; insert is_active=true; payload.versi/createdAt disinkronkan
  listActive(db: DbOrTx, workspaceId: string): Promise<DatasetRow[]>;
}

// lib/db/repositories/canvas.ts
export interface CanvasRepository {
  ensureForWorkspace(tx: Tx, workspaceId: string): Promise<CanvasRow>;
  replaceWidgets(tx: Tx, workspaceId: string, templateId: AnalysisTemplateId | null, widgets: CanvasWidgetSpec[]): Promise<void>;
  patchWidget(tx: Tx, workspaceId: string, widgetKey: string, patch: Partial<Pick<CanvasWidgetSpec, "type" | "judul" | "sumber">>): Promise<CanvasWidgetSpec>;
  listWidgets(db: DbOrTx, workspaceId: string): Promise<CanvasWidgetSpec[]>;
}

// lib/db/repositories/files.ts
export interface FileRepository {
  listSummaries(db: DbOrTx, workspaceId: string): Promise<UploadedFileSummary[]>;
  findBySha(db: DbOrTx, workspaceId: string, sha256: string): Promise<FileRow | null>;
  findById(db: DbOrTx, workspaceId: string, fileId: string): Promise<FileRow | null>;
  insert(tx: Tx, row: NewFileRow): Promise<FileRow>;
  saveMapping(tx: Tx, input: {
    workspaceId: string;
    fileId: string;
    mapping: Record<string, string>;
    confirmedBy: string;
    duplicateRowsRemoved: number;
    conflictRows: number;
    salesRows?: NewSalesRow[];
    incomeRows?: NewIncomeRow[];
    status: "terpetakan";
  }): Promise<void>;
  replaceSalesRows(tx: Tx, workspaceId: string, newFileId: string, rows: NewSalesRow[]): Promise<void>;
  replaceIncomeRows(tx: Tx, workspaceId: string, newFileId: string, rows: NewIncomeRow[]): Promise<void>;
}

// lib/db/repositories/actions.ts
export interface ActionRepository {
  createOpen(tx: Tx, input: NewPendingAction): Promise<{ action: PendingAction; existing: boolean }>;
  findById(tx: DbOrTx, workspaceId: string, actionId: string): Promise<PendingActionRow | null>;
  listByWorkspace(db: DbOrTx, workspaceId: string): Promise<PendingAction[]>;
  markStatus(tx: Tx, workspaceId: string, actionId: string, patch: {
    status: "diterapkan" | "ditolak" | "dibatalkan";
    finalParameters?: Record<string, string | number>;
    note?: string;
    appliedAt?: string;
  }): Promise<void>;
  cancelAllOpen(tx: Tx, workspaceId: string): Promise<number>; // status diusulkan -> dibatalkan (mapping penjualan)
}

// lib/db/repositories/approvals.ts
export interface ApprovalRepository {
  findByActionId(db: DbOrTx, actionId: string): Promise<ApprovalDecisionRow | null>;
  insert(tx: Tx, row: {
    workspaceId: string;
    actionId: string;
    decidedBy: string;
    decision: "setuju" | "ubah" | "tolak";
    finalParameters?: Record<string, string | number>;
    note?: string;
  }): Promise<ApprovalDecision>;
}

// lib/db/repositories/audit.ts
export interface AuditRepository {
  append(tx: Tx, entry: NewAuditLog): Promise<AuditLogEntry>; // INSERT saja
  listByWorkspace(db: DbOrTx, workspaceId: string): Promise<AuditLogEntry[]>;
  findUndoOf(db: DbOrTx, auditId: string): Promise<AuditLogEntry | null>;
}

// lib/db/repositories/drafts.ts
export interface DraftRepository {
  insert(tx: Tx, input: { workspaceId: string; target: string; content: string; sourceActionId?: string }): Promise<DraftRow>;
  archive(tx: Tx, workspaceId: string, draftId: string): Promise<void>;
}

// lib/db/repositories/threads.ts
export interface ThreadRepository {
  create(dbOrTx: DbOrTx, input: { workspaceId: string; title?: string }): Promise<ThreadRow>;
  listByWorkspace(dbOrTx: DbOrTx, workspaceId: string): Promise<ThreadRow[]>;
  getOwned(dbOrTx: DbOrTx, workspaceId: string, threadId: string): Promise<ThreadRow | null>;
  touch(dbOrTx: DbOrTx, threadId: string, patch?: { title?: string; status?: "active" | "archived" }): Promise<void>;
}

// lib/db/repositories/runs.ts
export interface RunRepository {
  start(tx: Tx, input: { workspaceId: string; threadId: string; userId: string; mode: "message" | "resume"; model: string | null }): Promise<AgentRunRow>; // unique violation -> RUN_IN_PROGRESS
  addUsage(tx: Tx, runId: string, delta: { tokensIn: number; tokensOut: number }): Promise<void>;
  finish(tx: Tx, runId: string, patch: { status: AgentRunStatus; errorCode?: string; errorMessage?: string }): Promise<void>;
}

// lib/db/repositories/traces.ts
export interface TraceRepository {
  insertRunning(tx: Tx, input: { workspaceId: string; threadId: string; runId: string; traceId: string; toolName: string; argsSummary: string }): Promise<void>;
  finish(tx: Tx, traceId: string, patch: { status: "ok" | "rejected" | "error"; durationMs: number; resultSummary?: string; errorMessage?: string }): Promise<void>;
}

// lib/db/repositories/answers.ts
export interface AnswerRepository {
  saveOnce(tx: Tx, input: { workspaceId: string; threadId: string; questionId: string; field: string; answer: unknown; answeredBy: string }): Promise<void>; // ON CONFLICT (thread_id, question_id) DO NOTHING
}

// lib/db/repositories/usage.ts & limits.ts → lihat 06
```

Semua method yang menerima `tx` **tidak** membuka transaksi sendiri. Service selalu yang memanggil `db.transaction`.

---

## 6. Pemetaan fungsi lama → service/transaksi baru

### 6.1 `getOrCreateWorkspace(workspaceId)` (`lib/analysis/store.ts`)

- **Dihapus** dari jalur request. Pengganti:
  - `resolveWorkspace(userId)` → baca `workspaces` milik user; dibuat saat provisioning akun (`provisionAccount`), bukan saat request pertama yang kebetulan menulis.
  - `loadWorkspaceData(dbOrTx, workspaceId)` untuk read model.

### 6.2 `seedDemoWorkspace(workspaceId)` / `muat_data_demo`

- **Service:** `seedDemoWorkspace({ workspaceId, actorId })` — satu transaksi:
  1. `lockWorkspace`; cek workspace kosong: tidak ada `files`, `sales_rows`, `income_rows`, `datasets`, `pending_actions`; bila tidak kosong → `409 WORKSPACE_NOT_EMPTY`.
  2. Tulis `products` (Kaos Polos, Topi, Tote Bag, Tumbler), `fee_rules` default, `sales_rows` (dengan 1 duplikat sengaja: `INV-001` kedua ditandai `is_duplicate=true, excluded=true`), `income_rows` (3 baris) dari data sintetis.
  3. Jalankan engine di memori (estimasi, rekonsiliasi, strategi, eksekutif) → simpan 4 dataset versi 1 (aktif).
  4. `seedDefaultSuggestedActions` (idempoten) via partial unique index.
  5. `replaceWidgets` template `ringkasan_eksekutif` + `canvases.template_id`.
  6. Commit.
- `seed_demo` HTTP dan tool `muat_data_demo` memanggil service yang sama. Generate ID via DB default (tidak perlu menyebut ID di fixture; urutan deterministik dari `source_row_index`).

### 6.3 `getWorkspaceGuardContext(workspaceId)`

- **Service baca:** `getGuardContext(workspaceId)` menghitung `hppKosong` (query baris aktif + products), `adaEstimasi` (dataset aktif `estimasi`), `decisionFor(actionId)` (query `approval_decisions`); file existence dicek di `periksaTool` via `fileRepo.findById` yang sudah dimuat ke konteks. Tidak menulis.

### 6.4 `createPendingAction(ws, input)` & `seedDefaultSuggestedActions(ws)`

- **Service:** `createPendingAction({ workspaceId, threadId?, actorId, ...input })` — transaksi pendek:
  1. Lock workspace (untuk panggilan dari seed/recompute yang sudah di dalam tx, gunakan `tx` yang sama).
  2. `INSERT ... ON CONFLICT (workspace_id, kind, target) WHERE status='diusulkan' DO NOTHING RETURNING *`; bila kosong → SELECT existing (idempoten).
  3. Tidak menulis audit (sesuai perilaku lama).
- `seedDefaultSuggestedActions({ tx, workspaceId })`: membaca 3 dataset aktif (`rekonsiliasi`, `strategiHarga`), memanggil `createOpen` di tx yang sama. Karena unique index, aman dipanggil berulang.
- Map key parameter: `persen_potongan`, `harga_baru`, `ringkasan`, `selisih_rp` — sama seperti sekarang (JSONB camelCase/snake_case payload dipertahankan).

### 6.5 `decidePendingAction(ws, actionId, decision, parameterFinal, catatan)`

- **Service:** `decidePendingAction({ workspaceId, actionId, actorId, decision, parameterFinal, catatan })` — satu transaksi:
  1. Lock workspace; muat aksi `FOR UPDATE` by `(workspace_id, id)` → 404 `ACTION_NOT_FOUND` bila tidak ada.
  2. Cek `approval_decisions` by `action_id`:
     - sudah ada & keputusan + parameter final identik → kembalikan `{ ok:true, already_decided:true, action, audit: null }` (idempoten; tidak menerapkan efek/audit lagi);
     - sudah ada tapi berbeda → `{ ok:false, code:"ACTION_ALREADY_DECIDED" }`;
     - belum ada tapi status ≠ `diusulkan` → `ACTION_ALREADY_DECIDED` (inconsistent state).
  3. Validasi parameter sesuai `kind` (sama seperti kode sekarang):
     - `perbarui_tarif_potongan`: `persen_potongan`/`persenPotongan` 0–80;
     - `usulkan_harga_baru`: `harga_baru`/`hargaJual` > 0; produk target ada;
     - `buat_draf_komplain`: konten draf dari `ringkasan` atau template alasan.
  4. Efek bisnis + snapshot before/after:
     - tarif: `feeRuleRepo.updatePercent(..., nextRate)`; `undo_snapshot = {kind:"fee_rule", target: kanal, previousValue:{persenPotongan: old}}`; audit `actor:"sistem"`, `action:"Terapkan perbarui_tarif_potongan (decision)"`.
     - harga: `productRepo.updatePrice` (set `previous_price = sale_price`, `sale_price = round(next)`); snapshot & audit.
     - draf: `draftRepo.insert` (`source_action_id = action.id`); snapshot & audit.
     - tolak: tidak ada efek bisnis; insert approval + update aksi `ditolak` + audit `actor:"user"`, `action:"Tolak usulan <kind>"`, `before_value {status:"diusulkan"}`, `after_value {status:"ditolak", catatan}`.
  5. `approvals.insert` (action_id unik), `approvals` berisi `workspace_id`, `decided_by=actorId`, `decision`, `final_parameters`, `note`.
  6. `actions.markStatus` (`diterapkan`/`ditolak`, `final_parameters`, `note`, `applied_at` untuk non-tolak).
  7. Untuk non-tolak: recompute dataset dalam tx yang sama (`recomputeAllInTx`): estimasi → rekonsiliasi (bila ada income) → strategi → eksekutif; simpan versi baru; `seedDefaultSuggestedActions` (idempoten). Untuk `tolak`: tidak recompute.
  8. Commit; kembalikan action, audit, dataset terbaru.
- **Pemanggil:** HTTP `decide_action` (petakan `409 ACTION_ALREADY_DECIDED`), tool `terapkan_perubahan` setelah resume (idempoten; lihat 07).
- **Kenapa recompute di sini:** keputusan tarif/harga mengubah angka; pipeline lama juga memanggil `recomputeAndResolve` setelah `decide_action` non-tolak. Menyatukannya dalam transaksi menjamin snapshot HTTP langsung konsisten dan tidak ada dataset basi bila request terputus.

### 6.6 `undoAuditEntry(ws, auditId)`

- **Service:** `undoAuditEntry({ workspaceId, auditId, actorId })` — satu transaksi:
  1. Lock workspace; ambil baris `audit_logs` by `(workspace_id, id)` → 404 `AUDIT_NOT_FOUND`.
  2. `undo_snapshot` null → `AUDIT_NOT_UNDOABLE`. `auditRepo.findUndoOf(auditId)` ada → `AUDIT_ALREADY_UNDONE`.
  3. Terapkan pembalikan sesuai `undo_snapshot.kind` (sama seperti kode sekarang):
     - `fee_rule`: `restorePercent(previousValue.persenPotongan)`; before = fee sekarang, after = prev.
     - `product_price`: cari produk by nama/target; restore `sale_price = previousValue.hargaJual` (perilaku lama: `previous_price` tidak diubah); before/after.
     - `draft`: set `archived=true`; before `{draftId, archived:false}`, after `{draftId, archived:true}`.
  4. Insert baris audit baru (actor `"user"`, actor_id, `action:"Undo: <aksi asal>"`, `target`, `before_value`, `after_value`, `ref_action_id`, `undo_of_audit_id = auditId`, `undo_snapshot = null`). **Tidak** meng-update baris asal (`undoneAt` di DTO = `created_at` baris undo).
  5. Bila `ref_action_id` ada dan aksi berstatus `diterapkan` → `actions.markStatus(..., {status:"dibatalkan"})`. `approval_decisions` tetap (tidak dihapus/diubah).
  6. Recompute dataset untuk undo `fee_rule`/`product_price` (transaksi yang sama); untuk `draft` tidak perlu.
  7. Commit; kembalikan `{ undoLog, recomputed }`.
- **Catatan:** undo hanya sekali per entri audit (dijaga unique `undo_of_audit_id`); mencoba meng-undo baris undo → `AUDIT_NOT_UNDOABLE`.

### 6.7 `saveProductHpp(ws, items)`

- **Service:** `saveProductHpp({ workspaceId, actorId, items })` — satu transaksi:
  1. Lock workspace.
  2. Untuk tiap item valid: produk ada → update `hpp = round`; belum ada → insert (`hpp`, `sale_price = hargaSatuan baris aktif pertama produk itu`, fallback `hpp`); append audit `"Simpan HPP produk"` before/after (`hpp` lama/baru, actor `"user"`).
  3. Hitung `hppMasihKosong` (dari baris aktif + products).
  4. Commit. Tidak mengubah/menonaktifkan dataset (perilaku lama; agen memanggil `hitung_estimasi_laba` berikutnya).

### 6.8 `applyTemplateToWorkspace(ws, templateId, targetMarginPersen)`

- **Service:** `applyTemplate({ workspaceId, actorId, templateId, targetMarginPersen = 15 })` — satu transaksi:
  1. Lock workspace; hidrasi DTO.
  2. Jalankan analisis yang diperlukan **seperti kode sekarang**:
     - bila belum ada dataset `estimasi` aktif dan `salesRows.length > 0` → `runHitungEstimasiLaba`;
     - bila belum ada `rekonsiliasi` aktif dan `estimasi` ada dan `incomeRows.length > 0` → `runCocokkanIncome`;
     - bila `products.size > 0` → `runStrategiHarga` (selalu versi baru);
     - bila `estimasi` ada → `runRingkasanEksekutif` (selalu versi baru).
  3. Untuk tiap dataset yang dihasilkan (versi naik dari `max(version)+1` dataset mana pun, bukan hanya aktif): `datasets.saveNewVersion` (menonaktifkan yang lama).
  4. `seedDefaultSuggestedActions(tx)` (idempoten; memakai dataset yang baru disimpan).
  5. `canvas.replaceWidgets(tx, templateId, def.widgets)` (widget_key = id template; replace total).
  6. Commit; kembalikan definisi template.

### 6.9 `recomputeAndResolve` (dipakai route workspace)

- **Service:** `recomputeAllInTx(tx, workspaceId, actorId)`:
  - hanya bila `salesRows.length > 0`: `runHitungEstimasiLaba`; bila `incomeRows.length > 0` → `runCocokkanIncome`; `runStrategiHarga(15)`; `runRingkasanEksekutif`;
  - tiap hasil → `datasets.saveNewVersion`;
  - tidak menyentuh kanvas/usulan.
- Setelah commit, response HTTP memuat snapshot hasil hidrasi baru.

### 6.10 `applyColumnMapping(ws, fileId, mapping, konfirmasiPengguna)`

Lihat rinci di [08-KONTRAK-FILE-STORAGE-DAN-PARSING.md](./08-KONTRAK-FILE-STORAGE-DAN-PARSING.md). Ringkas:
- Parser/transformasi (fungsi lama) dipertahankan; sumber baris = bytes Storage yang di-download + diverifikasi sha256; error validasi mapping/ambiguous diselesaikan **sebelum** transaksi tulis.
- Satu transaksi: lock workspace → validasi file status & mapping → `delete from sales_rows/income_rows where workspace_id` (mengganti seluruh baris jenis terkait, sesuai perilaku lama `ws.salesRows = nextSales` / `ws.incomeRows = ...`) → insert baris baru dengan `file_id` aktif → `products.upsertFromSalesRows` (penjualan) → `datasets.deactivateActive` (penjualan: semua kind; income: `rekonsiliasi` + `ringkasan_eksekutif`) → `actions.cancelAllOpen` (khusus penjualan) → `files.saveMapping` + `file_mappings` upsert → commit.

**Perbedaan yang disengaja dari kode lama:**
- `approval_decisions` dan `audit_logs` **tidak dihapus** saat mapping ulang; hanya usulan terbuka yang dibatalkan (`dibatalkan`) pada mapping penjualan.
- Dataset lama dinonaktifkan (bukan dihapus) agar audit/reproduksi tetap ada.
- Baris qty ≤ 0 atau angka tidak valid → error validasi baris (bukan disimpan).
- `ws.files` historis dipertahankan; file baru tidak menghapus metadata file lama.

### 6.11 Tool kanvas (`buat_kanvas`, `ubah_widget`) & tool baca (`baca_file`)

| Tool | Service |
|---|---|
| `buat_kanvas(template_id)` | `applyTemplate` (di atas) |
| `buat_kanvas(widgets)` | `canvasService.replaceCustom({workspaceId, actorId, widgets})` — validasi `CANVAS_SECTIONS`, `WIDGET_TYPES`, `SUMBER_VALID`; transaksi lock workspace + replace widget; `template_id` dipertahankan atau `null`? Kontrak: `template_id` dipertahankan bila sebelumnya ada; mode custom hanya mengganti widget. `widget_key = id ?? w_custom_<n>` |
| `ubah_widget` | `canvasService.patchWidget(tx, ...)` — lock workspace, validasi tipe/sumber, update kolom `title`/`type`/`source_key` (tidak menyimpan angka) |
| `baca_file` | `loadWorkspaceData` / service baca file & `detectAmbiguousColumns`; tanpa tulis |

### 6.12 `analisis_bisnis` & tool hitung

| Tool | Efek DB |
|---|---|
| `hitung_estimasi_laba` | tx: lock → hidrasi → `runHitungEstimasiLaba` → `saveNewVersion(estimasi)` → commit |
| `cocokkan_income` | tx: lock → hidrasi → `runCocokkanIncome` → `saveNewVersion(rekonsiliasi)` → commit |
| `verifikasi_hasil` | read-only; tidak menulis |
| `analisis_bisnis` | tx: lock → hidrasi → estimasi; rekonsiliasi (bila ada income); strategi; eksekutif → simpan semua versi baru → `seedDefaultSuggestedActions` → `applyTemplate` (lanjut di tx yang sama; hati-hati: `applyTemplate` menjalankan engine lagi dan menaikkan versi dua kali bila dipanggil terpisah — service harus punya opsi `reuseComputedDatasets` agar dalam satu panggilan hanya satu versi baru per jenis). Commit |

**Catatan implementasi penting:** `applyTemplate` saat ini selalu menjalankan ulang `runStrategiHarga` & `runRingkasanEksekutif`. Bila `analisis_bisnis` sudah menghitungnya, panggil `applyTemplate` dengan mode `skipRecomputeIfPresent` (atau gabungkan langkah) agar satu aksi HTTP/tool hanya menaikkan versi masing-masing dataset satu kali. Perilaku itu yang menjadi kontrak; test memverifikasi `version` naik 1 per tool call.

### 6.13 `seedDefaultSuggestedActions` & `applyTemplate` interplay

`applyTemplate` memanggil `seedDefaultSuggestedActions` setelah dataset tersimpan. Karena `createOpen` idempoten dengan partial unique, memanggilnya lagi di `decide`/`analisis_bisnis` tidak menggandakan usulan. Usulan yang sudah `ditolak`/`diterapkan`/`dibatalkan` tidak menghalangi pembuatan usulan baru untuk `(kind, target)` yang sama.

---

## 7. Kontrak idempotensi & double-submit

| Aksi | Mechanism | Hasil kedua |
|---|---|---|
| `decide_action` (HTTP `/api/workspace`) | lock workspace + cek `approval_decisions` | jika parameter identik → `200` snapshot terbaru? **Kontrak HTTP:** panggilan kedua mengembalikan `409 ACTION_ALREADY_DECIDED` (UI menampilkan "sudah diputuskan" lalu refresh snapshot). Service tetap idempoten di level data (tidak menerapkan efek lagi) |
| `terapkan_perubahan` resume setelah aksi sudah diputuskan | service `decidePendingAction` idempoten | `ok:true, already_decided:true`; tool tidak menerapkan ulang; agen melanjutkan dan memberi tahu pengguna |
| Resume ganda / paralel | `agent_runs_one_running_per_thread` + cek status interrupted | satu jalan; lainnya `409 RUN_IN_PROGRESS` atau `409 THREAD_NOT_INTERRUPTED` setelah selesai |
| Undo ganda | `undo_of_audit_id UNIQUE` | `409 AUDIT_ALREADY_UNDONE` |
| Usulan duplikat | partial unique `(workspace_id, kind, target) WHERE status='diusulkan'` | mengembalikan usulan existing |
| Dataset aktif ganda | partial unique + lock workspace | tidak mungkin; save berikutnya menonaktifkan yang lama |
| Upload ganda | unique `(workspace_id, sha256)` + kompensasi Storage | `409 FILE_DUPLICATE`; objek duplikat dihapus |
| Apply template paralel | lock workspace | serial; versi dataset naik berurutan |

---

## 8. Yang dihapus/dipertahankan dari kode lama

**Dihapus dari jalur produksi:**
- `globalThis.__athenaWorkspaceStore`, `workspaceStore`, `getOrCreateWorkspace` (dari route/tools; boleh dihapus total setelah test migrasi selesai).
- Mutasi langsung `ws.*` di route/tools (`ws.canvasWidgets = ...`, `ws.pendingActions.unshift`, dll.).
- `seedDemoWorkspace` versi lama yang menimpa data tanpa cek kosong.

**Dipertahankan (dengan penyesuaian):**
- `lib/analysis/engine.ts` — rumus & `decimal.js` tidak berubah; hanya tipe input DTO yang sama.
- `lib/analysis/templates.ts` — `SUMBER_VALID`, `ANALYSIS_TEMPLATES`, `resolveCanvas`; `applyTemplateToWorkspace` dipecah menjadi service (engine invocation) + persist.
- `lib/analysis/files.ts` — parser, `parseIndonesianNumber`, `maskSampleValue`, `detectAmbiguousColumns`, transformasi mapping; `ingestUploadedFile`/`applyColumnMapping` menjadi service yang memanggil helper transformasi.
- `lib/agent/tools.ts` — 14 tool & guard; handler tulis memanggil service; argumen & nama tool tidak berubah.
- `lib/agent/trace.ts` — tipe event + tambahan `usage_updated` & `run_completed` baru.
- `lib/agent/graph.ts` — struktur StateGraph/agent/tools; `MemorySaver` diganti `PostgresSaver`; node agent memakai reserve/reconcile kuota; konteks run diteruskan.

---

## 9. Contoh alur transaksi approval (end-to-end)

```text
POST /api/workspace { action:"decide_action", actionId, decision:"ubah", parameterFinal:{harga_baru:89000} }
  → requireUser → resolveWorkspace → cek is_active
  → db.transaction:
      lockWorkspace(workspaceId, userId)
      action = actions.findByIdForUpdate(workspaceId, actionId)        // FOR UPDATE
      existing = approvals.findByActionId(actionId)
      // belum ada:
      validate parameter (harga baru > 0, produk ada)
      oldPrice = productRepo.updatePrice(tx, workspaceId, productId, "89000.00")
      approvals.insert(tx, { actionId, decidedBy: userId, decision:"ubah", finalParameters:{harga_baru:89000} })
      actions.markStatus(tx, workspaceId, actionId, { status:"diterapkan", finalParameters, appliedAt })
      auditRepo.append(tx, { actor:"sistem", actorId, action:"Terapkan usulkan_harga_baru (ubah)", target, before_value:{hargaJual: old}, after_value:{hargaJual: 89000}, ref_action_id: actionId, undo_snapshot:{kind:"product_price", target, previousValue:{hargaJual: old}} })
      recomputeAllInTx(tx, workspaceId, userId)   // simpan versi dataset baru
      seedDefaultSuggestedActions(tx, workspaceId)
  → commit
  → loadWorkspaceSnapshot(workspaceId) → resolveCanvas → 200
```
