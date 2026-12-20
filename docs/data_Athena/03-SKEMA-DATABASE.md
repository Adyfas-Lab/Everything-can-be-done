# 03 — Skema Database 4B

Skema kanonik untuk PostgreSQL di Supabase. Nama tabel & kolom memakai **snake_case Inggris**; nilai enum domain mengikuti istilah yang sudah ada di kode/dokumen (`penjualan`, `income`, `diusulkan`, `diterapkan`, `ditolak`, `dibatalkan`, `setuju`, `ubah`, `tolak`). Dokumen ini adalah sumber kebenaran; perubahan skema wajib memperbarui dokumen ini dan migration.

> **Migration:** jangan memakai `drizzle-kit push` di produksi. Alur: `drizzle-kit generate` → review SQL → commit → `drizzle-kit migrate` dengan `DIRECT_URL` saat pre-deploy/CI. Tabel checkpointer LangGraph **bukan** bagian migration Drizzle (dibuat oleh `PostgresSaver.setup()`).

---

## 1. Prinsip skema

1. Semua tabel workspace memiliki `workspace_id` dan FK ke `workspaces(id)`; isolasi dicek server dan (defense-in-depth) RLS.
2. Uang: `NUMERIC(14,2)` (maks ±999.999.999.999,99). Persentase tarif: `NUMERIC(5,2)` dengan check 0–80.
3. Tanggal bisnis: `DATE` (kalender WIB, tanpa timezone). Waktu: `TIMESTAMPTZ`.
4. PK: `UUID` dengan `gen_random_uuid()`.
5. `updated_at` diisi oleh repository pada setiap UPDATE (tidak memakai trigger global agar perilaku eksplisit).
6. JSONB hanya untuk payload turunan/opaque (daftar tertutup di [01-KEPUTUSAN-DAN-LINGKUP.md](./01-KEPUTUSAN-DAN-LINGKUP.md)).
7. Audit & approval bersifat append-only/immutable, ditegakkan trigger database.

---

## 2. ERD

```mermaid
erDiagram
    PROFILES ||--|| USER_LIMITS : has
    PROFILES ||--o{ USAGE_DAILY : accumulates
    PROFILES ||--o{ LIMIT_AUDIT_LOG : audited
    PROFILES ||--o{ WORKSPACES : owns
    WORKSPACES ||--|| FEE_RULES : has
    WORKSPACES ||--o{ PRODUCTS : has
    WORKSPACES ||--o{ FILES : has
    FILES ||--o| FILE_MAPPINGS : mapped_by
    FILES ||--o{ SALES_ROWS : parses_to
    FILES ||--o{ INCOME_ROWS : parses_to
    WORKSPACES ||--o{ DATASETS : has
    WORKSPACES ||--|| CANVASES : has
    CANVASES ||--o{ CANVAS_WIDGETS : contains
    WORKSPACES ||--o{ THREADS : has
    WORKSPACES ||--o{ PENDING_ACTIONS : has
    THREADS ||--o{ PENDING_ACTIONS : produces
    PENDING_ACTIONS ||--o| APPROVAL_DECISIONS : decided_by
    PENDING_ACTIONS ||--o{ DRAFTS : produces
    WORKSPACES ||--o{ AUDIT_LOGS : records
    PENDING_ACTIONS ||--o{ AUDIT_LOGS : referenced
    AUDIT_LOGS ||--o| AUDIT_LOGS : undone_by
    THREADS ||--o{ AGENT_RUNS : executes
    AGENT_RUNS ||--o{ TOOL_TRACES : traces
    THREADS ||--o{ USER_ANSWERS : answers
```

---

## 3. DDL lengkap (22 tabel)

### 3.1 Identitas & kuota (global, tidak terikat workspace)

