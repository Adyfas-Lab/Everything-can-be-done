# 07 — Kontrak Agen: Postgres Checkpointer & Observability

Dokumen ini menggantikan `MemorySaver` dengan `PostgresSaver` agar percakapan dan interrupt/resume bertahan saat restart dan bekerja lintas instance Vercel. Tabel yang terlibat: `threads`, `agent_runs`, `tool_traces`, `user_answers`, plus tabel internal milik library checkpointer.

---

## 1. Komponen

| Komponen | Perubahan |
|---|---|
| `lib/agent/graph.ts` | `const checkpointer = getCheckpointer()` (PostgresSaver); `.compile({ checkpointer })`; hapus `MemorySaver` & global `__athenaCheckpointer` dari jalur produksi |
| `lib/agent/checkpointer.ts` (baru) | Singleton `PostgresSaver` + pool `pg` khusus checkpointer; health check |
| `lib/agent/index.ts` | Ekspor helper baru (mis. `getThreadSnapshot`) bila diperlukan route |
| `app/api/agent/route.ts`, `app/api/agent/stream/route.ts` | Validasi sesi + thread + lock run; tulis `agent_runs`, `tool_traces`, `user_answers`; resume hanya saat interrupted |
| `lib/agent/tools.ts` | `tanya_pengguna` menyimpan `user_answers`; `terapkan_perubahan` memakai service approval idempoten |
| `lib/agent/trace.ts` | Event `usage_updated`; `run_completed` selalu dikirim; status `failed` |
| Tabel baru | `threads`, `agent_runs`, `tool_traces`, `user_answers` (DDL 03 §3.5) + tabel lib |

Dependency: `@langchain/langgraph-checkpoint-postgres` (versi mengikuti LangGraph yang terpasang; cek dokumentasi paket setelah install untuk signature `PostgresSaver`).

---

## 2. Koneksi & setup checkpointer

### 2.1 Koneksi runtime

- Gunakan koneksi **session pooler / direct** (port 5432) untuk checkpointer bila transaction pooler (6543) bermasalah dengan `pg`/prepared statement. Kontrak env:
  - `DATABASE_URL` (wajib) — transaction pooler 6543 untuk Drizzle.
  - `DIRECT_URL` (wajib untuk migration/setup) — direct/session 5432.
  - `CHECKPOINTER_DATABASE_URL` (opsional) — bila diisi, checkpointer memakai ini; default `DATABASE_URL`. **Rekomendasi:** isi dengan session pooler 5432 (perhatikan batas koneksi Supabase free tier; pool `max` kecil, mis. 2–5 per instance).
- Pool `pg` dibuat sekali (singleton `globalThis.__athenaCheckpointerPool`), `max: 5`, `idleTimeoutMillis: 20_000`, `connectionTimeoutMillis: 10_000`, `statement_timeout` wajar (mis. 15 dtk). Jangan membuka pool baru per request.
- Di Vercel serverless, `Pool` hidup selama instance hidup; jangan memanggil `pool.end()` di dalam request. Untuk script CLI, tutup pool di akhir.
- Transaction pooler tidak mendukung prepared statement bernama; spike test wajib sebelum memilih konfigurasi final (Tahap 5): jalankan 2 invoke + interrupt + resume melalui pooler 6543, bila gagal gunakan session pooler 5432 untuk checkpointer. Keputusan dicatat di 10.

### 2.2 Setup tabel checkpointer

- Tabel internal library: `checkpoints`, `checkpoint_blobs`, `checkpoint_writes`, `checkpoint_migrations` (nama mengikuti versi library; jangan diasumsikan untuk query langsung).
- `PostgresSaver.setup()` dijalankan sekali per environment melalui script:

```bash
# main/scripts/setup-checkpointer.ts
# pool dari DIRECT_URL (atau CHECKPOINTER_DATABASE_URL bila menunjuk koneksi langsung)
# await saver.setup(); await pool.end();
npm run db:setup-checkpointer
```

