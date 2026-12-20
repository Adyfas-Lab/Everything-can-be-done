# 04 — Kontrak API, Error, dan SSE

Kontrak untuk route handler yang sudah ada (`/api/agent`, `/api/agent/stream`, `/api/files`, `/api/workspace`) dan endpoint baru (`/api/me/usage`, `/api/health`). Semua endpoint berjalan di origin yang sama dengan aplikasi Next.js; tidak ada CORS terbuka.

---

## 1. Autentikasi & sesi

| Aspek | Kontrak |
|---|---|
| Metode | Cookie session Supabase Auth (`@supabase/ssr`); browser tidak menyimpan token di localStorage |
| Verifikasi | Server selalu memakai `supabase.auth.getUser()` (memverifikasi JWT ke Supabase), bukan hanya membaca cookie/`getSession()` |
| Middleware/proxy | Refresh cookie sesi di setiap request; tidak melakukan query bisnis |
| Workspace | Ditentukan dari sesi: `workspaces.owner_id = user.id`. Body/query `workspaceId` **tidak dipercaya**. Bila klien mengirim `workspaceId`/`workspace_id` dan nilainya bukan milik user → `404 WORKSPACE_NOT_FOUND`; bila cocok boleh dilanjutkan; tidak dikirim → otomatis |
| Akun nonaktif | `user_limits.is_active = false` → operasi agen, upload, dan aksi tulis ditolak `403 ACCOUNT_INACTIVE`; operasi baca tetap boleh |
| CSRF | Cookie `SameSite=Lax`; route hanya menerima `POST` JSON/multipart dari origin yang sama; cek `Origin` bila ada dan bukan origin sendiri → `403 FORBIDDEN` |
| Rotasi sesi | Ditangani `@supabase/ssr` di middleware; tidak ada sesi aplikasi terpisah |

Urutan pemeriksaan standar (semua endpoint terproteksi):

1. `requireUser()` → `401 UNAUTHENTICATED` bila tidak ada sesi valid.
2. Ambil `profiles` + `user_limits` → bila profil/limit tidak ada, provision idempotent atau `500 ACCOUNT_NOT_PROVISIONED` (seharusnya tidak terjadi setelah seed/provisioning).
3. `resolveWorkspace(user)` → `404 WORKSPACE_NOT_FOUND` bila tidak ada/milik orang lain.
4. Cek `is_active` untuk operasi tulis/agen → `403 ACCOUNT_INACTIVE`.
5. Cek kepemilikan resource (`threadId`, `fileId`, `actionId`, `auditId`) dengan filter `workspace_id` → tidak ditemukan = `404`.

---

## 2. Format error seragam

Semua error non-stream:

```json
{
  "error": "Pesan singkat yang aman ditampilkan ke pengguna (bahasa Indonesia).",
  "code": "KODE_ERROR",
  "details": {}
}
```

- `error`: wajib, teks polos (tanpa stack trace, SQL, nama env, atau isi data user lain).
- `code`: wajib untuk error baru; kode stabil untuk diterjemahkan UI.
- `details`: opsional, hanya data validasi (mis. field Zod atau daftar kolom ambigu).
- Error internal dicatat di log server dengan `request_id`/`run_id`; klien hanya menerima pesan umum.

### Daftar kode error