```sql
create extension if not exists pgcrypto;

-- Profil aplikasi, 1:1 dengan auth.users
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Limit per akun. Angka 0 berarti tidak boleh (bukan unlimited).
create table user_limits (
  user_id uuid primary key references profiles(id) on delete cascade,
  daily_tokens integer not null default 20000 check (daily_tokens >= 0),
  monthly_tokens integer not null default 200000 check (monthly_tokens >= 0),
  daily_runs integer not null default 50 check (daily_runs >= 0),
  max_output_tokens integer not null default 320 check (max_output_tokens between 16 and 4096),
  is_active boolean not null default true,
  updated_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Pemakaian agregat per hari WIB (day = YYYY-MM-DD Asia/Jakarta)
create table usage_daily (
  user_id uuid not null references profiles(id) on delete cascade,
  day date not null,
  tokens_in bigint not null default 0 check (tokens_in >= 0),
  tokens_out bigint not null default 0 check (tokens_out >= 0),
  runs integer not null default 0 check (runs >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index usage_daily_day_idx on usage_daily (day);

-- Audit perubahan limit oleh admin (append-only)
create table limit_audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete restrict,
  changed_by uuid not null references profiles(id) on delete restrict,
  before_value jsonb not null,
  after_value jsonb not null,
  reason text,
  created_at timestamptz not null default now()
);
create index limit_audit_log_user_idx on limit_audit_log (user_id, created_at desc);
```

### 3.2 Workspace & master data

```sql
-- Satu workspace per akun untuk MVP (owner_id unique).
create table workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete restrict,
  name text not null default 'Workspace Saya' check (length(trim(name)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Satu baris tarif per workspace.
create table fee_rules (
  workspace_id uuid primary key references workspaces(id) on delete cascade,
  channel text not null default 'Marketplace Default',
  fee_percent numeric(5,2) not null default 8 check (fee_percent >= 0 and fee_percent <= 80),
  fixed_fee numeric(14,2) not null default 0 check (fixed_fee >= 0),
  updated_at timestamptz not null default now()
);

-- Master produk; unik per workspace.
create table products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  hpp numeric(14,2) check (hpp is null or hpp >= 0),
  sale_price numeric(14,2) not null check (sale_price >= 0),
  previous_price numeric(14,2) check (previous_price is null or previous_price >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, name)
);
create index products_workspace_idx on products (workspace_id);
```

### 3.3 File, mapping, dan baris

```sql
create table files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  kind text not null check (kind in ('penjualan', 'income')),
  name text not null,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 5242880),
  storage_path text not null unique,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  row_count integer not null default 0 check (row_count >= 0 and row_count <= 5000),
  status text not null default 'terunggah' check (status in ('terunggah', 'terpetakan')),
  headers jsonb not null default '[]'::jsonb,
  column_profile jsonb not null default '[]'::jsonb,
  masked_sample jsonb not null default '[]'::jsonb,
  duplicate_rows_removed integer not null default 0 check (duplicate_rows_removed >= 0),
  conflict_rows integer not null default 0 check (conflict_rows >= 0),
  uploaded_by uuid not null references profiles(id) on delete restrict,
  uploaded_at timestamptz not null default now(),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, sha256)
);
create index files_workspace_idx on files (workspace_id, uploaded_at desc);

-- Mapping kolom aktif per file (field kanonik -> nama kolom sumber).
create table file_mappings (
  file_id uuid primary key references files(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  mapping jsonb not null,
  confirmed_by uuid references profiles(id) on delete set null,
  confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index file_mappings_workspace_idx on file_mappings (workspace_id);

-- Baris penjualan kanonik. Duplikat tetap disimpan dengan is_duplicate/excluded.
create table sales_rows (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  file_id uuid not null references files(id) on delete cascade,
  source_row_index integer not null check (source_row_index >= 1),
  order_id text not null,
  product text not null,
  qty integer not null check (qty > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  sale_date date not null,
  status text not null check (status in ('selesai', 'diproses', 'batal', 'retur')),
  row_hash text not null check (row_hash ~ '^[0-9a-f]{16}$'),
  is_duplicate boolean not null default false,
  excluded boolean not null default false,
  created_at timestamptz not null default now(),
  unique (file_id, source_row_index)
);
create index sales_rows_workspace_idx on sales_rows (workspace_id, excluded);
create index sales_rows_order_idx on sales_rows (workspace_id, order_id);
create index sales_rows_product_idx on sales_rows (workspace_id, product);

-- Baris income kanonik (duplikat identik sudah dibuang; konflik nilai tetap disimpan).
create table income_rows (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  file_id uuid not null references files(id) on delete cascade,
  source_row_index integer not null check (source_row_index >= 1),
  order_id text not null,
  net_amount numeric(14,2) not null,
  total_deduction numeric(14,2) check (total_deduction is null or total_deduction >= 0),
  payout_date date not null,
  is_refund boolean not null default false,
  row_hash text not null check (row_hash ~ '^[0-9a-f]{16}$'),
  created_at timestamptz not null default now(),
  unique (file_id, source_row_index)
);
create index income_rows_workspace_idx on income_rows (workspace_id, order_id);
```