- Idempotent; boleh dijalankan ulang saat upgrade library (menjalankan migration internal library).
- **Bukan** bagian migration Drizzle; jangan membuat tabel ini di `schema.ts`.
- Bila `saver.setup()` belum dijalankan, runtime akan error → diperlakukan `DB_UNAVAILABLE`/503 (fail-closed), bukan fallback ke memori.
- Bila library mendukung opsi schema (mis. schema `langgraph`), letakkan tabel di schema yang **tidak** diekspos PostgREST dan tidak dikelola Drizzle. Bila tetap di `public`:
  ```sql
  alter table checkpoints enable row level security;
  alter table checkpoint_blobs enable row level security;
  alter table checkpoint_writes enable row level security;
  alter table checkpoint_migrations enable row level security;
  revoke all on table checkpoints, checkpoint_blobs, checkpoint_writes, checkpoint_migrations from anon, authenticated;
  ```
  (Tanpa policy, role `anon`/`authenticated` tidak bisa mengakses; aplikasi memakai koneksi langsung yang bukan role tersebut.)
- Retensi: checkpoint lama untuk thread yang sudah lama tidak aktif dapat dibersihkan manual/berkala (kebijakan 90 hari disarankan). Jangan menghapus baris checkpoint dari thread yang masih menjadi target resume. `agent_runs`/`tool_traces` dapat dibersihkan > 90 hari (opsional, job manual).

### 2.3 Mode terbatas untuk test

- Test unit graph boleh memakai checkpointer palsu/in-memory secara eksplisit di kode test.
- Tidak ada flag `CHECKPOINTER=memory` di runtime produksi/preview yang terhubung ke Supabase; jika disediakan untuk lokal, default-nya tetap Postgres dan hanya aktif bila `NODE_ENV === "test"`.

---

## 3. Siklus thread

### 3.1 Pembuatan & kepemilikan

- `threads.id` UUID dibuat aplikasi/DB sebelum graph dipanggil; `thread_id` yang dikirim ke checkpointer = `threads.id` (string).
- Thread selalu milik satu `workspace_id` (`workspace_id` dari sesi). Semua endpoint wajib memvalidasi `threadRepo.getOwned(workspaceId, threadId)`; gagal = `404 THREAD_NOT_FOUND` (jangan membedakan "tidak ada" dan "milik orang lain").
- Invoke mode `message`:
  - `threadId` tidak dikirim → buat thread baru (`title: "Percakapan Baru"`), pakai ID-nya.
  - `threadId` dikirim → validasi kepemilikan; thread boleh sudah punya riwayat/checkpoint.
- Mode `resume`: `threadId` wajib; validasi kepemilikan; snapshot checkpointer harus memiliki interrupt pending (lihat §4).
- Judul thread: default statis di MVP; pembaruan judul otomatis dari pesan pertama ditunda (boleh ditambahkan tanpa mengubah skema).

### 3.2 Status & lock

- `agent_runs` = satu baris per pemanggilan HTTP (message/resume), bukan per langkah graph.
- Sebelum invoke/resume: `runRepo.start` insert status `running`; partial unique `agent_runs_one_running_per_thread` mencegah dua run paralel pada thread yang sama → `409 RUN_IN_PROGRESS`.
- Saat graph selesai:
  - `interrupted = true` (ada interrupt pending) → `status = 'interrupted'`, `finished_at = now()`; lock `running` dilepas sehingga resume bisa masuk.
  - Selesai normal → `status = 'completed'`.
  - Error → `status = 'failed'` (atau `'quota_exceeded'` untuk kuota).
  - Klien memutus koneksi di tengah stream → server tetap menyelesaikan/menghentikan run dan mencatat status; status final tidak boleh `running` (gunakan `try/finally`; bila proses Vercel mati paksa, baris `running` yatim dapat dibersihkan oleh job/manual atau dianggap kedaluwarsa > 15 menit; untuk MVP dokumentasikan dan sediakan query pembersih di 10).
- `threads.updated_at` di-touch saat run selesai/interrupt.

### 3.3 Resume yang sah

