# DATA MODEL — Supabase Postgres, Drizzle, RLS

| Field | Isi |
|---|---|
| Status | Skema aktual + DDL target canvas |
| ORM | Drizzle ORM `0.45.4` (`drizzle-kit` untuk generate/migrate) |
| Database | Supabase Postgres |
| Lokasi skema | `main/lib/db/schema/*.ts` → diekspor lewat `schema/index.ts` |
| Migrasi | `main/drizzle/*.sql` |

Dokumen ini menjelaskan seluruh tabel, relasi, constraint, RLS, dan migrasi dari model lama ke model multi-frame. **Semua data bisnis wajib terikat `workspace_id`** dan setiap query aplikasi wajib memfilter `workspace_id`.

---

## 1. ERD (Target)

```mermaid
erDiagram
  profiles ||--|| user_limits : has
  profiles ||--|| workspaces : owns
  profiles ||--o{ usage_daily : uses
  profiles ||--o{ limit_audit_log : changes
  workspaces ||--|| fee_rules : has
  workspaces ||--o{ products : contains
  workspaces ||--o{ files : contains
  workspaces ||--o{ datasets : contains
  workspaces ||--o{ canvases : contains
  workspaces ||--o{ threads : contains
  workspaces ||--o{ pending_actions : contains
  workspaces ||--o{ audit_logs : contains
  workspaces ||--o{ agent_runs : contains
  workspaces ||--o{ canvas_components : contains
  workspaces ||--o{ canvas_links : contains
  profiles ||--o{ files : uploads
  profiles ||--o{ agent_runs : starts
  files ||--o{ file_mappings : mapped_by
  files ||--o{ sales_rows : parses
  files ||--o{ income_rows : parses
  datasets ||--o{ canvases : "referenced by source_key (logical)"
  canvases ||--o{ canvas_components : holds
  canvas_components ||--o{ canvas_links : source
  canvas_components ||--o{ canvas_links : target
  threads ||--o{ pending_actions : proposes
  pending_actions ||--o| approval_decisions : decided_by
  pending_actions ||--o{ drafts : produces
  agent_runs ||--o{ tool_traces : records
  threads ||--o{ user_answers : answers
```

Catatan: relasi `datasets` ke komponen bersifat logis lewat `source_key` (bukan FK), karena `source_key` adalah kunci sumber yang di-resolve oleh `lib/ai-ui/resolver.ts`.

---

## 2. Tabel Aktual (22 Tabel)

### 2.1 Identity & Kuota

| Tabel | Kolom utama | Constraint penting |
|---|---|---|
| `profiles` | `id uuid PK → auth.users(id) cascade`, `email text not null`, `role text default 'user'`, `created_at`, `updated_at` | `role in ('user','admin')` |
| `user_limits` | `user_id uuid PK → profiles.id cascade`, `daily_tokens int default 20000`, `monthly_tokens int default 200000`, `daily_runs int default 50`, `max_output_tokens int default 320`, `is_active bool default true`, `updated_by uuid → profiles.id set null`, `created_at`, `updated_at` | `daily_tokens >= 0`, `monthly_tokens >= 0`, `daily_runs >= 0`, `max_output_tokens between 16 and 4096` |
| `usage_daily` | `user_id uuid`, `day date`, `tokens_in bigint default 0`, `tokens_out bigint default 0`, `runs int default 0`, `updated_at` | PK `(user_id, day)`; nilai ≥ 0 |
| `limit_audit_log` | `id uuid PK`, `user_id → profiles.id restrict`, `changed_by → profiles.id restrict`, `before_value jsonb`, `after_value jsonb`, `reason text`, `created_at` | index `(user_id, created_at desc)` |

### 2.2 Workspace & Master