> **Bytes asli tidak disimpan di Postgres.** `files.storage_path` menunjuk objek di bucket privat `business-files`; `row_count` adalah jumlah baris data hasil parsing (≤ 5000). `row_index` = urutan baris data 1-based (baris header tidak dihitung).

### 3.4 Dataset, kanvas

```sql
create table datasets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  kind text not null check (kind in ('estimasi', 'rekonsiliasi', 'strategi_harga', 'ringkasan_eksekutif')),
  version integer not null check (version >= 1),
  source_file_ids uuid[] not null default '{}',
  parameters jsonb not null default '{}'::jsonb,
  payload jsonb not null,
  is_active boolean not null default false,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (workspace_id, kind, version)
);
-- Tepat satu versi aktif per (workspace, kind)
create unique index datasets_one_active_per_kind
  on datasets (workspace_id, kind) where is_active;
create index datasets_workspace_idx on datasets (workspace_id, kind, version desc);

create table canvases (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references workspaces(id) on delete cascade,
  name text not null default 'Utama',
  template_id text check (template_id in ('estimasi_laba', 'rekonsiliasi_income', 'strategi_harga', 'ringkasan_eksekutif')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table canvas_widgets (
  id uuid primary key default gen_random_uuid(),
  canvas_id uuid not null references canvases(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  widget_key text not null check (length(trim(widget_key)) > 0),
  section text not null check (section in ('estimasi', 'sudah_pasti', 'perlu_ditindak')),
  type text not null check (type in ('kartu', 'tabel', 'grafik_batang', 'usulan')),
  title text not null,
  source_key text not null check (length(trim(source_key)) > 0),
  options jsonb not null default '{}'::jsonb,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (canvas_id, widget_key)
);
create index canvas_widgets_order_idx
  on canvas_widgets (workspace_id, canvas_id, position);
```

Catatan:
- `datasets.payload` berisi objek hasil engine apa adanya (camelCase, termasuk `versi` dan `createdAt`). Saat hydrate, `versi` diambil dari kolom `version` dan `createdAt` dari `created_at` (selalu disinkronkan).
- `datasets.parameters` menyimpan input reproduksi (tarif, target margin, toleransi, versi dataset rujukan, id file sumber). `source_file_ids` memudahkan penelusuran tanpa join array.
- `canvas_widgets.source_key` wajib ada di `SUMBER_VALID` (`lib/analysis/templates.ts`); validasi allowlist di kode. `widget_key` = `CanvasWidgetSpec.id` (mis. `w_exec_kpi`); `id` DB tidak dikirim ke klien kecuali perlu.
- `canvases.template_id` boleh NULL sebelum template dipilih; DTO memakai fallback `"ringkasan_eksekutif"` seperti perilaku awal.

### 3.5 Percakapan, HITL, audit