- Sebelum resume, panggil `agentGraph.getState({ configurable: { thread_id: threadId } })`; kumpulkan interrupt dari `snapshot.tasks[].interrupts`.
- Bila tidak ada interrupt pending → `409 THREAD_NOT_INTERRUPTED` (stream/invoke belum mulai; `agent_runs` tidak dibuat, `runs` tidak bertambah).
- Payload `resume` (`ResumePayload` di 04 §3.7) divalidasi dengan Zod dan dinormalisasi sebelum `agentGraph.invoke(new Command({ resume: ... }), { configurable: { thread_id } })`:
  - `kind: "question"` → nilai resume = `answer` (string/number/boolean/array). `question_id` bila ada harus cocok dengan interrupt pertanyaan yang tertunda; tidak cocok → `400 VALIDATION_ERROR`.
  - `kind: "approval"` → `action_id` harus milik workspace (`pending_actions.thread_id` boleh null atau = thread; aksi harus ada) → nilai resume = `{ decision, parameter_final, catatan }`; `action_id` yang tidak ada/ milik workspace lain → `404 ACTION_NOT_FOUND`. Bila aksi sudah diputuskan final, resume tetap diizinkan agar thread tidak menggantung; tool menangani idempoten (§5.2).
- Dua resume paralel: yang pertama insert `agent_runs (running)`; yang kedua gagal unique → `409 RUN_IN_PROGRESS`. Setelah yang pertama selesai, resume kedua melihat tidak ada interrupt → `409 THREAD_NOT_INTERRUPTED`.

---

## 4. Alur lengkap message / interrupt / resume

```mermaid
sequenceDiagram
    participant U as Browser
    participant API as /api/agent/stream
    participant Q as quota service
    participant G as LangGraph (PostgresSaver)
    participant T as Tools/Services
    participant DB as Postgres

    U->>API: POST {threadId?, message}
    API->>DB: auth, workspace, cek is_active, increment runs, start agent_runs
    API->>G: invoke({threadId, workspaceId, messages})
    loop setiap panggilan LLM
        G->>Q: reserve(user, messages)
        alt tidak cukup
            Q-->>G: QUOTA_EXCEEDED
            G-->>API: error → SSE error + run_completed(failed)
        else cukup
            G->>G: model.invoke(maxTokens = reserveOutput)
            G->>Q: reconcile(actual - reserve)
            G-->>API: usage_updated
        end
        G->>T: tool call (usulkan_tindakan / terapkan_perubahan / ...)
        T->>DB: transaksi service (lock workspace, tulis, audit)
        T-->>G: hasil JSON
        G->>DB: checkpoint (otomatis via PostgresSaver)
    end
    G-->>API: berhenti di interrupt(question/approval) atau selesai
    API->>DB: finish agent_runs (interrupted/completed/failed) + touch thread
    API-->>U: input_required / approval_required → run_completed(interrupted)
```

- Checkpoint ditulis oleh `PostgresSaver` selama `invoke`; aplikasi tidak menulis langsung ke tabel checkpoint.
- Saat `interrupt()` terjadi, node/tool dihentikan dengan sinyal graph; tool tracelog `tool_finished` dengan ringkasan "Menunggu input atau persetujuan pengguna" (status `ok`) seperti perilaku sekarang; trace disimpan di DB.
- Setelah restart server, `PostgresSaver` membaca checkpoint dari DB; `resume` melanjutkan dari interrupt yang sama.

---

## 5. Idempotensi HITL

### 5.1 `tanya_pengguna`

- Saat resume, tool kembali mengeksekusi dari awal (`interrupt()` mengembalikan nilai resume).
- Handler menyimpan jawaban:

```ts
// di dalam tanyaPenggunaTool setelah interrupt() mengembalikan jawaban
await answerRepo.saveOnce(db, {
  workspaceId: ctx.workspaceId,
  threadId: ctx.threadId,
  questionId: args.question_id,
  field: args.field,
  answer: jawaban,
  answeredBy: ctx.userId,
});
```

- `ON CONFLICT (thread_id, question_id) DO NOTHING`: jawaban pertama yang tersimpan; resume ulang tidak menggandakan baris.
- `question_id` harus unik per thread; bila model memakai ulang ID yang sudah ada sebelumnya, `saveOnce` tidak menimpa dan mengembalikan jawaban lama sebagai kanonik (tool mengembalikan jawaban tersimpan agar konsisten — implementasikan dengan `RETURNING`/SELECT; bila jawaban baru berbeda, catat log peringatan tanpa menyimpan ganda).

### 5.2 `terapkan_perubahan`

