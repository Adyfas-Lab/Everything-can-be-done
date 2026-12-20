# API CONTRACT — Athena

| Field | Isi |
|---|---|
| Status | Campuran: endpoint aktual sudah berjalan; bentuk snapshot/aksi kanvas multi-frame adalah **target** |
| Kode acuan | `main/app/api/**`, `main/app/admin/**/actions.ts`, `main/lib/api-error.ts`, `main/lib/agent/trace.ts`, `main/lib/sse.ts`, `main/lib/agent/resume.ts`, `main/lib/quota/index.ts` |
| Dokumen terkait | `AGENT-TOOL-UI-CONTRACT.md`, `COMPONENT-CATALOG.md`, `DATA-MODEL.md`, `QUOTA-LIMITS.md`, `SECURITY.md`, `USER-MANAGEMENT.md` |

> **Cara baca:** "Sekarang" menggambarkan handler di `main/` saat dokumen ini ditulis. "Target" adalah perubahan yang wajib dilakukan implementer untuk multi-frame/komponen. Field yang dihapus/ditambah ditandai eksplisit.

---

## 1. Konvensi Umum

### 1.1 Autentikasi
- Semua endpoint (kecuali health) memerlukan sesi Supabase Auth (`requireUser()`). Tanpa sesi → `401 UNAUTHENTICATED`.
- Mutasi (POST) memanggil `checkSameOrigin(request)`. Jika header `Origin` ada dan tidak sama dengan origin request → `403 FORBIDDEN`. Jika header tidak ada (non-browser/test) diizinkan saat ini.
- `workspaceId` opsional di body/query; jika dikirim dan bukan milik user → `404 WORKSPACE_NOT_FOUND`.

### 1.2 Envelope Error

```json
{
  "error": "Pesan untuk pengguna",
  "code": "KODE_ERROR",
  "details": { "...": "opsional, mis. flatten Zod" }
}
```

`code` adalah `ApiErrorCode` (lihat bagian 9). Status HTTP ada pada respons.

### 1.3 Batas Ukuran
- `POST /api/workspace`: body JSON maks **64 KB** → `413` dengan kode `VALIDATION_ERROR` (prefix pesan "Ukuran payload melebihi batas maksimum 64 KB.").
- `POST /api/files`: file maks **5 MB** (`FILE_TOO_LARGE`, 413), baris maks **5.000** (`FILE_TOO_MANY_ROWS`, 400).
- Pesan/catatan: `catatan` approval maks 500 karakter; `reason` admin maks 300.

### 1.4 Cache & Next.js 16
- Route handler tidak boleh mengekspor `runtime`/`dynamic` (`cacheComponents: true`).
- ID acak/waktu tidak boleh dipakai pada render awal server component (gunakan client/ref/effect).

### 1.5 Tipe Snapshot Kanvas (Target)

Semua endpoint/event yang mengembalikan kanvas memakai satu bentuk:

```json
{
  "canvases": [
    {
      "id": "uuid",
      "nama": "Simulasi Harga",
      "deskripsi": "Input target margin",
      "urutan": 0,
      "created_at": "iso",
      "updated_at": "iso"
    }
  ],
  "components": [
    {
      "id": "uuid",
      "canvas_id": "uuid",
      "workspace_id": "uuid",
      "component_type": "metric_card",
      "title": "Estimasi Laba",
      "source_key": "estimasi.total",
      "props": {},
      "input_value": null,
      "urutan": 0,
      "ukuran": "sepertiga",
      "layout": {
        "desktop": { "columnSpan": 4, "rowSpan": 1 },
        "tablet": { "columnSpan": 4, "rowSpan": 1 },
        "mobile": { "columnSpan": 1, "rowSpan": 1 }
      },
      "data": { "nilai": 123, "label": "…", "satuan": "rupiah" },
      "port_values": {},
      "read_only": false,
      "linked_from": null,
      "status": "ready",
      "error": null,
      "created_at": "iso",
      "updated_at": "iso"
    }
  ],
  "links": [
    {
      "id": "uuid",
      "source_component_id": "uuid",
      "source_port": "value",
      "target_component_id": "uuid",
      "target_port": "value",
      "source_canvas_id": "uuid",
      "target_canvas_id": "uuid",
      "created_at": "iso"
    }
  ]
}
```

