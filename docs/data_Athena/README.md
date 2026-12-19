# Data Layer Athena — Postgres Ternormalisasi (4B) di Supabase

Folder ini berisi **rencana lengkap, skema, dan kontrak implementasi** untuk memindahkan seluruh data Athena dari memori proses (`globalThis` Map + LangGraph `MemorySaver`) ke **PostgreSQL ternormalisasi (4B)** di **Supabase**, dengan **Supabase Auth**, **Supabase Storage**, **Drizzle ORM**, serta deploy di **Vercel**. Tanpa Redis untuk MVP.

> **Status:** dokumen rencana & kontrak (belum diimplementasikan).  
> **Acuan kode saat ini:** `main/` (Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, LangGraph TS).  
> **Dokumen terkait:** [`../AGENT-TOOL-UI-CONTRACT.md`](../AGENT-TOOL-UI-CONTRACT.md) §12, [`../ARCHITECTURE.md`](../ARCHITECTURE.md) §8 & §12, [`../SETUP-AWAL.md`](../SETUP-AWAL.md).

---

## Keputusan yang sudah dikunci

| Topik | Keputusan |
|---|---|
| Model data workspace | **4B relasional/ternormalisasi** — tiap domain punya tabel sendiri; JSONB hanya untuk payload turunan/opaque (lihat daftar pengecualian) |
| Database | **Supabase Postgres**; akses aplikasi lewat Drizzle ORM + driver `postgres` (server-only) |
| Auth | **Supabase Auth** (cookie session via `@supabase/ssr`); workspace diambil dari sesi, bukan dari body |
| File mentah | **Supabase Storage** bucket privat `business-files`; bytes asli tidak disimpan di Postgres |
| State agen | **`PostgresSaver`** (`@langchain/langgraph-checkpoint-postgres`) menggantikan `MemorySaver` |
| Kuota & admin | Limit per akun (`user_limits`), pemakaian harian/bulanan (`usage_daily`), audit perubahan limit (`limit_audit_log`), dashboard `/admin/users` |
| Deploy | **Vercel** (Next.js route handlers + server actions); Supabase transaction pooler untuk runtime, koneksi langsung/session untuk migration |
| Redis | **Tidak dipakai** untuk MVP. Kuota, lock, dan idempotensi diselesaikan di Postgres |
| Uang | `NUMERIC(14,2)` di DB, aritmetika `decimal.js`, pembulatan hanya di batas output |

## Tiga invariant utama

1. **Satu keputusan final per usulan.** `approval_decisions.action_id UNIQUE`; aksi diterapkan tepat sekali walau double-submit atau resume ganda.
2. **Audit benar-benar append-only.** `audit_logs` hanya INSERT (trigger menolak UPDATE/DELETE); undo menambah entri baru dengan `undo_of_audit_id UNIQUE`.
3. **Kuota & isolasi ditegakkan server + database.** Semua query workspace memakai `workspace_id` milik user sesi; kuota direservasi atomik sebelum panggilan LLM; DB mati = fail-closed (tidak fallback ke memori).

## Peta dokumen