- Alur lama: tool memanggil `interrupt({type:"approval", ...})`, lalu setelah resume memanggil `decidePendingAction` dan recompute.
- Alur baru:
  1. Setelah resume, panggil `approvalService.decidePendingAction` (05 §6.5) dengan `actionId = interrupt.action_id` (bukan dari resume mentah), `decision/final_parameters/catatan` dari nilai resume (sudah dinormalisasi route).
  2. Bila aksi sudah diputuskan sebelumnya (mis. user menekan Setuju lewat `POST /api/workspace` saat agen menunggu, atau resume ganda yang lolos sebelum run lock):
     - keputusan & parameter final identik → service mengembalikan `{ok:true, already_decided:true, action}`; tool **tidak** menerapkan ulang, tidak menulis audit baru; tool mengembalikan `{ok:true, already_decided:true, decision: action.status==="ditolak" ? "tolak" : decisionTersimpan, action}`.
     - keputusan final berbeda → `{ok:false, error:"Usulan ... sudah diputuskan final."}`; agen menjelaskan ke pengguna; data tidak berubah.
  3. Bila belum diputuskan: service menerapkan efek + approval + audit + recompute dalam satu transaksi; tool mengembalikan `{ok:true, decision, action, audit}`.
  4. Graph melanjutkan loop; `canvas_updated` dikirim karena dataset/kanvas berubah (setelah approval non-tolak).
- Efek samping: `approval_decisions.action_id UNIQUE` menjamin tidak mungkin dua efek; lock workspace + cek status menjamin konsistensi dengan `POST /api/workspace`.
- **Catatan bug lama yang wajib dihindari:** kode sekarang memanggil `decidePendingAction` di tool dan juga di route workspace tanpa koordinasi; di kontrak baru keduanya memanggil service yang sama, dan route `/api/workspace` yang lebih dulu selesai membuat resume berikutnya masuk jalur `already_decided` (bukan error 500).

---

## 6. Observability

### 6.1 `agent_runs`

- Insert saat run dimulai (sebelum invoke): `workspace_id`, `thread_id`, `user_id`, `mode`, `model` (`null`/`"mock"`? gunakan nama model nyata bila LLM, `null` bila mock), status `running`.
- Update saat selesai di `finally`: `status`, `tokens_in`, `tokens_out`, `error_code`, `error_message`, `finished_at`.
- `tokens_in/out` = akumulasi aktual panggilan LLM dalam run (hasil reconcile; 0 di mock).
- `error_message` maks 500 karakter, tidak memuat prompt/isi data sensitif.
- Query pembersih baris yatim (contoh untuk runbook):
  ```sql
  update agent_runs
     set status = 'failed', finished_at = now(),
         error_code = 'ORPHANED_RUN',
         error_message = 'Run tidak selesai (proses berhenti paksa).'
   where status = 'running' and started_at < now() - interval '15 minutes';
  ```
  Tidak dijalankan otomatis di MVP; jalankan manual bila terkunci `RUN_IN_PROGRESS`.

### 6.2 `tool_traces`

- Dua operasi: `insertRunning` saat `tool_started`; `finish` saat `tool_finished`/`exception`.
- `trace_id` teks `tr_<8 hex>` unik global (SSE memakai ID ini); `id` DB UUID internal.
- Kolom hanya ringkasan: `args_summary` (hasil `summarizeToolArgs`, ≤ 120 karakter), `result_summary` (hasil `summarizeToolResult`, dipotong ≤ 300 karakter), `error_message` (≤ 500 karakter). Argumen/hasil lengkap tidak disimpan.
- `status`: `running` → `ok`/`rejected`/`error`; mapping sama dengan SSE:
  - guard `periksaTool` menolak → `rejected`;
  - tool mengembalikan `ok:false` atau exception → `error`;
  - interrupt (pause) → `ok` dengan ringkasan "Menunggu input atau persetujuan pengguna" dan `duration_ms`.
- `thread_id` diisi; `run_id` FK ke `agent_runs.id` (wajib ada).
- Trace tidak boleh menggagalkan alur utama: kegagalan insert/update trace dicatat ke log server, alur agen tetap lanjut (berbeda dari kuota/auth yang fail-closed).

### 6.3 Log terstruktur

Semua log server (console JSON) memuat sedapat mungkin: `request_id` (UUID per request), `run_id`, `thread_id`, `workspace_id`, `user_id`, `tool`, `duration_ms`, `tokens_in`, `tokens_out`, `error_code`. **Dilarang** mencatat: isi file, `rawRows`, jawaban LLM mentah, `DATABASE_URL`/key, email + password, isi prompt lengkap (kecuali saat debug lokal).