- `status`: `"ready" | "empty" | "error"`.
- `linked_from`: `{ link_id, component_id, port } | null`.
- Komponen terurut per frame menurut `urutan`; frame berurut menurut `urutan`.
- Bentuk lama (`activeTemplateId`, `templates`, `canvas`) **dihapus** dari snapshot target.
- Detail arti tiap `data` per tipe ada di `COMPONENT-CATALOG.md`; aturan resolver di `AGENT-TOOL-UI-CONTRACT.md` §8.

---

## 2. `GET /api/workspace`

Snapshot lengkap workspace milik user.

- Query: `workspaceId?` (validasi kepemilikan).
- Auth: wajib. Akun nonaktif **tetap boleh** GET (untuk menampilkan status), target mempertahankan ini.

### Sekarang
```json
{
  "workspaceId": "uuid",
  "activeTemplateId": "ringkasan_eksekutif",
  "templates": [{ "id": "…", "nama": "…", "deskripsi": "…", "fokus": "…" }],
  "feeRule": { "kanal": "…", "persenPotongan": 8, "biayaTetap": 0, "updatedAt": "iso" },
  "files": [ /* UploadedFileSummary */ ],
  "canvas": [ /* ResolvedCanvasWidget[] */ ],
  "pendingActions": [ /* PendingAction[] */ ],
  "auditLogs": [ /* AuditLogEntry[] */ ],
  "selfCheck": null
}
```

### Target
```json
{
  "workspaceId": "uuid",
  "canvases": [ /* … */ ],
  "components": [ /* ResolvedCanvasComponent[] */ ],
  "links": [ /* CanvasLink[] */ ],
  "feeRule": { "kanal": "…", "persenPotongan": 8, "biayaTetap": 0, "updatedAt": "iso" },
  "files": [ /* UploadedFileSummary[] */ ],
  "pendingActions": [ /* PendingAction[] */ ],
  "auditLogs": [ /* AuditLogEntry[] */ ],
  "selfCheck": null
}
```
- Workspace baru tanpa frame → `canvases: []`, `components: []`, `links: []`.
- `activeTemplateId`, `templates`, `canvas` dihapus.
- `selfCheck`: hasil `runVerifikasiHasil` (rekonsiliasi bila ada, else estimasi) atau `null`.

---

## 3. `POST /api/workspace`

Aksi mutasi non-agent. Body JSON dengan discriminator `action`.

### 3.1 Aksi Sekarang vs Target

| `action` | Status | Payload | Efek |
|---|---|---|---|
| `seed_demo` | Sekarang & target (opsional dipertahankan) | `{ workspaceId?, action: "seed_demo" }` | Seed data demo bila workspace kosong |
| `apply_template` | **Dihapus di target** | `{ templateId, targetMarginPersen? }` | — |
| `decide_action` | Sekarang & target | `{ workspaceId?, action, actionId, decision, parameterFinal?, catatan? }` | Simpan keputusan approval & terapkan perubahan bila setuju/ubah |
| `undo_audit` | Sekarang & target | `{ workspaceId?, action, auditId }` | Batalkan audit yang punya `undoSnapshot` |
| `save_layout` | **Target baru** | `{ workspaceId?, action, canvasId, order: string[] }` | Simpan urutan manual komponen dalam satu frame |
| `set_input_value` | **Target baru** | `{ workspaceId?, action, componentId, value }` | Simpan nilai input pengguna ke `input_value` |

Semua aksi POST menolak akun nonaktif dengan `403 ACCOUNT_INACTIVE`.

### 3.2 `seed_demo`
- Response `200`: snapshot workspace terbaru (bentuk target).
- Seed hanya bila workspace kosong (`WORKSPACE_NOT_EMPTY` bila sudah ada data? — perilaku aktual mengembalikan `ok/…`; lihat `seedDemoWorkspaceDb`). Tidak membuat frame/komponen; hanya data bisnis + dataset.

### 3.3 `decide_action`
```json
{
  "action": "decide_action",
  "workspaceId": "uuid-optional",
  "actionId": "uuid",
  "decision": "setuju | ubah | tolak",
  "parameterFinal": { "harga_baru": 65000 },
  "catatan": "Naik bertahap"
}
```
- `decision` enum; `parameterFinal` opsional map string→(string|number); `catatan` opsional (maks 500 di service approval; lihat validasi aktual).
- Response `200`: snapshot workspace terbaru setelah keputusan.
- Error: `VALIDATION_ERROR` 400, `ACTION_NOT_FOUND` 404, `ACTION_ALREADY_DECIDED` 409 (cek kode aktual di approver service), `ACCOUNT_INACTIVE` 403.