```sql
create table threads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  title text not null default 'Percakapan Baru',
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index threads_workspace_idx on threads (workspace_id, updated_at desc);

create table pending_actions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  thread_id uuid references threads(id) on delete set null,
  kind text not null check (kind in ('perbarui_tarif_potongan', 'usulkan_harga_baru', 'buat_draf_komplain')),
  target text not null,
  parameters jsonb not null default '{}'::jsonb,
  final_parameters jsonb,
  reason text not null,
  evidence jsonb not null default '{}'::jsonb,
  preview text not null,
  status text not null default 'diusulkan' check (status in ('diusulkan', 'diterapkan', 'ditolak', 'dibatalkan')),
  note text,
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  updated_at timestamptz not null default now()
);
-- Maksimal satu usulan terbuka per (workspace, jenis, target)
create unique index pending_actions_one_open_per_target
  on pending_actions (workspace_id, kind, target) where status = 'diusulkan';
create index pending_actions_workspace_idx on pending_actions (workspace_id, status, created_at desc);

-- Keputusan final: satu per usulan, tidak bisa diubah/dihapus.
create table approval_decisions (
  id uuid primary key default gen_random_uuid(),
  action_id uuid not null unique references pending_actions(id) on delete restrict,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  decided_by uuid not null references profiles(id) on delete restrict,
  decision text not null check (decision in ('setuju', 'ubah', 'tolak')),
  final_parameters jsonb,
  note text,
  decided_at timestamptz not null default now()
);
create index approval_decisions_workspace_idx on approval_decisions (workspace_id, decided_at desc);

create table drafts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  target text not null,
  content text not null,
  archived boolean not null default false,
  source_action_id uuid references pending_actions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index drafts_workspace_idx on drafts (workspace_id, archived, created_at desc);

-- Audit append-only. Undo = baris baru dengan undo_of_audit_id menunjuk baris asal.
create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete restrict,
  actor text not null check (actor in ('agen', 'user', 'sistem')),
  actor_id uuid references profiles(id) on delete set null,
  action text not null,
  target text not null,
  before_value jsonb,
  after_value jsonb,
  ref_action_id uuid references pending_actions(id) on delete set null,
  undo_snapshot jsonb,
  undo_of_audit_id uuid unique references audit_logs(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (undo_of_audit_id is null or undo_of_audit_id <> id)
);
create index audit_logs_workspace_idx on audit_logs (workspace_id, created_at desc);
create index audit_logs_action_idx on audit_logs (workspace_id, ref_action_id);

create table agent_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  thread_id uuid not null references threads(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete restrict,
  mode text not null check (mode in ('message', 'resume')),
  model text,
  status text not null check (status in ('running', 'completed', 'interrupted', 'failed', 'quota_exceeded', 'cancelled')),
  tokens_in integer not null default 0 check (tokens_in >= 0),
  tokens_out integer not null default 0 check (tokens_out >= 0),
  error_code text,
  error_message text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
-- Satu run aktif per thread
create unique index agent_runs_one_running_per_thread
  on agent_runs (thread_id) where status = 'running';
create index agent_runs_workspace_idx on agent_runs (workspace_id, started_at desc);
create index agent_runs_user_idx on agent_runs (user_id, started_at desc);

create table tool_traces (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  thread_id uuid references threads(id) on delete set null,
  run_id uuid not null references agent_runs(id) on delete cascade,
  trace_id text not null unique,
  tool_name text not null,
  args_summary text not null default '-',
  result_summary text,
  status text not null check (status in ('running', 'ok', 'rejected', 'error')),
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  error_message text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index tool_traces_run_idx on tool_traces (run_id);
create index tool_traces_workspace_idx on tool_traces (workspace_id, created_at desc);

create table user_answers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  thread_id uuid not null references threads(id) on delete cascade,
  question_id text not null,
  field text not null,
  answer jsonb not null,
  answered_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (thread_id, question_id)
);
create index user_answers_thread_idx on user_answers (thread_id, created_at);
```

### 3.6 Tabel checkpointer LangGraph (di luar Drizzle)

Dibuat oleh `PostgresSaver.setup()` dari `@langchain/langgraph-checkpoint-postgres` pada schema `public` (default) atau schema terpisah bila didukung versi library (verifikasi saat instalasi):

- `checkpoint_migrations`
- `checkpoints`
- `checkpoint_blobs`
- `checkpoint_writes`

Aturan:
- Jangan menulis DDL tabel ini di `lib/db/schema` atau migration Drizzle.
- Nama/struktur mengikuti versi library; upgrade library → jalankan `setup()` lagi (idempotent).
- Konfigurasi `thread_id` = `threads.id` (string UUID). Checkpointer tidak menyimpan data lintas workspace; otorisasi thread dilakukan sebelum `invoke/resume`.
- Retensi: checkpoint lama boleh dibersihkan manual/berkala (mis. thread > 90 hari); jangan hapus saat thread masih menjadi target resume.

---

## 4. Trigger & aturan integritas tambahan