### 6.4 Yang tidak kita simpan

- Tidak ada tabel `messages` terpisah: riwayat percakapan ada di checkpoint LangGraph (dimiliki library).
- Tidak ada tabel `thread_plans`: rencana ada di state graph (`plan`) dalam checkpoint; diekspos lewat event `plan_updated`/snapshot state.
- Tidak ada args/hasil tool mentah di DB (hanya ringkasan).

---

## 7. Kontrak perubahan `lib/agent/graph.ts`

1. Impor `PostgresSaver` dari `@langchain/langgraph-checkpoint-postgres`; hapus `MemorySaver` dan global `__athenaCheckpointer`.
2. `agentGraph = new StateGraph(AgentState)...compile({ checkpointer: getCheckpointer() })` — checkpointer singleton; tidak dibuat per request.
3. `invokeAgent({ threadId, workspaceId, userId, runId, limits, onEvent, message })`:
   - memakai `runWithTraceContext` (event) + `runWithRunContext` (userId/workspaceId/threadId/runId);
   - `agentNode` sebelum `model.invoke`: reserve kuota → model `maxTokens` = `reserveOutput` → reconcile/release → emit `usage_updated`;
   - `toolNode` mencatat trace ke DB + memancarkan event; guard `periksaTool` memakai konteks dari service;
   - `buildRunResult` membaca state & snapshot dari graph/DB (bukan store memori), termasuk `resolveCanvas(ws)` dari read model.
4. `resumeAgent({ threadId, workspaceId, userId, runId, resume, onEvent })`:
   - cek `getState` interrupt sebelum mulai;
   - `agentGraph.invoke(new Command({ resume: normalizedResume }), { configurable: { thread_id }, recursionLimit: 25 })`;
   - `workspaceId` di state harus tetap milik sesi (route sudah memvalidasi; state tidak boleh menimpa workspace).
5. `recursionLimit: 25` dipertahankan (batas loop tool/LLM) dan `maxTokens` per panggilan mengikuti limit user (default tetap 320). `SYSTEM_PROMPT` & `cleanAgentReply` tidak berubah.
6. Error handling: `GraphRecursionError`/error LLM dipetakan ke `AGENT_RUN_ERROR`; error DB ke `DB_UNAVAILABLE`; quota ke `QUOTA_EXCEEDED`.

---

## 8. Test wajib

1. **Bertahan restart:** message → `approval_required` → matikan/restart proses (atau instance baru) → resume → berhasil; `approval_decisions` satu baris; efek diterapkan sekali; audit bertambah tepat satu entri `diterapkan` + entri lainnya sesuai alur.
2. **Thread ownership:** user B memakai `threadId` user A untuk message/resume → `404 THREAD_NOT_FOUND`.
3. **Resume tidak sah:** resume pada thread yang belum pernah interrupt / sudah selesai → `409 THREAD_NOT_INTERRUPTED`, tanpa `agent_runs` baru & tanpa tambahan `runs`.
4. **Run paralel:** dua POST untuk thread sama → satu `200`, satu `409 RUN_IN_PROGRESS`; tidak ada dua `agent_runs` status `running`.
5. **Resume ganda setelah selesai:** panggilan kedua → `409 THREAD_NOT_INTERRUPTED`; efek tetap satu.
6. **Approval via HTTP saat menunggu:** `decide_action` dipanggil saat agen paused, lalu resume → `already_decided`, tidak ada penerapan/audit ganda.
7. **Jawaban pertanyaan:** resume question → `user_answers` satu baris; resume ulang/pertanyaan sama tidak menimpa; `question_id` mismatch → `400`.
8. **Trace:** `tool_traces` tercatat untuk tool sukses/error/rejected/interrupt; `args_summary` tidak memuat payload panjang; `run_id` valid; dua run punya trace berbeda.
9. **Mode mock:** checkpoint tetap tersimpan; `agent_runs` selesai `completed/interrupted`; tokens 0; tanpa `usage_updated`.
10. **Checkpointer DB mati:** invoke → `503 DB_UNAVAILABLE` (atau error SSE bila sudah stream); tidak jatuh ke MemorySaver.