| # | Dokumen | Isi |
|---|---|---|
| 00 | [README.md](./README.md) | Ringkasan keputusan, invariant, peta dokumen (file ini) |
| 01 | [01-KEPUTUSAN-DAN-LINGKUP.md](./01-KEPUTUSAN-DAN-LINGKUP.md) | Keputusan arsitektur, prinsip, ruang lingkup MVP, non-goal, glosarium, rekonsiliasi dengan dokumen lama |
| 02 | [02-TAHAPAN-IMPLEMENTASI.md](./02-TAHAPAN-IMPLEMENTASI.md) | Tahapan 0–7, urutan, estimasi, file yang disentuh, kriteria selesai per tahap |
| 03 | [03-SKEMA-DATABASE.md](./03-SKEMA-DATABASE.md) | ERD, DDL lengkap 22 tabel + tabel checkpointer, constraint, index, RLS, trigger, migration |
| 04 | [04-KONTRAK-API-DAN-ERROR.md](./04-KONTRAK-API-DAN-ERROR.md) | Kontrak endpoint, format error, SSE (`usage_updated`, `run_completed`), status code |
| 05 | [05-KONTRAK-REPOSITORY-DAN-MUTASI.md](./05-KONTRAK-REPOSITORY-DAN-MUTASI.md) | Read model `WorkspaceData`, interface repository, pemetaan fungsi lama → transaksi baru, aturan konkurensi |
| 06 | [06-KONTRAK-AUTH-KUOTA-DAN-PEMAKAIAN.md](./06-KONTRAK-AUTH-KUOTA-DAN-PEMAKAIAN.md) | Sesi, provisioning akun, tabel kuota, algoritma reserve/reconcile token, batas harian/bulanan, WIB |
| 07 | [07-KONTRAK-AGEN-CHECKPOINTER-DAN-OBSERVABILITY.md](./07-KONTRAK-AGEN-CHECKPOINTER-DAN-OBSERVABILITY.md) | `PostgresSaver`, `threads`, `agent_runs`, `tool_traces`, `user_answers`, interrupt/resume idempoten |
| 08 | [08-KONTRAK-FILE-STORAGE-DAN-PARSING.md](./08-KONTRAK-FILE-STORAGE-DAN-PARSING.md) | Bucket privat, path, upload, dedup SHA-256, mapping ulang dari Storage, transaksi baris & produk |
| 09 | [09-KONTRAK-DASHBOARD-ADMIN.md](./09-KONTRAK-DASHBOARD-ADMIN.md) | Halaman `/admin/users`, field, aksi server, otorisasi, audit limit |
| 10 | [10-OPERASIONAL-VERCEL-SUPABASE.md](./10-OPERASIONAL-VERCEL-SUPABASE.md) | Env var, pooling, migration, seed, backup, region, checklist deploy, runbook insiden |
| 11 | [11-PENGUJIAN-DAN-ACCEPTANCE.md](./11-PENGUJIAN-DAN-ACCEPTANCE.md) | Matriks uji, skenario wajib, acceptance per tahap & definition of done |
| 12 | [12-RISIKO-DAN-KEPUTUSAN-TERTUNDA.md](./12-RISIKO-DAN-KEPUTUSAN-TERTUNDA.md) | Risiko & mitigasi, keputusan yang sengaja ditunda, pertanyaan terbuka, catatan perubahan |

## Alur besar

```mermaid
flowchart LR
    U["Browser / UI Athena"] -->|"cookie sesi Supabase"| NEXT["Next.js 16 di Vercel<br/>route handlers + server actions"]
    NEXT --> AUTH["Supabase Auth"]
    NEXT -->|"Drizzle + driver postgres<br/>transaction pooler :6543"| PG["Supabase Postgres"]
    NEXT -->|"service role (server saja)"| STG["Supabase Storage<br/>bucket privat business-files"]
    NEXT -->|"LangGraph StateGraph"| DS["DeepSeek API"]
    NEXT -->|"PostgresSaver<br/>checkpoint per thread"| PG
    PG ---|"profiles, user_limits, usage_daily,<br/>workspaces, products, files, rows,<br/>datasets, canvases, actions, audit,<br/>threads, agent_runs, tool_traces"| PG
```

## Cara membaca untuk implementasi

1. Baca **01** untuk batas lingkup dan keputusan yang tidak boleh dilanggar.
2. Ikuti **02** sebagai urutan PR/tahap.
3. Saat menulis migration, ikuti **03**; saat menulis route, ikuti **04**; saat menulis service/repository, ikuti **05–08**; untuk admin ikuti **09**; sebelum deploy ikuti **10–11**.

## Perubahan yang disengaja terhadap kode saat ini

- ID entitas menjadi **UUID** (sebelumnya prefix seperti `act_`, `file_`, `sr_`); tool/API memvalidasi UUID.
- `workspaceId` tidak lagi diambil dari body request, melainkan dari sesi; jika dikirim, harus cocok dengan workspace milik user.
- ID workspace legacy `"default"` tidak dipakai; satu akun memiliki satu workspace (`workspaces.owner_id UNIQUE`) untuk MVP.
- `rawRows` tidak ada di Postgres/DTO; bytes asli di Storage dan dibaca ulang saat mapping.
- Audit & approval tidak ikut terhapus saat data workspace diganti; usulan terbuka dibatalkan, dataset lama dinonaktifkan.
- `seed_demo`/`muat_data_demo` hanya untuk workspace yang belum berisi data (mencegah kehilangan data tak sengaja).