```sql
-- Tolak UPDATE/DELETE pada tabel append-only/immutable, untuk semua role.
create or replace function prevent_row_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Tabel % bersifat append-only/immutable: operasi % ditolak', tg_table_name, tg_op
    using errcode = 'P0001';
end;
$$;

create trigger audit_logs_no_update_delete
  before update or delete on audit_logs
  for each row execute function prevent_row_mutation();

create trigger approval_decisions_no_update_delete
  before update or delete on approval_decisions
  for each row execute function prevent_row_mutation();

create trigger limit_audit_log_no_update_delete
  before update or delete on limit_audit_log
  for each row execute function prevent_row_mutation();
```

Konsekuensi yang harus dipatuhi kode:
- Undo **tidak** meng-update `audit_logs`; ia meng-insert baris baru dengan `undo_of_audit_id`. Status `undoneAt` di DTO dihitung dari `created_at` baris undo.
- Koreksi keputusan approval tidak didukung; kesalahan ditangani lewat undo (entri audit baru), bukan mengubah `approval_decisions`.
- Migrasi yang perlu mengubah struktur `audit_logs` harus men-drop trigger secara eksplisit dalam migration (dan itu keputusan sadar, bukan operasi rutin).
- `pool_audit`/delete workspace: FK `audit_logs.workspace_id on delete restrict` mencegah hard-delete workspace yang punya audit; penghapusan workspace (bila nanti dibutuhkan) harus lewat kebijakan retensi khusus.

Trigger/constraint lain yang menjaga invariant:
- `pending_actions_one_open_per_target` → duplikasi usulan dengan `(kind, target)` sama saat status `diusulkan` ditolak/tiarai (repository mengembalikan baris existing).
- `datasets_one_active_per_kind` → hanya satu dataset aktif per jenis.
- `approval_decisions.action_id UNIQUE` → satu keputusan final per aksi.
- `agent_runs_one_running_per_thread` → satu run aktif per thread.
- `audit_logs.undo_of_audit_id UNIQUE` → satu undo per entri audit.
- FK `approval_decisions.action_id ON DELETE RESTRICT` → aksi yang sudah diputuskan tidak bisa dihapus.
- FK `files`/`sales_rows`/`income_rows` cascade dalam workspace → penggantian baris oleh mapping dilakukan eksplisit dalam transaksi (bukan mengandalkan cascade tak sengaja).

---

## 5. Index & alasan

| Index | Tujuan |
|---|---|
| `usage_daily` PK `(user_id, day)` | Cek limit harian & agregat bulanan per user (≤ 31 baris/bulan) |
| `usage_daily_day_idx` | Job admin/agregat per hari (opsional) |
| `limit_audit_log_user_idx` | Riwayat perubahan limit per user |
| `datasets_one_active_per_kind` | Resolver kanvas hanya membaca satu versi aktif/kind |
| `datasets (workspace_id, kind, version desc)` | Ambil versi terakhir & audit historis |
| `pending_actions_workspace_idx` | Daftar usulan di snapshot workspace/UI |
| `pending_actions_one_open_per_target` | Idempotensi usulan terbuka |
| `approval_decisions (workspace_id, decided_at desc)` | Riwayat keputusan/audit |
| `audit_logs (workspace_id, created_at desc)` | Feed audit terbaru |
| `sales_rows/income_rows` per workspace/order/product | Recompute engine per workspace, query laporan |
| `agent_runs (workspace_id, started_at desc)` / `(user_id, started_at desc)` | Observability & pemakaian |
| `tool_traces (run_id)` / `(workspace_id, created_at desc)` | Debug per run / audit tool |
| `threads (workspace_id, updated_at desc)` | Daftar percakapan |
| `canvas_widgets (workspace_id, canvas_id, position)` | Render kanvas berurutan |

Belum diindex (sengaja): kolom `jsonb` (tidak ada query JSONB di MVP), `products.name` sudah tercakup unique `(workspace_id, name)`.

---

## 6. Row Level Security (defense-in-depth)

**Penting:** koneksi Drizzle memakai role pemilik tabel/service role sehingga **melewati RLS**. RLS di bawah melindungi akses yang memakai Supabase client dengan JWT user (`anon`/`authenticated`) atau role non-owner. Penegakan utama tetap di server (cek `workspace_id` milik sesi di setiap query/service). Jangan mengekspos tabel ke PostgREST untuk ditulis browser.