| Kode | HTTP | Kapan |
|---|---|---|
| `UNAUTHENTICATED` | 401 | Tidak ada sesi valid |
| `FORBIDDEN` | 403 | Origin tidak diizinkan / akses ditolak |
| `ACCOUNT_INACTIVE` | 403 | `user_limits.is_active = false` untuk agen/tulis |
| `WORKSPACE_NOT_FOUND` | 404 | Workspace tidak ada atau bukan milik user |
| `THREAD_NOT_FOUND` | 404 | Thread tidak ada / bukan milik workspace user |
| `FILE_NOT_FOUND` | 404 | File tidak ada / bukan milik workspace user |
| `ACTION_NOT_FOUND` | 404 | Usulan tidak ada di workspace user |
| `AUDIT_NOT_FOUND` | 404 | Entri audit tidak ada di workspace user |
| `VALIDATION_ERROR` | 400 | Body/parameter tidak lolos Zod |
| `INVALID_JSON` | 400 | Body bukan JSON valid |
| `INVALID_ACTION` | 400 | `action` POST workspace tidak dikenal |
| `FILE_EMPTY` | 400 | File 0 byte |
| `FILE_TOO_LARGE` | 413 | File > 5 MB (5.242.880 byte) |
| `FILE_TOO_MANY_ROWS` | 400 | Baris data > 5.000 |
| `INVALID_FILE` | 400 | Format tidak didukung / gagal di-parse / encoding tidak aman |
| `FILE_DUPLICATE` | 409 | `sha256` sama dengan file lain di workspace |
| `FILE_INVALID_MAPPING` | 400 | Mapping wajib kosong, kolom sumber tidak ada, kolom dipakai ganda, atau baris tidak valid (dari tool `petakan_kolom`; lihat §5) |
| `MAPPING_AMBIGUOUS` | 400/409 | Kolom harga ambigu dan belum ada konfirmasi pengguna (dari tool) |
| `THREAD_NOT_INTERRUPTED` | 409 | Resume dikirim saat thread tidak sedang menunggu input/approval |
| `RUN_IN_PROGRESS` | 409 | Sudah ada `agent_runs` berstatus `running` untuk thread yang sama |
| `ACTION_ALREADY_DECIDED` | 409 | Usulan sudah punya keputusan final yang berbeda |
| `AUDIT_NOT_UNDOABLE` | 400 | Entri audit tidak punya `undo_snapshot` (mis. baris undo itu sendiri) |
| `AUDIT_ALREADY_UNDONE` | 409 | Sudah ada baris undo yang menunjuk entri audit ini |
| `WORKSPACE_NOT_EMPTY` | 409 | `seed_demo` diminta saat workspace sudah berisi file/baris/data |
| `DAILY_RUN_LIMIT` | 429 | `runs` hari ini (WIB) mencapai `daily_runs` |
| `DAILY_TOKEN_LIMIT` | 429 | Token harian (WIB) tidak cukup untuk panggilan LLM berikutnya |
| `MONTHLY_TOKEN_LIMIT` | 429 | Token bulanan (WIB) tidak cukup untuk panggilan LLM berikutnya |
| `QUOTA_EXCEEDED` | — (SSE) | Kuota habis di tengah stream sebelum panggilan LLM berikutnya |
| `DB_UNAVAILABLE` | 503 | Koneksi/query DB gagal/timeout; fail-closed |
| `STORAGE_UNAVAILABLE` | 503 | Upload/unduh Supabase Storage gagal/timeout (tidak ada perubahan DB) |
| `INTERNAL_ERROR` | 500 | Kesalahan tak terduga lain |

Kuota yang habis **sebelum** stream dimulai memakai `429` JSON dengan kode spesifik (`DAILY_RUN_LIMIT` / `DAILY_TOKEN_LIMIT` / `MONTHLY_TOKEN_LIMIT`). Kuota yang habis **di tengah** stream memakai event SSE `error` dengan `kode: "QUOTA_EXCEEDED"` + `run_completed(status:"failed", error_code:"QUOTA_EXCEEDED")`.

---

## 3. Endpoint

### 3.1 `GET /api/health`

- Tanpa sesi. Tidak mengembalikan detail DB.
- `200 { "ok": true, "db": "ok" }`
- `503 { "ok": false, "db": "down" }` bila `select 1` gagal/timeout.

### 3.2 `GET /api/me/usage`

Response `200`:

```json
{
  "profile": { "id": "uuid", "email": "demo@contoh.id", "role": "user" },
  "workspaceId": "uuid",
  "limits": {
    "daily_tokens": 20000,
    "monthly_tokens": 200000,
    "daily_runs": 50,
    "max_output_tokens": 320,
    "is_active": true
  },
  "usage": {
    "day": "2026-12-19",
    "month": "2026-12",
    "daily": { "tokens_in": 1200, "tokens_out": 800, "total_tokens": 2000, "runs": 3 },
    "monthly": { "tokens_in": 9000, "tokens_out": 6000, "total_tokens": 15000, "runs": 22 }
  },
  "remaining": { "daily_tokens": 18000, "monthly_tokens": 185000, "daily_runs": 47 }
}
```