| Tabel | Kolom utama | Constraint penting |
|---|---|---|
| `workspaces` | `id uuid PK`, `owner_id uuid unique → auth.users.id restrict`, `name text default 'Workspace Saya'`, `created_at`, `updated_at` | `length(trim(name)) > 0` |
| `fee_rules` | `workspace_id uuid PK → workspaces.id cascade`, `channel text default 'Marketplace Default'`, `fee_percent numeric(5,2) default 8`, `fixed_fee numeric(14,2) default 0`, `updated_at` | `fee_percent 0..80`, `fixed_fee >= 0` |
| `products` | `id uuid PK`, `workspace_id → workspaces.id cascade`, `name text`, `hpp numeric(14,2) null`, `sale_price numeric(14,2)`, `previous_price numeric(14,2) null`, `created_at`, `updated_at` | unique `(workspace_id, name)`; `name` non-kosong; `hpp/sale_price/previous_price >= 0` bila ada |

### 2.3 File & Baris Data

| Tabel | Kolom utama | Constraint penting |
|---|---|---|
| `files` | `id uuid PK`, `workspace_id → workspaces.id cascade`, `kind text` (`penjualan`/`income`), `name`, `mime_type`, `size_bytes int`, `storage_path text unique`, `sha256 text` (64 hex), `row_count int`, `status text` (`terunggah`/`terpetakan`), `headers jsonb`, `column_profile jsonb`, `masked_sample jsonb`, `duplicate_rows_removed int`, `conflict_rows int`, `uploaded_by → profiles.id restrict`, `uploaded_at`, `confirmed_at`, `created_at`, `updated_at` | unique `(workspace_id, sha256)`; `size_bytes > 0 and <= 5242880`; `row_count 0..5000`; index `(workspace_id, uploaded_at desc)` |
| `file_mappings` | `file_id uuid PK → files.id cascade`, `workspace_id → workspaces.id cascade`, `mapping jsonb`, `confirmed_by → profiles.id set null`, `confirmed_at`, `created_at`, `updated_at` | index `workspace_id` |
| `sales_rows` | `id uuid PK`, `workspace_id`, `file_id → files.id cascade`, `source_row_index int`, `order_id`, `product`, `qty int`, `unit_price numeric(14,2)`, `sale_date date`, `status text` (`selesai`/`diproses`/`batal`/`retur`), `row_hash text` (16 hex), `is_duplicate bool`, `excluded bool`, `created_at` | unique `(file_id, source_row_index)`; `qty > 0`; `unit_price >= 0`; index `(workspace_id, excluded)`, `(workspace_id, order_id)`, `(workspace_id, product)` |
| `income_rows` | `id uuid PK`, `workspace_id`, `file_id → files.id cascade`, `source_row_index int`, `order_id`, `net_amount numeric(14,2)`, `total_deduction numeric(14,2) null`, `payout_date date`, `is_refund bool`, `row_hash text` (16 hex), `created_at` | unique `(file_id, source_row_index)`; `total_deduction` null atau ≥ 0; index `(workspace_id, order_id)` |

### 2.4 Dataset & Kanvas (Aktual)

| Tabel | Kolom utama | Constraint penting |
|---|---|---|
| `datasets` | `id uuid PK`, `workspace_id`, `kind text` (`estimasi`/`rekonsiliasi`/`strategi_harga`/`ringkasan_eksekutif`), `version int`, `source_file_ids uuid[]`, `parameters jsonb`, `payload jsonb`, `is_active bool`, `created_by → profiles.id set null`, `created_at` | unique `(workspace_id, kind, version)`; unique index parsial satu aktif per `(workspace_id, kind)`; `version >= 1` |
| `canvases` (aktual) | `id uuid PK`, `workspace_id uuid unique → workspaces.id cascade`, `name text default 'Utama'`, `template_id text null`, `created_at`, `updated_at` | `template_id in ('estimasi_laba','rekonsiliasi_income','strategi_harga','ringkasan_eksekutif')`; **unik per workspace** |
| `canvas_widgets` (aktual) | `id uuid PK`, `canvas_id → canvases.id cascade`, `workspace_id`, `widget_key`, `section`, `type`, `title`, `source_key`, `options jsonb`, `position int`, `created_at`, `updated_at` | unique `(canvas_id, widget_key)`; `type in ('kartu','tabel','grafik_batang','usulan')`; `section in ('estimasi','sudah_pasti','perlu_ditindak')`; `position >= 0` |