```sql
-- Helper ownership workspace (SECURITY DEFINER agar tidak rekursif)
create or replace function public.is_workspace_owner(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspaces w
    where w.id = p_workspace_id and w.owner_id = auth.uid()
  );
$$;
revoke all on function public.is_workspace_owner(uuid) from public;
grant execute on function public.is_workspace_owner(uuid) to authenticated;

-- Enable RLS untuk semua tabel aplikasi
alter table profiles enable row level security;
alter table user_limits enable row level security;
alter table usage_daily enable row level security;
alter table limit_audit_log enable row level security;
alter table workspaces enable row level security;
alter table fee_rules enable row level security;
alter table products enable row level security;
alter table files enable row level security;
alter table file_mappings enable row level security;
alter table sales_rows enable row level security;
alter table income_rows enable row level security;
alter table datasets enable row level security;
alter table canvases enable row level security;
alter table canvas_widgets enable row level security;
alter table threads enable row level security;
alter table pending_actions enable row level security;
alter table approval_decisions enable row level security;
alter table drafts enable row level security;
alter table audit_logs enable row level security;
alter table agent_runs enable row level security;
alter table tool_traces enable row level security;
alter table user_answers enable row level security;
```

Policy ringkas:

```sql
-- Profil & kuota: user hanya bisa membaca miliknya sendiri.
create policy profiles_select_own on profiles
  for select to authenticated using (id = auth.uid());

create policy user_limits_select_own on user_limits
  for select to authenticated using (user_id = auth.uid());

create policy usage_daily_select_own on usage_daily
  for select to authenticated using (user_id = auth.uid());

create policy limit_audit_select_own on limit_audit_log
  for select to authenticated using (user_id = auth.uid());

-- Workspace milik sendiri
create policy workspaces_select_own on workspaces
  for select to authenticated using (owner_id = auth.uid());
create policy workspaces_update_own on workspaces
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Tabel ber-workspace_id: SELECT + tulis hanya untuk pemilik workspace.
-- (INSERT/UPDATE/DELETE policy dibuat dengan pola yang sama; audit & approval hanya SELECT+INSERT.)
do $$
declare
  t text;
  workspace_tables text[] := array[
    'fee_rules','products','files','file_mappings','sales_rows','income_rows',
    'datasets','canvases','canvas_widgets','threads','pending_actions','drafts',
    'agent_runs','tool_traces','user_answers'
  ];
begin
  foreach t in array workspace_tables loop
    execute format(
      'create policy %I on %I for select to authenticated using (public.is_workspace_owner(workspace_id))',
      t || '_select_owner', t);
    execute format(
      'create policy %I on %I for insert to authenticated with check (public.is_workspace_owner(workspace_id))',
      t || '_insert_owner', t);
    execute format(
      'create policy %I on %I for update to authenticated using (public.is_workspace_owner(workspace_id)) with check (public.is_workspace_owner(workspace_id))',
      t || '_update_owner', t);
    execute format(
      'create policy %I on %I for delete to authenticated using (public.is_workspace_owner(workspace_id))',
      t || '_delete_owner', t);
  end loop;

  -- approval_decisions: hanya SELECT + INSERT (immutable)
  execute 'create policy approval_decisions_select_owner on approval_decisions for select to authenticated using (public.is_workspace_owner(workspace_id))';
  execute 'create policy approval_decisions_insert_owner on approval_decisions for insert to authenticated with check (public.is_workspace_owner(workspace_id) and decided_by = auth.uid())';

  -- audit_logs: hanya SELECT + INSERT (append-only)
  execute 'create policy audit_logs_select_owner on audit_logs for select to authenticated using (public.is_workspace_owner(workspace_id))';
  execute 'create policy audit_logs_insert_owner on audit_logs for insert to authenticated with check (public.is_workspace_owner(workspace_id))';
end;
$$;
```