- `day` & `month` dihitung di zona Asia/Jakarta. Nilai `remaining` minimal 0.
- `401`, `503 DB_UNAVAILABLE`.

### 3.3 `GET /api/workspace`

Query: tidak ada parameter wajib. `seed` **dihapus** dari GET (GET read-only). Untuk seed gunakan `POST /api/workspace {action:"seed_demo"}`.

Response `200` (`WorkspaceSnapshot`):

```json
{
  "workspaceId": "uuid",
  "activeTemplateId": "ringkasan_eksekutif",
  "templates": [{ "id": "ringkasan_eksekutif", "nama": "...", "deskripsi": "...", "fokus": "..." }],
  "feeRule": { "kanal": "Marketplace Default", "persenPotongan": 8, "biayaTetap": 0, "updatedAt": "ISO" },
  "files": ["UploadedFileSummary tanpa rawRows"],
  "canvas": ["ResolvedCanvasWidget[]"],
  "pendingActions": ["PendingAction[]"],
  "auditLogs": ["AuditLogEntry[]"],
  "selfCheck": "SelfCheckResult | null"
}
```

- `selfCheck` dihitung di memori dari dataset aktif (deterministik, tanpa menulis DB).
- `401`, `404 WORKSPACE_NOT_FOUND`, `503 DB_UNAVAILABLE`.

### 3.4 `POST /api/workspace`

Body JSON discriminated union berdasarkan `action`:

| `action` | Field | Efek | Response |
|---|---|---|---|
| `seed_demo` | — | Hanya bila workspace kosong (tidak ada `files`, `sales_rows`, `income_rows`, `pending_actions`, `datasets`). Satu transaksi: tulis master/baris demo, hitung 4 dataset, buat usulan default, terapkan template `ringkasan_eksekutif` | `200 WorkspaceSnapshot`; `409 WORKSPACE_NOT_EMPTY` |
| `apply_template` | `templateId` (`estimasi_laba`/`rekonsiliasi_income`/`strategi_harga`/`ringkasan_eksekutif`), `targetMarginPersen?` 1–70 (default 15) | Satu transaksi: jalankan analisis yang diperlukan (lihat 05), simpan versi dataset baru, seed usulan default (idempoten), ganti widget kanvas + `template_id` | `200 WorkspaceSnapshot` |
| `decide_action` | `actionId` (uuid), `decision` (`setuju`/`ubah`/`tolak`), `parameterFinal?` (`Record<string, string\|number>`), `catatan?` | Satu transaksi approval: efek bisnis + keputusan + audit + recompute dataset (bila bukan `tolak`) | `200 WorkspaceSnapshot`; `409 ACTION_ALREADY_DECIDED`; `404 ACTION_NOT_FOUND`; `400 VALIDATION_ERROR` (mis. tarif di luar 0–80) |
| `undo_audit` | `auditId` (uuid) | Satu transaksi undo: efek balik + baris audit baru (`undo_of_audit_id`) + `dibatalkan` pada aksi terkait + recompute bila perlu | `200 WorkspaceSnapshot`; `404 AUDIT_NOT_FOUND`; `400 AUDIT_NOT_UNDOABLE`; `409 AUDIT_ALREADY_UNDONE` |

Aturan tambahan:
- `workspaceId` tidak diperlukan; bila dikirim dan bukan milik user → `404`.
- Idempotensi `decide_action`: dua submission identik paralel → satu `200`, satu `409 ACTION_ALREADY_DECIDED` (lihat 05 §7 untuk aturan "identik dianggap sukses" di jalur tool/resume; HTTP workspace memilih `409` agar UI tahu sudah diputuskan).
- Body > 64 KB ditolak `413` (payload normal jauh di bawah).

### 3.5 `GET /api/files`

Response `200`:

```json
{ "files": ["UploadedFileSummary[] terurut uploadedAt desc, tanpa rawRows"] }
```