### 2.5 HITL & Audit

| Tabel | Kolom utama | Constraint penting |
|---|---|---|
| `threads` | `id uuid PK`, `workspace_id`, `title default 'Percakapan Baru'`, `status` (`active`/`archived`), `created_at`, `updated_at` | index `(workspace_id, updated_at desc)` |
| `pending_actions` | `id uuid PK`, `workspace_id`, `thread_id → threads.id set null`, `kind`, `target`, `parameters jsonb`, `final_parameters jsonb null`, `reason`, `evidence jsonb`, `preview`, `status` (`diusulkan`/`diterapkan`/`ditolak`/`dibatalkan`), `note`, `created_at`, `applied_at`, `updated_at` | `kind in ('perbarui_tarif_potongan','usulkan_harga_baru','buat_draf_komplain')`; unique parsial `(workspace_id, kind, target)` untuk status `diusulkan`; status check |
| `approval_decisions` | `id uuid PK`, `action_id uuid unique → pending_actions.id restrict`, `workspace_id`, `decided_by → profiles.id restrict`, `decision` (`setuju`/`ubah`/`tolak`), `final_parameters jsonb`, `note`, `decided_at` | index `(workspace_id, decided_at desc)` |
| `drafts` | `id uuid PK`, `workspace_id`, `target`, `content`, `archived bool`, `source_action_id → pending_actions.id set null`, `created_at`, `updated_at` | index `(workspace_id, archived, created_at desc)` |
| `audit_logs` | `id uuid PK`, `workspace_id`, `actor` (`agen`/`user`/`sistem`), `actor_id → profiles.id set null`, `action`, `target`, `before_value jsonb`, `after_value jsonb`, `ref_action_id → pending_actions.id set null`, `undo_snapshot jsonb`, `undo_of_audit_id uuid unique → audit_logs.id restrict`, `created_at` | `undo_of_audit_id <> id`; index `(workspace_id, created_at desc)`, `(workspace_id, ref_action_id)` |

### 2.6 Observability

| Tabel | Kolom utama | Constraint penting |
|---|---|---|
| `agent_runs` | `id uuid PK`, `workspace_id`, `thread_id`, `user_id`, `mode` (`message`/`resume`), `model`, `status` (`running`/`completed`/`interrupted`/`failed`/`quota_exceeded`/`cancelled`), `tokens_in`, `tokens_out`, `error_code`, `error_message`, `started_at`, `finished_at` | unique parsial satu `running` per `thread_id`; index `(workspace_id, started_at desc)`, `(user_id, started_at desc)` |
| `tool_traces` | `id uuid PK`, `workspace_id`, `thread_id`, `run_id → agent_runs.id cascade`, `trace_id text unique`, `tool_name`, `args_summary`, `result_summary`, `status` (`running`/`ok`/`rejected`/`error`), `duration_ms int null`, `error_message`, `created_at`, `finished_at` | `duration_ms >= 0`; index `run_id`, `(workspace_id, created_at desc)` |
| `user_answers` | `id uuid PK`, `workspace_id`, `thread_id → threads.id cascade`, `question_id`, `field`, `answer jsonb`, `answered_by → profiles.id set null`, `created_at` | unique `(thread_id, question_id)`; index `(thread_id, created_at)` |

---

## 3. Target Skema Kanvas Multi-Frame

File target: `main/lib/db/schema/workspace.ts` (atau pecah `canvas.ts` yang diekspor di `schema/index.ts`).

### 3.1 `canvases` (ubah)