### 3.4 `undo_audit`
```json
{ "action": "undo_audit", "auditId": "uuid" }
```
- Response `200`: snapshot workspace terbaru.
- Error: `AUDIT_NOT_FOUND` 404, `AUDIT_NOT_UNDOABLE` 409, `AUDIT_ALREADY_UNDONE` 409.

### 3.5 `save_layout` (Target)
```json
{
  "action": "save_layout",
  "canvasId": "uuid-frame",
  "order": ["uuid-k1", "uuid-k2", "uuid-k3"]
}
```
Aturan:
1. `order` wajib array UUID; harus **tepat** berisi seluruh komponen milik `canvasId` (tanpa duplikat, tanpa komponen frame lain, tanpa yang hilang).
2. Transaksi: lock workspace/kanvas; normalisasi ulang `urutan` komponen dalam frame menjadi `0..n-1` sesuai `order`.
3. Hanya mengubah urutan/`position`; tidak mengubah `source_key`, `props`, `input_value`, atau `link`.
4. `updated_at` komponen/frame diperbarui.
5. Response `200`: snapshot workspace terbaru (bentuk target).
6. Error: `VALIDATION_ERROR` 400 (order tidak lengkap/duplikat/komponen frame lain), `CANVAS_NOT_FOUND` 404 (atau `WORKSPACE_NOT_FOUND` bila tidak dimiliki), `ACCOUNT_INACTIVE` 403, `DB_UNAVAILABLE` 503.
7. Undo/redo sepenuhnya di klien (tidak ada endpoint undo layout di v1); bila klien mengirim `save_layout`, ia mengirim urutan hasil undo.

### 3.6 `set_input_value` (Target)
```json
{ "action": "set_input_value", "componentId": "uuid-input", "value": 25 }
```
Aturan:
1. `componentId` harus komponen di workspace dan `component_type === "input_field"`; selain itu `VALIDATION_ERROR` 400 (atau `COMPONENT_NOT_FOUND` 404).
2. Komponen target **read-only** (`read_only=true` karena menerima link masuk) → `409 COMPONENT_READONLY`.
3. Validasi terhadap `props.input_type`:
   - `number`: `value` harus JSON number finite; jika `min`/`max` ada, harus dalam rentang; `value = null` mengizinkan kosong.
   - `text`: string (trim) atau `null`; panjang 0–500 (target; selaras dengan catalog).
   - `select`: harus string yang ada di `props.options`, atau `null`.
   - Tipe salah/opsi tidak dikenal → `400 VALIDATION_ERROR` dengan `details`.
4. Simpan ke `canvas_components.input_value` (bukan `props`). Nilai sumber input user, bukan angka LLM.
5. Link yang ada tetap; snapshot di-resolve ulang sehingga target link menerima nilai baru secara deterministik.
6. Response `200`: snapshot workspace terbaru (bentuk target).
7. Error: `VALIDATION_ERROR` 400, `COMPONENT_READONLY` 409, `COMPONENT_NOT_FOUND` 404, `ACCOUNT_INACTIVE` 403.

### 3.7 Bentuk Respons Semua Aksi
- Response sukses `200`: snapshot workspace **terbaru** dengan bentuk target `{ workspaceId, canvases, components, links, feeRule, files, pendingActions, auditLogs, selfCheck }` (sama dengan `GET /api/workspace`).
- `/api/workspace` **tidak** mengembalikan `ResolvedCanvasWidget[]` model lama.

---

## 4. `POST /api/agent` (JSON Sinkron)

### 4.1 Request
Sama seperti stream:
- Pesan baru: `{ message: string (non-kosong), threadId?: uuid, workspaceId?: string }`
- Resume: `{ threadId: uuid, resume: ResumePayload, workspaceId?: string }`