`UploadedFileSummary` = `{ id, jenis, nama, mime, ukuran, sha256, rowCount, headers, kolomProfil, sampleTersamar, status, mapping?, duplikatDihapus?, konflikBaris?, uploadedAt, confirmedAt? }` dengan `id` UUID.

### 3.6 `POST /api/files`

`Content-Type: multipart/form-data`; field `file` (wajib) dan `jenis` (`penjualan`|`income`, wajib). Field `workspaceId` diabaikan (workspace dari sesi).

Alur:

1. Cek sesi, akun aktif, workspace.
2. Baca file ke buffer; validasi ukuran (1 byte–5 MB) dan jumlah baris (≤ 5.000 setelah parsing).
3. Hitung `sha256`; cek duplikat di `files` (`workspace_id, sha256`) → `409 FILE_DUPLICATE` sebelum upload.
4. Parse, profil kolom, sampel tersamar, deteksi kolom ambigu.
5. Upload bytes ke Storage (`business-files/{workspace_id}/{file_id}/original.<ext>`) memakai service role.
6. Insert `files` (satu transaksi/statement). Bila insert gagal/duplikat balapan → hapus objek Storage (kompensasi) dan kembalikan error.
7. Response `201`:

```json
{
  "file": { "UploadedFileSummary tanpa rawRows" },
  "kolomAmbigu": [{ "field": "harga_satuan", "kandidat": ["Harga Awal", "Harga Setelah Diskon"], "alasan": "..." }]
}
```

Error: `400 FILE_EMPTY`, `400 INVALID_FILE`, `413 FILE_TOO_LARGE`, `400 FILE_TOO_MANY_ROWS`, `409 FILE_DUPLICATE`, `401`, `403 ACCOUNT_INACTIVE`, `503 DB_UNAVAILABLE` (tidak ada objek Storage yang tertinggal; bila upload sukses tapi DB mati → kompensasi hapus dicoba dan dicatat di log).

Mapping kolom **bukan** endpoint HTTP; dilakukan agen lewat tool `petakan_kolom` (lihat 08).

### 3.7 `POST /api/agent` (JSON sinkron)

Body (union):

```ts
// Invoke
{ threadId?: string /* uuid */, message: string /* trim, min 1 */ }
// Resume
{ threadId: string /* uuid */, resume: ResumePayload }
```

`ResumePayload`:

```ts
type ResumePayload =
  | { kind: "question"; question_id?: string; answer: string | number | boolean | string[] }
  | {
      kind: "approval";
      action_id: string; // uuid, harus milik workspace
      decision: "setuju" | "ubah" | "tolak";
      parameter_final?: Record<string, string | number>;
      catatan?: string;
    };
```

- `workspaceId` tidak diterima sebagai sumber kebenaran; bila dikirim harus cocok.
- `threadId` tidak dikirim pada mode invoke → buat thread baru (`threads`), `threadId` dikembalikan di response.
- Mode resume: thread harus milik user; checkpoint harus sedang interrupted; jika tidak → `409 THREAD_NOT_INTERRUPTED`. Payload dinormalisasi server sebelum diteruskan ke graph (`interrupt()` pada `tanya_pengguna` menerima `answer`; pada `terapkan_perubahan` menerima `{ decision, parameter_final, catatan }`).
- Response `200` = `AgentRunResult` saat ini (threadId, workspaceId, mode, reply, plan, traces, interrupted, interrupts, activeTemplateId, canvas, pendingActions, auditLogs) **ditambah**:

```json
"usage": { "input_tokens": 1234, "output_tokens": 210, "total_tokens": 1444 }
```

- Error HTTP: `400 VALIDATION_ERROR`, `401`, `403 ACCOUNT_INACTIVE`, `404 THREAD_NOT_FOUND/ACTION_NOT_FOUND`, `409 THREAD_NOT_INTERRUPTED/RUN_IN_PROGRESS/ACTION_ALREADY_DECIDED`, `429 DAILY_RUN_LIMIT|DAILY_TOKEN_LIMIT|MONTHLY_TOKEN_LIMIT`, `503 DB_UNAVAILABLE`.

### 3.8 `POST /api/agent/stream` (SSE)