```sql
-- Hapus unique workspace_id dan template_id dari kanvas lama
alter table canvases drop constraint if exists canvases_workspace_id_unique; -- nama constraint aktual dicek via drizzle/migrasi
alter table canvases drop constraint if exists canvases_template_id_check;
alter table canvases drop column template_id;

alter table canvases
  add column description text,
  add column position integer not null default 0,
  add column created_by uuid references profiles(id) on delete set null;

alter table canvases
  add constraint canvases_name_check check (length(trim(name)) > 0),
  add constraint canvases_position_check check (position >= 0);

create index canvases_workspace_idx on canvases (workspace_id, position, created_at);
```

**Pemetaan nama kolom DB → kontrak JSON/API** (dipakai konsisten di seluruh dokumen):
- `canvases.name` → `nama`, `canvases.description` → `deskripsi`, `canvases.position` → `urutan`.
- `canvas_components.position` → `urutan`, `canvas_components.size` → `ukuran`, `canvas_components.component_type` → `component_type`, `canvas_components.title` → `title`, `canvas_components.source_key` → `source_key`.
- `canvas_links` sudah memakai nama yang sama dengan API (`source_component_id`, `source_port`, `target_component_id`, `target_port`, plus `source_canvas_id`/`target_canvas_id` turunan saat resolve).
- `created_at`/`updated_at` dikirim sebagai string ISO.

### 3.2 `canvas_components` (baru)

```sql
create table canvas_components (
  id uuid primary key default gen_random_uuid(),
  canvas_id uuid not null references canvases(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  component_type text not null,
  title text not null,
  source_key text,
  props jsonb not null default '{}'::jsonb,
  input_value jsonb,
  position integer not null default 0,
  size text not null default 'setengah',
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint canvas_components_type_check check (component_type in (
    'metric_card','table','bar_chart','line_chart','comparison',
    'finding_list','insight','action_proposal','source_detail','input_field'
  )),
  constraint canvas_components_title_check check (length(trim(title)) > 0),
  constraint canvas_components_source_check check (
    source_key is null or length(trim(source_key)) > 0
  ),
  constraint canvas_components_input_only check (
    component_type = 'input_field' or input_value is null
  ),
  constraint canvas_components_input_value_type check (
    input_value is null or jsonb_typeof(input_value) in ('number','string')
  ),
  constraint canvas_components_position_check check (position >= 0),
  constraint canvas_components_size_check check (size in ('penuh','setengah','sepertiga'))
);

create index canvas_components_canvas_order_idx
  on canvas_components (canvas_id, position);
create index canvas_components_workspace_idx
  on canvas_components (workspace_id);

-- Satu posisi unik per frame (opsional; service menormalkan ulang posisi)
create unique index canvas_components_canvas_position_unique
  on canvas_components (canvas_id, position);
```

Catatan:
- `source_key` nullable: wajib untuk komponen ber-source; `null` untuk `input_field`, dan boleh `null` untuk `metric_card`/`comparison` yang hanya menerima link.
- `input_value` hanya untuk `input_field`; nilainya `null` (kosong), angka JSON (`number`), atau string. Validasi tipe/rentang/opsi tetap di service (`set_input_value`) sesuai `props.input_type`.
- `position` adalah urutan 0-based dalam frame; service menormalkan ulang setelah insert/hapus/pindah.
- `size` adalah hint ukuran; layout responsif dihitung resolver.

### 3.3 `canvas_links` (baru)

```sql
create table canvas_links (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  source_component_id uuid not null references canvas_components(id) on delete cascade,
  source_port text not null,
  target_component_id uuid not null references canvas_components(id) on delete cascade,
  target_port text not null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint canvas_links_ports_check check (
    length(trim(source_port)) > 0 and length(trim(target_port)) > 0
  ),
  constraint canvas_links_no_self check (source_component_id <> target_component_id),
  constraint canvas_links_unique_edge unique (
    source_component_id, source_port, target_component_id, target_port
  ),
  constraint canvas_links_one_incoming unique (target_component_id, target_port)
);

create index canvas_links_workspace_idx on canvas_links (workspace_id);
create index canvas_links_source_idx on canvas_links (source_component_id);
create index canvas_links_target_idx on canvas_links (target_component_id);
```