`ResumePayload` (lihat `lib/agent/resume.ts`):
```json
{ "kind": "question", "question_id": "q_hpp_topi", "answer": 45000 }
{ "kind": "approval", "action_id": "uuid", "decision": "setuju | ubah | tolak", "parameter_final": { "harga_baru": 65000 }, "catatan": "maks 500" }
```
- `question.answer`: string | number | boolean | string[].
- `approval.parameter_final`: map string → string | number.
- `normalizeResumePayload` mencocokkan `resume.question_id` dengan interrupt tertunda; `question_id` opsional (jika dikirim harus cocok). Untuk approval, `action_id` harus ada di workspace (`ACTION_NOT_FOUND` 404).
- `threadId` harus milik workspace (`THREAD_NOT_FOUND` 404). Tanpa `threadId` pada pesan baru → thread dibuat.
- Jika thread sedang running → `RUN_IN_PROGRESS` 409 (unique partial index `agent_runs`).
- Thread tanpa interrupt → `THREAD_NOT_INTERRUPTED` 409.

### 4.2 Response
Sekarang `AgentRunResult`:
```json
{
  "threadId": "uuid",
  "workspaceId": "uuid",
  "mode": "llm | mock",
  "reply": "teks bersih",
  "plan": [{ "id": "t1", "judul": "…", "status": "done" }],
  "traces": [{ "traceId": "tr_…", "tool": "…", "argsRingkas": "…", "status": "ok", "durasiMs": 12, "ringkasan": "…", "startedAt": "iso" }],
  "usage": { "input_tokens": 0, "output_tokens": 0, "total_tokens": 0 },
  "interrupted": false,
  "interrupts": [],
  "activeTemplateId": "ringkasan_eksekutif",
  "canvas": [],
  "pendingActions": [],
  "auditLogs": []
}
```
Target: hapus `activeTemplateId`; ganti `canvas` dengan `canvases`, `components`, `links` (snapshot ter-resolve). `interrupted: true` + `interrupts` berisi payload question/approval bila graph berhenti.

Error: envelope JSON + kode (termasuk `UNAUTHENTICATED`, `ACCOUNT_INACTIVE`, `DAILY_RUN_LIMIT`, `THREAD_NOT_FOUND`, `THREAD_NOT_INTERRUPTED`, `VALIDATION_ERROR`, `DB_UNAVAILABLE`).

---

## 5. `POST /api/agent/stream` (SSE)

### 5.1 Request
Body JSON identik dengan `POST /api/agent` (`InvokeSchema | ResumeSchema`).

Urutan server sebelum stream:
1. `checkSameOrigin` → error JSON bila gagal.
2. Parse JSON + Zod → `INVALID_JSON` 400 / `VALIDATION_ERROR` 400.
3. `requireUser` + `resolveAccountContext`.
4. Validasi thread & (untuk resume) normalisasi interrupt → `THREAD_NOT_FOUND` / `ACTION_NOT_FOUND` / `THREAD_NOT_INTERRUPTED` / `VALIDATION_ERROR`.
5. `preFlightCheckAndIncrementRun` → `ACCOUNT_INACTIVE` 403 / `DAILY_RUN_LIMIT` 429 / `DAILY_TOKEN_LIMIT` 429 / `MONTHLY_TOKEN_LIMIT` 429 / `DB_UNAVAILABLE` 503.
6. `startAgentRun` → `RUN_IN_PROGRESS` 409 bila thread sedang run.
7. Buka stream dengan header:
```
Content-Type: text/event-stream; charset=utf-8
Cache-Control: no-cache, no-transform
Connection: keep-alive
X-Accel-Buffering: no
```
Error pada langkah 1–6 dikembalikan sebagai **HTTP JSON error** (bukan SSE).

### 5.2 Format Frame
```
event: <nama>
data: <JSON satu baris>

```

### 5.3 Daftar Event