Body sama dengan `/api/agent`.

- Semua pemeriksaan pra-stream (sesi, workspace, `is_active`, `daily_runs`, kepemilikan thread/action, lock run) dilakukan **sebelum** `new Response(stream)`. Kegagalan di sini = response JSON error (bukan SSE).
- Begitu stream dimulai, error runtime dikirim sebagai event SSE.
- Header: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no`.
- Format frame: `event: <nama>\ndata: <json>\n\n`.
- **Urutan jaminan:** setiap stream diakhiri tepat satu `run_completed` (status `completed`/`interrupted`/`failed`); `error` boleh muncul sebelum `run_completed`. Tidak ada frame setelah `run_completed`.
- `lib/agent/trace.ts` adalah sumber tipe `AgentSseEvent`; `lib/sse.ts` (bila dipakai lagi) wajib menambah parser event baru.

---

## 4. Kontrak event SSE

| Event | Payload | Kapan |
|---|---|---|
| `run_started` | `{ run_id, thread_id, mode: "llm"\|"mock", model?: string }` | Frame pertama |
| `plan_updated` | `{ steps: PlanTask[] }` | Tool `perbarui_rencana` sukses |
| `tool_started` | `{ trace_id, tool, args_ringkas, started_at }` | Sebelum tool dieksekusi |
| `tool_finished` | `{ trace_id, tool, status: "ok"\|"rejected"\|"error", durasi_ms, ringkasan }` | Setelah tool selesai/ditolak/gagal |
| `canvas_updated` | `{ active_template_id, widget_ids: string[], canvas: ResolvedCanvasWidget[] }` | Setelah tool pengubah kanvas/data sukses, ATAU setelah keputusan approval diterapkan |
| `message_delta` | `{ teks }` | Jawaban akhir agen (tanpa markdown/emoji, sudah dibersihkan) |
| `input_required` | payload interrupt pertanyaan (`{ type:"question", question_id, pertanyaan, pilihan?, field, alasan }`) | Agen menjeda minta klarifikasi |
| `approval_required` | payload interrupt approval (`{ type:"approval", action_id, jenis, target, preview, parameter, alasan }`) | Agen menjeda menunggu keputusan |
| **`usage_updated`** (baru) | lihat di bawah | Setelah setiap panggilan LLM direkonsiliasi ke `usage_daily` |
| `run_completed` | `{ run_id, thread_id, status: "completed"\|"interrupted"\|"failed", mode, active_template_id, traces, usage: { input_tokens, output_tokens, total_tokens }, error_code?: string }` | **Selalu frame terakhir** |
| `error` | `{ kode, pesan }` | Error runtime di tengah stream (mis. `QUOTA_EXCEEDED`, `AGENT_RUN_ERROR`, `DB_UNAVAILABLE`) |

`usage_updated`:

```json
{
  "run_id": "uuid",
  "call": { "input_tokens": 1200, "output_tokens": 180, "total_tokens": 1380 },
  "run_total": { "input_tokens": 2400, "output_tokens": 320, "total_tokens": 2720 },
  "quota": {
    "daily_tokens_used": 5200,
    "daily_tokens_limit": 20000,
    "monthly_tokens_used": 18500,
    "monthly_tokens_limit": 200000,
    "remaining_daily_tokens": 14800,
    "remaining_monthly_tokens": 181500
  }
}
```

Ketentuan:
- `usage_updated` hanya dikirim untuk panggilan LLM nyata (mode `llm`), tidak untuk mode `mock`.
- `run_total` = akumulasi token aktual seluruh panggilan LLM dalam run ini.
- `quota` dihitung setelah rekonsiliasi; bila metadata usage tidak tersedia dari provider, dipakai estimasi (§06).
- `run_completed.usage` = `run_total`; di mode mock berisi nol.
- Kuota habis sebelum panggilan LLM berikutnya di tengah run: kirim `usage_updated` terakhir (bila ada), lalu `error { kode:"QUOTA_EXCEEDED", pesan:"Kuota token habis. Sisa kuota akan direset sesuai batas harian/bulanan." }`, lalu `run_completed { status:"failed", error_code:"QUOTA_EXCEEDED", ... }`.
- Error LLM/timeout setelah retry terbatas: `error { kode:"AGENT_RUN_ERROR", pesan }` lalu `run_completed { status:"failed", error_code:"AGENT_RUN_ERROR" }`.
- Klien wajib menutup koneksi/berhenti membaca setelah `run_completed`; server menutup stream.
- Perubahan dari implementasi lama: `run_id` sekarang UUID; `run_completed.status` menambah `"failed"`; semua stream diakhiri `run_completed`; `run_started` menambah `model?`; `canvas_updated` juga dikirim setelah approval diterapkan.

---

## 5. Kontrak error tool (di dalam agen, bukan HTTP)

Tool mengembalikan string JSON; konvensi lama dipertahankan: `{ "ok": true, ... }` atau `{ "ok": false, "error": "..." }`. Bila `ok:false`, `tool_traces.status = "error"` (kecuali ditolak guard → `"rejected"`), agen menerima pesan error dan memutuskan langkah berikutnya.

| Tool | Kondisi gagal baru yang wajib dikembalikan | Pesan |
|---|---|---|
| `baca_file` | `file_id` bukan UUID / bukan milik workspace | `File "<id>" tidak ditemukan di workspace.` |
| `petakan_kolom` | File sudah dihapus / bytes Storage tidak ada | `File "<id>" tidak dapat dibaca ulang dari Storage.` |
| `petakan_kolom` | Kolom harga ambigu tanpa `konfirmasi_pengguna=true` | Pesan lama + daftar kandidat (kode internal `MAPPING_AMBIGUOUS`) |
| `petakan_kolom` | Baris qty ≤ 0 / angka tidak valid | `Baris ke-N tidak valid (...)`. |
| `simpan_hpp` | Produk tidak ada di master (seharusnya selalu ada dari mapping) | dibuat baru dengan `sale_price = hpp` sesuai perilaku lama |
| `usulkan_tindakan` | Duplikat usulan terbuka `(kind, target)` | Kembalikan usulan existing dengan `ok:true, existing:true` (idempoten) |
| `terapkan_perubahan` | Aksi sudah diputuskan (mis. lewat `POST /api/workspace`) | `ok:true, already_decided:true, decision, action` tanpa menerapkan ulang; bila keputusan final berbeda dari resume → `ok:false, error:"Usulan ... sudah diputuskan final."` |
| `muat_data_demo` | Workspace sudah berisi data | `ok:false, error:"Workspace sudah berisi data. Reset hanya lewat akun demo/seed."` |

Semua tool tervalidasi Zod; argumen tidak valid ditolak sebelum handler (perilaku LangChain). Tool tidak boleh mengakses `workspaceId` dari argumen LLM; konteks workspace berasal dari sesi (lihat 05).

---

## 6. Perubahan kontrak terhadap implementasi saat ini

| Sebelumnya | Kontrak baru |
|---|---|
| `workspaceId` di body/query/form, default `"default"` | Dari sesi; `workspaceId` klien harus cocok bila dikirim |
| `GET /api/workspace?seed=1` melakukan seed | GET read-only; seed lewat `POST {action:"seed_demo"}` dan hanya untuk workspace kosong |
| `GET /api/workspace?workspaceId=...` | Diabaikan kecuali validasi kepemilikan |
| Error `{ error }` tanpa kode | `{ error, code, details? }` |
| `POST /api/agent/stream` gagal di tengah tidak mengirim `run_completed` | Selalu diakhiri `run_completed` (termasuk `failed`) |
| `runId` = `run_<8hex>` | UUID |
| `resume` bebas (`unknown`) | `ResumePayload` terdiskriminasi + validasi Zod |
| Upload > 5 MB → `400` | `413 FILE_TOO_LARGE` (kode `FILE_TOO_LARGE`) |
| `POST /api/files` body memuat `workspaceId` | Diabaikan; workspace dari sesi |
| `POST /api/agent` tidak mengembalikan usage | Ada field `usage` |
| Tools/agen memakai `getOrCreateWorkspace("default")` | Workspace dari sesi + konteks run |