Catatan:
- Unique `canvas_links_one_incoming` menjamin satu port target maksimal satu link masuk.
- Siklus tidak bisa dijamin hanya oleh constraint SQL; service wajib memeriksa DAG dalam transaksi sebelum insert (bisa ditambah trigger opsional di masa depan, tetapi service tetap validasi utama).
- Service wajib memastikan `source_component_id` dan `target_component_id` berada di workspace yang sama dengan `workspace_id` link (dan workspace pengguna). Pertimbangkan validasi aplikasi + test; FK komposit dapat ditambahkan jika diperlukan.

### 3.4 Perubahan Tabel Lain

- `canvas_widgets` dihapus setelah migrasi data (lihat bagian 5).
- Tidak ada perubahan pada `datasets`, `files`, `sales_rows`, `income_rows`, `products`, `fee_rules`, `threads`, HITL, observability, dan kuota untuk fase tooling ini.
- `agent_runs`/`tool_traces` tetap mencatat tool kanvas baru tanpa perubahan kolom.

---

## 4. RLS & Isolasi

### 4.1 Pola Aktual (pertahankan)

- Fungsi `public.is_workspace_owner(p_workspace_id uuid)` (security definer) mengecek `workspaces.owner_id = auth.uid()`.
- Tabel milik user (`profiles`, `user_limits`, `usage_daily`, `limit_audit_log`) hanya boleh dibaca/diubah pemiliknya via policy `auth.uid()`.
- Tabel ber-`workspace_id` (files, mappings, sales/income rows, datasets, canvases, threads, pending actions, drafts, audit logs, agent runs, traces, answers) memiliki policy select/insert/update/delete untuk role `authenticated` dengan syarat `is_workspace_owner(workspace_id)`.
- `approval_decisions`: select owner; insert owner dan `decided_by = auth.uid()`.
- Drizzle terhubung dengan kredensial table owner (melewati RLS), sehingga **backend wajib tetap memfilter `workspace_id` secara eksplisit**.
- Admin dashboard memakai service backend direct (bukan Supabase anon client) dan hanya membaca tabel akun/kuota (`profiles`, `user_limits`, `usage_daily`, `limit_audit_log`).

### 4.2 RLS untuk Tabel Baru

```sql
alter table canvas_components enable row level security;
alter table canvas_links enable row level security;

create policy canvas_components_select_owner on canvas_components
  for select to authenticated using (public.is_workspace_owner(workspace_id));
create policy canvas_components_insert_owner on canvas_components
  for insert to authenticated with check (public.is_workspace_owner(workspace_id));
create policy canvas_components_update_owner on canvas_components
  for update to authenticated
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));
create policy canvas_components_delete_owner on canvas_components
  for delete to authenticated using (public.is_workspace_owner(workspace_id));

create policy canvas_links_select_owner on canvas_links
  for select to authenticated using (public.is_workspace_owner(workspace_id));
create policy canvas_links_insert_owner on canvas_links
  for insert to authenticated with check (public.is_workspace_owner(workspace_id));
create policy canvas_links_update_owner on canvas_links
  for update to authenticated
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));
create policy canvas_links_delete_owner on canvas_links
  for delete to authenticated using (public.is_workspace_owner(workspace_id));
```

- Hapus policy lama untuk `canvas_widgets` saat tabel di-drop.
- Policy `canvases` yang sudah ada tetap berlaku (owner workspace); tidak perlu unique agar banyak frame bisa dibuat.
- Admin tidak diberi policy RLS untuk tabel bisnis karena dashboard admin tidak dikelola lewat Supabase client langsung.

### 4.3 Aturan Aplikasi Wajib

1. Semua repository bisnis menerima `workspaceId` dan memasukkannya ke `where`.
2. Service kanvas memvalidasi `canvas_id`, `component_id`, `link_id` berada di workspace yang diminta sebelum mutasi.
3. Service link memvalidasi kedua komponen berada di workspace yang sama dan bukan workspace lain.
4. Endpoint file/agent/workspace memanggil `resolveAccountContext(user, requestedWorkspaceId)` dan menolak workspace lain dengan `WORKSPACE_NOT_FOUND`.
5. Admin service tidak boleh mereferensikan tabel bisnis (dijaga test `admin.test.ts`).