| Event | Data | Kapan | Status |
|---|---|---|---|
| `run_started` | `{ run_id, thread_id, mode: "llm"\|"mock", model? }` | Awal stream | Sekarang & target |
| `plan_updated` | `{ steps: PlanTask[] }` | Setelah `perbarui_rencana` sukses | Sekarang & target |
| `tool_started` | `{ trace_id, tool, args_ringkas, started_at }` | Sebelum tool dijalankan | Sekarang & target |
| `tool_finished` | `{ trace_id, tool, status: "ok"\|"rejected"\|"error", durasi_ms, ringkasan }` | Setelah tool selesai/ditolak/gagal/interrupt | Sekarang & target |
| `canvas_updated` | **Target:** `{ canvases, components, links }` (snapshot ter-resolve). **Sekarang:** `{ active_template_id, widget_ids, canvas }` | Setelah tool pengubah kanvas sukses | **Berubah** |
| `usage_updated` | `{ run_id, call: UsageTokens, run_total: UsageTokens, quota: QuotaSnapshot\|null }` | Setelah panggilan model (reservasi terekonsiliasi) | Sekarang & target |
| `message_delta` | `{ teks: string }` | Saat jawaban agen dikirim (saat ini satu event utuh) | Sekarang & target |
| `input_required` | payload interrupt question: `{ type: "question", question_id, pertanyaan, pilihan?, field, alasan }` | Run berhenti menunggu jawaban | Sekarang & target |
| `approval_required` | payload interrupt approval: `{ type: "approval", action_id, jenis, target, preview, parameter, alasan }` | Run berhenti menunggu persetujuan | Sekarang & target |
| `run_completed` | **Target:** `{ run_id, status, mode, thread_id, traces, usage, error_code? }`. **Sekarang:** ada `active_template_id` | Akhir stream | **Berubah** (hapus `active_template_id`) |
| `error` | `{ kode, pesan }` | Error setelah stream terbuka | Sekarang & target |

Detail nilai:

- `status` pada `run_completed`: `"completed" | "interrupted" | "failed"`. Bila error di tengah stream, `run_completed` dikirim dengan `status: "failed"` dan `error_code`.
- `message_delta` dikirim setelah agen selesai (bukan token-per-token saat ini) dan sebelum `run_completed`; klien mengakumulasi teks.
- `canvas_updated` hanya untuk tool yang **benar-benar mengubah kanvas** (daftar `CANVAS_MUTATING_TOOLS`): target memuat `buat_kanvas`, `tambah_komponen`, `ubah_komponen`, `hapus_komponen`, `pindah_komponen`, `hubungkan_kanvas`, `putus_hubungan`; `jalankan_analisis` tidak memicu `canvas_updated`.
- Urutan umum: `run_started` → (`plan_updated`/`tool_started`/`tool_finished`/`canvas_updated`/`usage_updated`)* → `message_delta` → (`input_required`|`approval_required`)? → `run_completed`.
- Klien wajib mengabaikan event tak dikenal tanpa crash.

### 5.4 Contoh (Target Multi-Frame)
```
event: run_started
data: {"run_id":"…","thread_id":"…","mode":"llm","model":"deepseek-chat"}

event: tool_started
data: {"trace_id":"tr_ab12cd34","tool":"buat_kanvas","args_ringkas":"nama=Simulasi Harga","started_at":"…"}

event: tool_finished
data: {"trace_id":"tr_ab12cd34","tool":"buat_kanvas","status":"ok","durasi_ms":18,"ringkasan":"Kanvas dibuat: Simulasi Harga"}

event: canvas_updated
data: {"canvases":[{"id":"…","nama":"Simulasi Harga","deskripsi":null,"urutan":0,"created_at":"…","updated_at":"…"}],"components":[],"links":[]}

event: message_delta
data: {"teks":"Kanvas Simulasi Harga sudah dibuat."}

event: run_completed
data: {"run_id":"…","status":"completed","mode":"llm","thread_id":"…","traces":[…],"usage":{"input_tokens":812,"output_tokens":96,"total_tokens":908}}
```

### 5.5 Klien SSE (`lib/sse.ts`)
- Parser membaca `event:`/`data:` per frame dipisah baris kosong; JSON di-parse; callback per event.
- Target: perbarui tipe `AgentSseEvent` (`lib/agent/trace.ts`) dan handler klien agar `canvas_updated` mengganti state `{ canvases, components, links }`.

---

## 6. `POST /api/files` & `GET /api/files`

### GET
Response `200`: `{ files: UploadedFileSummary[] }` milik workspace (urut upload terbaru).
- Error: `UNAUTHENTICATED` 401, `DB_UNAVAILABLE` 503.