Catatan RLS:
- Policy di atas adalah contoh baseline; role aplikasi (`service`/owner) tetap memakai jalur server dengan pengecekan eksplisit.
- Tidak ada policy tulis untuk `profiles`, `user_limits`, `usage_daily`, `limit_audit_log`; perubahan limit hanya lewat server action admin.
- Admin **tidak** mendapat policy lintas workspace; halaman admin membaca agregat usage via server (bukan lewat Supabase client user).
- Storage bucket `business-files` privat; bila klien perlu akses langsung (mis. signed upload), tambahkan policy pada `storage.objects` dengan pola `public.is_workspace_owner((storage.foldername(name))[1]::uuid)` untuk bucket tersebut. Untuk MVP, upload/unduh lewat server (service role) sehingga tidak perlu policy Storage client.

---

## 7. Strategi migration

1. `main/lib/db/schema/*.ts` dipecah per grup: `identity.ts`, `quota.ts`, `workspace.ts`, `files.ts`, `datasets.ts`, `hitl.ts`, `observability.ts`; digabung di `index.ts` (dipakai Drizzle & tipe).
2. `drizzle-kit generate` → file SQL di `main/drizzle/NNNN_nama.sql`; review wajib untuk:
   - partial unique index (`where`), check constraint, FK `on delete` (Drizzle terkadang perlu ditulis manual di SQL migration);
   - trigger append-only (`prevent_row_mutation` + 3 trigger) ditambahkan sebagai SQL manual di migration yang sama atau migration berikutnya (Drizzle tidak men-generate function/trigger);
   - RLS & policy ditambahkan sebagai SQL manual pada migration hardening.
3. Migration dijalankan berurutan; `drizzle-kit migrate` mencatat di tabel `drizzle.__drizzle_migrations`.
4. Larangan:
   - Jangan mengedit migration yang sudah diterapkan di environment bersama; buat migration baru.
   - Jangan menjalankan migration dari runtime function Vercel atau `build` command.
   - Jangan memakai `drizzle-kit push` ke Supabase bersama.
5. Rollback: migration bersifat forward-only. Untuk rollback darurat, siapkan SQL manual terdokumentasi atau restore dari backup/PITR; perubahan breaking (drop/rename) harus dua langkah (add → backfill → switch → drop).
6. Cek drift: `drizzle-kit generate` setelah migration final harus menghasilkan "No schema changes"; `drizzle-kit check` lulus di CI.
7. Tabel checkpointer tidak ikut `drizzle-kit`; pastikan `schema` Drizzle tidak mendefinisikannya. `drizzle-kit generate` tidak membandingkan tabel di luar `schema.ts`, tetapi verifikasi `drizzle-kit check` tidak mengeluh.

---

## 8. Keputusan skema yang sengaja diambil (dan alasannya)

| Keputusan | Alternatif | Alasan |
|---|---|---|
| `workspaces.owner_id UNIQUE` | banyak workspace per user + tabel member | MVP satu akun satu workspace; menyederhanakan otorisasi & UI. Dilonggarkan nanti dengan migration + `workspace_members` |
| `canvases.workspace_id UNIQUE` | banyak canvas per workspace | Kode sekarang satu `activeTemplateId` + satu daftar widget per workspace; cukup satu canvas default |
| `audit_logs.undo_of_audit_id` (bukan `undone_at`) | kolom `undone_at` di-update | Menjaga audit benar-benar append-only; keunikan mencegah undo ganda |
| `approval_decisions.action_id UNIQUE` + trigger immutable | hanya validasi kode | Double-submit dan perubahan keputusan dicegah di DB |
| `pending_actions.thread_id` nullable | wajib thread | Usulan bisa dibuat dari seed/template/HTTP tanpa thread |
| `datasets.payload` JSONB | tabel kolom per metrik | Payload berversi & panjang; JSONB menyimpan output engine apa adanya untuk audit reproduktif |
| `files` metadata JSONB | tabel kolom profil | Profil kolom & sampel masking adalah metadata fleksibel, bukan entitas relasional |
| `tool_traces` ringkasan teks | args/result JSONB | Menghindari penyimpanan argumen mentah/PII dan menjaga tabel ramping |
| `income_rows` tanpa baris duplikat identik | simpan semua + flag | Engine & `applyColumnMapping` lama sudah membuang duplikat identik; jumlah duplikat dicatat di `files.duplicate_rows_removed` |
| `sales_rows.qty > 0` | biarkan 0/negatif | Invarian domain; validasi mapping menolak baris qty ≤ 0 dengan pesan jelas (perubahan validasi yang disengaja) |