---

## 5. Migrasi dari Skema Lama

Urutan migrasi yang disarankan (buat file migrasi Drizzle baru setelah `0002_rls_policies.sql`):

1. **Siapkan kolom frame** pada `canvases`: tambah `description`, `position`, `created_by`; isi `position = 0` untuk baris yang ada.
2. **Buat tabel baru** `canvas_components` dan `canvas_links` (DDL bagian 3).
3. **Migrasi widget lama** dari `canvas_widgets` ke `canvas_components`:
   - Mapping tipe: `kartu → metric_card`, `tabel → table`, `grafik_batang → bar_chart`, `usulan → action_proposal`.
   - `title = canvas_widgets.title`, `source_key = canvas_widgets.source_key`, `position = canvas_widgets.position`, `size = defaultSize` manifest tipe hasil mapping, `props = '{}'` (opsi lama jika ada dipetakan hanya field yang diizinkan manifest; jangan pindahkan angka).
   - `workspace_id`, `canvas_id` disalin dari baris lama.
   - `input_value = null`.
   - ID dapat dipertahankan atau digenerate; jika dipertahankan, aman untuk referensi audit. Jika `widget_key` bukan UUID, generate UUID baru.
4. **Hapus `template_id`** dan constraint unik `workspace_id`/check template pada `canvases`; beri nama constraint aktual sesuai hasil `drizzle-kit generate`/inspeksi DB.
5. **Drop `canvas_widgets`** setelah verifikasi jumlah baris dan sampel.
6. **Aktifkan RLS** dan buat policy untuk tabel baru; drop policy lama `canvas_widgets`.
7. **Verifikasi**: jumlah frame = jumlah workspace lama (1 per workspace); jumlah komponen = jumlah widget lama; tidak ada `input_value` terisi; `source_key` lama dipetakan ke kunci sumber baru yang ekuivalen (`sumber` lama = `source_key` target).

Rollback: simpan backup tabel lama sebelum drop; migrasi dijalankan di staging dulu. Untuk data non-produksi, reset/seed ulang boleh dilakukan selama didokumentasikan.

---

## 6. Retensi & Pemeliharaan Data

| Data | Retensi target | Catatan |
|---|---|---|
| Workspace, produk, file, dataset, kanvas | Selama akun aktif | Hapus akun (masa depan) → cascade workspace |
| File mentah di Storage | Selama metadata file ada | Hapus objek Storage saat file dihapus (masa depan) |
| `agent_runs`, `tool_traces` | 90 hari (target) | Bisa diarsipkan/dibersihkan terjadwal; saat ini belum ada job retensi |
| `limit_audit_log` | 1 tahun (target) | Wajib untuk audit perubahan limit |
| `audit_logs` | Selama workspace ada | Undo memerlukan `undo_snapshot`; jangan hapus sebelum audit terkait |
| `usage_daily` | 13 bulan (target) | Diperlukan untuk laporan bulanan; agregasi historis |

Catatan: job retensi belum ada di kode saat ini; implementer dapat menambahkannya di fase lanjutan. Jangan menghapus data tanpa rencana backup.

---

## 7. Checklist Perubahan Skema

- [ ] Update `lib/db/schema/*.ts` dan ekspor di `schema/index.ts`.
- [ ] Generate migrasi `npm run db:generate`, review SQL, tambahkan RLS di migrasi terpisah.
- [ ] Update tipe/domain service dan repository.
- [ ] Tambah test kontrak/isolasi (lintas workspace, cascade link).
- [ ] Update `DATA-MODEL.md` dan dokumen terkait di kedua lokasi mirror.
- [ ] Uji migrasi pada database staging yang berisi data lama.
- [ ] Pastikan `drizzle-kit check` dan `npm run build` lulus.