### POST
- Content-Type: `multipart/form-data`.
- Field: `file` (File), `jenis` (`"penjualan"` | `"income"`).
- Auth aktif wajib (`ACCOUNT_INACTIVE` 403 bila nonaktif).
- Response `201`:
```json
{
  "file": {
    "id": "uuid",
    "jenis": "penjualan",
    "nama": "penjualan.csv",
    "mime": "text/csv",
    "ukuran": 1234,
    "sha256": "…",
    "rowCount": 24,
    "headers": ["Order ID", "Produk", "Qty", "Harga", "Tanggal"],
    "kolomProfil": [{ "nama": "Harga", "tipe": "number", "kosong": 0, "contoh": "75.000" }],
    "sampleTersamar": [{ "Order ID": "INV-…", "Produk": "Kaos", "Qty": "2", "Harga": "75.000", "Tanggal": "2026-12-10" }],
    "status": "terunggah",
    "uploadedAt": "iso"
  },
  "kolomAmbigu": [{ "field": "harga_satuan", "kandidat": ["Harga Awal", "Harga Diskon"], "alasan": "…" }]
}
```
- Error: `VALIDATION_ERROR` 400 (bukan multipart/field kurang), `FILE_EMPTY` 400, `INVALID_FILE` 400, `FILE_TOO_LARGE` 413, `FILE_TOO_MANY_ROWS` 400, `FILE_DUPLICATE` 409, `STORAGE_UNAVAILABLE` 503, `DB_UNAVAILABLE` 503, `ACCOUNT_INACTIVE` 403, `UNAUTHENTICATED` 401.

Detail aturan file (5 MB, 5.000 baris, SHA-256, masking, dedup) ada di `SECURITY.md` dan `main/lib/analysis/files.ts`.

---

## 7. Endpoint Lain

### `GET /api/agent`
Publik (tanpa auth). Response `200`:
```json
{ "status": "ok", "engine": "@langchain/langgraph", "mode": "llm | mock", "model": "deepseek-chat (hanya llm)" }
```

### `GET /api/me/usage`
Auth wajib. Response lihat `QUOTA-LIMITS.md` §5. Error: `UNAUTHENTICATED` 401, `DB_UNAVAILABLE` 503.

### `GET /api/health`
Publik. Cek `select 1` DB. Response `200 { "status": "ok", "db": "ok" }` atau `503` bila tidak sehat (cek implementasi `checkDbHealth`).

### `GET /api/supabase/health`
Publik. Mengecek konfigurasi Supabase (env). Response JSON status konfigurasi/health (lihat route). Tidak membocorkan secret.

### Server Actions Admin
`updateUserLimitsAction(prevState, formData)` — bukan HTTP API publik; dipanggil dari form `/admin/users/[userId]`. Mengembalikan `UpdateLimitsState`:
```ts
{ ok: true; message: string }
| { ok: false; code: "UNAUTHENTICATED"|"FORBIDDEN"|"VALIDATION_ERROR"|"NOT_FOUND"|"SELF_DEACTIVATE"|"INTERNAL_ERROR"; message: string; fieldErrors?: Record<string,string> }
```
Aturan akses & validasi lihat `ADMIN-DASHBOARD.md`.

---

## 8. Payload HITL & Approval

### 8.1 Interrupt Question (`input_required`)
```json
{
  "type": "question",
  "question_id": "q_hpp_topi",
  "pertanyaan": "Berapa HPP per unit Topi Polos?",
  "pilihan": ["45000", "50000"],
  "field": "hpp_topi",
  "alasan": "HPP belum tersedia"
}
```
Resume:
```json
{ "kind": "question", "question_id": "q_hpp_topi", "answer": 45000 }
```

### 8.2 Interrupt Approval (`approval_required`)
```json
{
  "type": "approval",
  "action_id": "uuid",
  "jenis": "usulkan_harga_baru",
  "target": "Topi Polos",
  "preview": "Harga jual Topi Polos: Rp75.000 -> Rp89.000",
  "parameter": { "harga_baru": 89000 },
  "alasan": "Margin negatif setelah potongan"
}
```
Resume:
```json
{ "kind": "approval", "action_id": "uuid", "decision": "ubah", "parameter_final": { "harga_baru": 85000 }, "catatan": "Naik bertahap" }
```
Atau HTTP langsung (tanpa resume graph): `POST /api/workspace { "action": "decide_action", ... }`. Keduanya menulis `approval_decisions`; perubahan bisnis hanya diterapkan pada `setuju`/`ubah`.

---

## 9. Kode Error (`ApiErrorCode`)

### 9.1 Sudah Ada di `lib/api-error.ts`
`UNAUTHENTICATED` (401), `FORBIDDEN` (403), `ACCOUNT_INACTIVE` (403), `WORKSPACE_NOT_FOUND` (404), `THREAD_NOT_FOUND` (404), `FILE_NOT_FOUND` (404), `ACTION_NOT_FOUND` (404), `AUDIT_NOT_FOUND` (404), `VALIDATION_ERROR` (400), `INVALID_JSON` (400), `INVALID_ACTION` (400), `FILE_EMPTY` (400), `FILE_TOO_LARGE` (413), `FILE_TOO_MANY_ROWS` (400), `INVALID_FILE` (400), `FILE_DUPLICATE` (409), `FILE_INVALID_MAPPING` (400), `MAPPING_AMBIGUOUS` (400), `THREAD_NOT_INTERRUPTED` (409), `RUN_IN_PROGRESS` (409), `ACTION_ALREADY_DECIDED` (409), `AUDIT_NOT_UNDOABLE` (409), `AUDIT_ALREADY_UNDONE` (409), `WORKSPACE_NOT_EMPTY` (409), `DAILY_RUN_LIMIT` (429), `DAILY_TOKEN_LIMIT` (429), `MONTHLY_TOKEN_LIMIT` (429), `QUOTA_EXCEEDED` (429), `DB_UNAVAILABLE` (503), `STORAGE_UNAVAILABLE` (503), `INTERNAL_ERROR` (500).

### 9.2 Kode Target Baru (Tambahkan ke `ApiErrorCode` + test)
| Kode | HTTP | Kapan |
|---|---|---|
| `CANVAS_NOT_FOUND` | 404 | `canvas_id`/frame tidak ada di workspace |
| `COMPONENT_NOT_FOUND` | 404 | `component_id`/`komponen_id` tidak ada di workspace |
| `LINK_NOT_FOUND` | 404 | `link_id` tidak ada di workspace |
| `COMPONENT_INCOMPATIBLE` | 400/409 | Tipe tidak menerima `source_key`, ganti tipe merusak link, atau sumber tidak cocok manifest |
| `INVALID_PORT` | 400 | Port tidak terdaftar/tidak mendukung link |
| `LINK_SHAPE_MISMATCH` | 400 | Shape port sumber ≠ target (mis. teks → angka) |
| `LINK_TARGET_OCCUPIED` | 409 | Port target sudah punya link masuk |
| `LINK_CYCLE` | 409 | Link baru membentuk siklus |
| `COMPONENT_READONLY` | 409 | `set_input_value` pada input_field yang menjadi mirror (menerima link) |
| `LAYOUT_INVALID` | 400 | `save_layout` order tidak lengkap/duplikat/komponen beda frame |

> Implementer boleh memilih status 400/409 untuk `COMPONENT_INCOMPATIBLE` asalkan konsisten di kode, test, dan dokumen; rekomendasi: 400 untuk sumber/tipe tidak valid saat create/update, 409 untuk konflik link. **Jangan** memakai kode umum `VALIDATION_ERROR` untuk kasus link yang punya kode khusus di atas, kecuali benar-benar validasi bentuk payload.

### 9.3 Pemetaan Error Tak Terduga
- `apiErrorToResponse(err)` → `AppApiError` diteruskan; error koneksi DB (`isDbConnectionError`) → `503 DB_UNAVAILABLE`; lainnya → `500 INTERNAL_ERROR` tanpa membocorkan stack.
- Error stream setelah terbuka → event `error` + `run_completed { status: "failed", error_code }`.

---

## 10. Perubahan Kontrak yang Wajib Dilakukan Implementer

- [ ] `GET /api/workspace` dan semua respons POST `/api/workspace` → snapshot target `{ canvases, components, links, feeRule, files, pendingActions, auditLogs, selfCheck }`.
- [ ] Hapus `apply_template` dari `WorkspacePostSchema` dan service; tambah `save_layout` dan `set_input_value`.
- [ ] `POST /api/agent` hasil `AgentRunResult`: ganti `canvas` → `canvases/components/links`, hapus `activeTemplateId`.
- [ ] `AgentSseEvent` (`lib/agent/trace.ts`): ubah `canvas_updated.data` dan hapus `active_template_id` dari `run_completed`; update `lib/sse.ts` + handler klien.
- [ ] Tambahkan kode error target ke `ApiErrorCode` dan pemetaan status.
- [ ] Pastikan semua route handler tetap tanpa ekspor `runtime`/`dynamic`.
- [ ] Tambah/extend test kontrak (lihat `TESTING-QA.md`).
