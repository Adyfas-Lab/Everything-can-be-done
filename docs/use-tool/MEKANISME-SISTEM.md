# MEKANISME SISTEM — Bagaimana Athena Bekerja dari Prompt sampai Keputusan

| Field | Isi |
|---|---|
| Status | **Penjelasan naratif** sistem: kondisi sekarang di `main/` + target multi-frame/tooling (lihat penanda) |
| Untuk siapa | Semua anggota tim, stakeholder, presentasi, QA, dan implementer baru |
| Dokumen teknis | `ARCHITECTURE.md`, `AGENT-TOOL-UI-CONTRACT.md`, `COMPONENT-CATALOG.md`, `DATA-MODEL.md`, `API-CONTRACT.md`, `QUOTA-LIMITS.md`, `ADMIN-DASHBOARD.md`, `SECURITY.md` |

> **Satu kalimat:** Athena adalah analis bisnis AI yang **memilih tool dan menyusun kanvas**, sementara **angka dihitung engine deterministik** dan **perubahan bisnis menunggu persetujuan manusia**.

---

## 1. Aktor & Tanggung Jawab

| Aktor | Tugas | Tidak boleh |
|---|---|---|
| **Pengguna (`user`)** | Login, mengunggah data, bertanya, menjawab pertanyaan, menyetujui/menolak usulan, mengisi input, mengurutkan komponen, undo | Mengakses workspace lain/admin; mengisi angka bisnis lewat input untuk mengubah engine di v1 |
| **Admin (`admin`)** | Melihat ringkasan akun/kuota, daftar pengguna, detail pemakaian, mengubah limit/status | Membaca file/data bisnis pengguna; menonaktifkan akun sendiri |
| **Agen (LangGraph + LLM)** | Memahami permintaan, memilih tool, memanggil `daftar_komponen`, membuat frame/komponen/link, bertanya, mengusulkan tindakan, meringkas hasil tool | Menulis React/HTML/CSS/SQL, mengarang angka, melompati HITL, mengisi `input_value` |
| **Tool & Service backend** | Memvalidasi argumen, guard allowlist, transaksi DB, memanggil engine, menegakkan kuota, HITL, resolver snapshot | Memercayai output model/klien tanpa validasi |
| **Engine deterministik** | Menghitung laba, rekonsiliasi, strategi harga, ringkasan eksekutif dengan `decimal.js`; menyimpan dataset berversi; self-check | Memanggil LLM |
| **Supabase** | Postgres + RLS, Auth (sesi cookie SSR), Storage privat (`business-files`), checkpointer | — |

---

## 2. Peta Besar Sistem

```mermaid
flowchart TB
    subgraph Browser["Browser (React 19 / Next.js App Router)"]
        W["/workspace — Halaman Sambutan<br/>tulis prompt + riwayat sesi lokal"]
        K["/workspace/{threadId}/{projectName}<br/>Sidebar chat + CanvasWorkspace"]
        A["/auth/login | register"]
        AD["/admin — overview & users"]
    end

    subgraph Server["Next.js Route Handler & Server Component"]
        API_AG["POST /api/agent/stream (SSE)<br/>POST /api/agent"]
        API_WS["GET/POST /api/workspace<br/>snapshot, save_layout, set_input_value,<br/>decide_action, undo_audit"]
        API_FILE["GET/POST /api/files"]
        API_USAGE["GET /api/me/usage"]
        ADMIN["/admin/* + server action"]
    end

    subgraph Core["Inti Aplikasi (lib/)"]
        AGENT["Agent Runtime<br/>StateGraph agent ↔ tools<br/>allowlist + guard + HITL interrupt"]
        ENGINE["Engine deterministik<br/>decimal.js + dataset berversi"]
        RESOLVER["Resolver Kanvas<br/>manifest + sumber + DAG link + layout"]
        QUOTA["Kuota & Limit<br/>pre-flight + reservasi token"]
    end

    subgraph Supa["Supabase"]
        PG[("Postgres: 22+ tabel, RLS,<br/>audit append-only, checkpointer")]
        ST[("Storage privat: business-files")]
        AU["Auth: cookie SSR"]
    end

    W --> K
    K --> API_AG
    K --> API_WS
    K --> API_FILE
    K --> API_USAGE
    A --> AU
    AD --> ADMIN
    ADMIN --> PG
    API_AG --> QUOTA --> AGENT
    AGENT -->|tool_calls| Core
    AGENT --> ENGINE
    AGENT --> RESOLVER
    ENGINE --> PG
    RESOLVER --> PG
    API_FILE --> ST
    API_FILE --> PG
    API_WS --> PG
    AGENT --> PG
    API_AG -.SSE events.-> K
```

---

## 3. Perjalanan Pengguna (Naratif)

### Tahap 0 — Akun & Workspace
Pengguna mendaftar/login lewat Supabase Auth. Saat pertama kali memakai aplikasi, backend **memprovisi akun secara idempoten** dalam transaksi: baris `profiles` (email + role `user`), `user_limits` default (20.000 token/hari, 200.000 token/bulan, 50 run/hari, maks 320 output token, aktif), `workspaces` (satu workspace pribadi), dan `fee_rules` (tarif potongan default). **Tidak ada frame/kanvas yang dibuat** — kanvas mulai kosong. Semua data bisnis nanti terikat ke `workspace_id` ini. (Sekarang: provisioning masih juga membuat satu baris canvas template; target P1 menghapusnya.)

Admin (role dari `profiles.role`, bukan dari JWT) bisa membuka `/admin` dan `/admin/users` untuk memantau akun & kuota. Admin tidak punya jalan membaca file atau angka bisnis pengguna.

### Tahap 1 — Halaman Sambutan `/workspace`
Pengguna melihat halaman sambutan bergaya bersih (putih/biru/hitam) dengan sidebar kaca mengambang, logo ASCII Athena yang bergulir 3D (nonaktif bila `prefers-reduced-motion`), dan kotak prompt. Riwayat sesi terakhir disimpan di `localStorage` hanya sebagai pintasan navigasi; prompt yang belum terkirim disimpan di `sessionStorage`. Ini **bukan** penyimpanan data bisnis.

Saat pengguna mengirim prompt, aplikasi membuat/memilih thread percakapan lalu masuk ke mode kanvas `/workspace/{threadId}/{projectName}` dan mengirim pesan pertama ke `POST /api/agent/stream`. (Sekarang: route sudah ada dan tampilan welcome sudah jadi; pengikatan penuh welcome → stream → kanvas adalah target P5.)

### Tahap 2 — Gerbang Sebelum Agen Berjalan
Sebelum stream dibuka, server melakukan pemeriksaan berlapis:

1. **Same-origin** (`checkSameOrigin`) — menolak `Origin` asing.
2. **Sesi** (`requireUser`) — tanpa sesi → `401 UNAUTHENTICATED`.
3. **Konteks akun** (`resolveAccountContext`) — memastikan workspace milik user; `workspaceId` dari klien yang bukan miliknya → `404 WORKSPACE_NOT_FOUND`.
4. **Validasi payload** (Zod) — pesan/resume/thread; thread harus milik workspace; untuk resume, thread harus sedang interrupted.
5. **Pre-flight kuota** (`preFlightCheckAndIncrementRun`):
   - `is_active=false` → `403 ACCOUNT_INACTIVE`.
   - Mode LLM: cek sisa token harian (WIB) lalu bulanan (WIB) → `429 DAILY_TOKEN_LIMIT` / `MONTHLY_TOKEN_LIMIT`.
   - Naikkan `runs` harian secara atomik → bila habis `429 DAILY_RUN_LIMIT`.
   - Mode mock (tanpa `DEEPSEEK_API_KEY`) tetap menaikkan run, tetapi tidak memeriksa token karena tidak memanggil model.
   - Database tidak bisa dihubungi → `503 DB_UNAVAILABLE` (fail-closed).
6. **Mulai run** (`agent_runs`) — unique index mencegah dua run aktif pada thread yang sama (`409 RUN_IN_PROGRESS`).

Jika salah satu gagal, klien menerima **HTTP JSON error biasa** (bukan SSE), sehingga UI bisa menampilkan pesan dengan jelas.

### Tahap 3 — Agen Memilih Tool (bukan Menulis Kode/Angka)
Stream SSE terbuka dan mengirim `run_started`. Graf LangGraph terdiri dari dua node: `agent` (model) dan `tools` (eksekutor). Model hanya boleh memanggil tool yang terdaftar di allowlist. Setiap panggilan:

1. Node `tools` mencatat trace (`tool_started`, `tool_traces`).
2. `periksaTool` memeriksa nama tool, kelengkapan konteks, kepemilikan data, dan prasyarat (mis. semua produk punya HPP sebelum menghitung estimasi).
3. Argumen divalidasi (Zod/manual); tool dijalankan dalam konteks run (userId, workspaceId, threadId, runId).
4. Hasil atau penolakan dikirim sebagai `tool_finished` dan dicatat.

Jika model meminta hal di luar topik bisnis atau tool tak dikenal, permintaan ditolak dengan sopan; tidak ada eksekusi.

**Daftar tool final (21):** perencanaan (`perbarui_rencana`), klarifikasi (`tanya_pengguna`), data (`muat_data_demo`), file (`baca_file`, `petakan_kolom`), HPP & analisis (`simpan_hpp`, `hitung_estimasi_laba`, `cocokkan_income`, `jalankan_analisis`, `verifikasi_hasil`), bisnis/HITL (`usulkan_tindakan`, `terapkan_perubahan`), dan kanvas (`daftar_komponen`, `buat_kanvas`, `daftar_kanvas`, `tambah_komponen`, `ubah_komponen`, `hapus_komponen`, `pindah_komponen`, `hubungkan_kanvas`, `putus_hubungan`).

### Tahap 4 — Dari File ke Angka Deterministik
Alur data klasik (sudah berjalan di kode):

1. **Unggah** (`POST /api/files`, multipart): file CSV/XLSX maksimal 5 MB dan 5.000 baris. Server memeriksa ekstensi, signature file, membersihkan nama, menghitung SHA-256 (duplikat per workspace ditolak `409 FILE_DUPLICATE`), menyimpan objek asli ke bucket privat `business-files`, dan menyimpan metadata + profil kolom + 5 sampel yang PII-nya disamarkan.
2. **Baca profil** (`baca_file`): agen melihat header, tipe kolom, jumlah baris, sampel tersamar, dan daftar kolom ambigu (mis. dua kolom harga).
3. **Tanya bila ambigu** (`tanya_pengguna`): agen menjeda graf dengan `interrupt()`; UI menerima `input_required`; jawaban pengguna disimpan idempoten di `user_answers` per `(threadId, question_id)`.
4. **Petakan kolom** (`petakan_kolom`): header asli dipetakan ke field baku (`order_id`, `produk`, `qty`, `harga_satuan`, …); angka format Indonesia dinormalisasi (`Rp75.000` → `75000`); baris duplikat identik ditandai/dibuang; konflik dicatat. Kolom harga ambigu wajib dikonfirmasi pengguna sebelum diproses.
5. **Simpan HPP** (`simpan_hpp`): HPP per produk disimpan ke `products`; agen menanyakan produk yang belum punya HPP.
6. **Hitung** (`hitung_estimasi_laba` / `cocokkan_income` / `jalankan_analisis`): engine `decimal.js` menghitung dan menyimpan **dataset berversi** di `datasets` (`estimasi`, `rekonsiliasi`, `strategi_harga`, `ringkasan_eksekutif`) dengan penanda versi & aktif. `jalankan_analisis` **tidak** lagi menerapkan template atau menyentuh kanvas.
7. **Verifikasi** (`verifikasi_hasil`): self-check invarian matematis (konservasi baris/total, kelengkapan selisih) dijalankan sebelum agen menyimpulkan.

Contoh angka emas data demo (dipakai test): omzet **400.000**, laba estimasi **141.000**, selisih total **-6.000**, laba pasti **98.800**, tarif efektif **10%**. Angka-angka ini keluar dari engine; model hanya membacanya dari hasil tool.

### Tahap 5 — AI Membangun Kanvas (Target Multi-Frame)
Berbeda dari fase lama (satu canvas + 4 template), kanvas sekarang adalah **container dengan banyak frame**:

1. Agen memanggil `daftar_komponen` untuk melihat manifest: tipe apa yang cocok untuk data apa, props yang diizinkan, sumber data yang diterima, port, ukuran default.
2. `buat_kanvas({ nama, deskripsi })` membuat **satu frame kosong** di workspace.
3. `tambah_komponen({ canvas_id, tipe, judul, sumber, props, ukuran, setelah_id })` menambah komponen. Server memvalidasi semuanya terhadap manifest: tipe harus salah satu dari 10 (`metric_card`, `table`, `bar_chart`, `line_chart`, `comparison`, `finding_list`, `insight`, `action_proposal`, `source_detail`, `input_field`), `source_key` harus diterima tipe tersebut dan ada di allowlist sumber, `props` hanya konfigurasi tampilan/input (bukan angka bisnis), `ukuran` ∈ `penuh | setengah | sepertiga`, dan `setelah_id` harus komponen di frame yang sama.
4. `ubah_komponen`, `hapus_komponen` (cascade link), `pindah_komponen` (`setelah_id` atau `ke_urutan`) mengelola komponen dengan validasi serupa.
5. **Auto-layout**: AI tidak pernah mengirim koordinat piksel. Ia hanya memberi urutan dan ukuran; server menghitung `layout` responsif grid 12 kolom desktop, 8 tablet, 1 mobile secara deterministik.
6. `input_field` dibuat selalu kosong (`input_value = null`) dengan `props.input_type = number | text | select` (plus opsi/min/max/unit sesuai kebutuhan). **Nilai input adalah milik pengguna**, bukan angka dari model.
7. Setelah setiap tool pengubah kanvas sukses, server memuat ulang snapshot, menjalankan resolver, dan mengirim event SSE `canvas_updated` berisi `{ canvases, components, links }` ter-resolve.

**Manifest adalah satu sumber kebenaran:** `COMPONENT_CATALOG` (dan `SOURCE_CATALOG`) menentukan tipe sah, metadata kegunaan, skema props, sumber yang kompatibel, port, ukuran default, kebutuhan approval, dan nama renderer. Renderer React tidak boleh ada tanpa entri manifest, begitu pula sebaliknya. Detail 10 komponen + 16 sumber ada di `COMPONENT-CATALOG.md`.

### Tahap 6 — Resolver: Mengubah Snapshot DB Menjadi Data Tampilan
UI tidak menghitung angka bisnis dan tidak menebak data. Server menjalankan pipeline resolver:

```
Data DB (canvases, canvas_components, canvas_links, datasets, files,
         feeRule, pendingActions, selfCheck)
  1. Validasi manifest tiap komponen (tipe, sumber, props)
  2. Resolve source_key → data dari dataset/sumber (deterministik)
  3. Susun graf link (DAG) + urutan topologis
  4. Salin port output sumber → port input target
  5. Terapkan override port (mirror / nilai input)
  6. Hitung layout responsif dari urutan + ukuran
  → { canvases, components, links } siap render
```

Aturan penting:
- Sumber tidak valid → state `error`; data belum ada/kosong → state `empty` ("Belum ada nilai"), **bukan angka 0 karangan**.
- Label provenance ("dari input") diberikan jujur saat nilai berasal dari `input_field`.
- `source_detail` menampilkan file/dataset/versi/rumus dan hasil self-check; snapshot juga membawa `selfCheck`.
- Bentuk snapshot ini sama di `GET /api/workspace`, semua respons POST `/api/workspace`, hasil `POST /api/agent`, dan event SSE `canvas_updated`.

### Tahap 7 — Koneksi Antar-Frame (Figma-like, tetapi Mengalirkan Data)
Pengguna dapat menghubungkan nilai dari satu komponen/frame ke komponen/frame lain. Contoh: input "Target Margin" di frame *Simulasi* mengirim nilainya ke kartu metrik di frame *Hasil*.

Aturan koneksi (v1):
- **Satu arah**: port output → port input. Sumber output v1 hanya `input_field.value`.
- **Port target v1**: `input_field.value`, `metric_card.value`, `comparison.left_value`, `comparison.right_value`.
- **Shape harus cocok**: `number` → `number`, `text` → `text` (input `number` menghasilkan shape angka; `text`/`select` menghasilkan teks). Teks ke angka ditolak `LINK_SHAPE_MISMATCH`.
- **Maksimal satu link masuk per port target** (`LINK_TARGET_OCCUPIED`) dan **tidak boleh siklus** (`LINK_CYCLE`) — graf selalu DAG.
- Link duplikat ditolak unique constraint; self-link ditolak.
- `input_field` yang menerima link menjadi **read-only mirror**: nilainya tampil dari sumber, nilai `input_value` aslinya diabaikan selama link ada, dan `set_input_value` ditolak `409 COMPONENT_READONLY`.
- `metric_card`/`comparison` yang menerima link menampilkan nilai port dari sumber; submetrik/label tetap dari sumber datanya bila ada.
- `putus_hubungan` menghapus link; target kembali ke sumber sendiri atau state `empty`, sedangkan nilai input sumber tidak hilang.
- **Di luar v1:** link ke parameter engine (mis. target margin → hitung ulang harga otomatis). Bila nanti ditambahkan, perhitungan tetap harus di engine, bukan LLM.

Alur teknisnya:

```
POST /api/agent/stream → model memanggil hubungkan_kanvas
  → service: cek kepemilikan & frame, port valid, shape cocok,
             target belum terisi, tidak siklus
  → INSERT canvas_links (transaksi + lock workspace)
  → resolver menyusun ulang DAG & menyalin nilai
  → SSE canvas_updated { canvases, components, links }
```

Di UI, link digambar oleh layer konektor SVG di antara port; saat pengguna mengubah nilai input, `POST /api/workspace { action: "set_input_value" }` menyimpan nilai, resolver mengalirkan nilai lewat link, dan snapshot terbaru dikirim balik.

### Tahap 8 — Pengguna Mengatur Tata Letak & Undo
Pengguna bisa memindahkan komponen naik/turun dalam frame. UI menyimpan stack undo/redo di klien. Saat urutan berubah, UI mengirim `POST /api/workspace { action: "save_layout", canvasId, order }`; server memastikan `order` memuat **tepat** semua komponen frame tersebut (tanpa duplikat/hilang/komponen frame lain), lalu menormalkan `urutan` menjadi 0..n-1 secara atomik. Undo/redo di klien cukup mengirim `order` hasil undo. Saat agen mengirim `canvas_updated` baru, stack undo klien di-reset agar perubahan agen tidak tertimpa urutan lama.

### Tahap 9 — Human-in-the-Loop (Persetujuan Perubahan Bisnis)
Analisis boleh mengusulkan tindakan: menaikkan/menurunkan tarif potongan platform, mengusulkan harga jual baru, atau menyiapkan draf komplain. Alurnya:

1. `usulkan_tindakan` hanya membuat baris `pending_actions` berstatus `diusulkan` — **belum mengubah** `fee_rules`, `products`, atau `drafts`. Usulan terbuka yang sama pada target sama tidak diduplikasi.
2. `terapkan_perubahan` memanggil `interrupt()` dengan payload approval. Stream mengirim `approval_required`; UI menampilkan preview, parameter, alasan, dan tombol **Setuju / Ubah / Tolak**.
3. Pengguna memutuskan lewat resume stream (`{ kind: "approval", action_id, decision, parameter_final?, catatan? }`) atau `POST /api/workspace { action: "decide_action" }`. `normalizeResumePayload` memastikan thread memang sedang menunggu dan keputusan cocok dengan interrupt.
4. Jika `setuju` atau `ubah`, service menerapkan perubahan dalam transaksi: memperbarui tarif/harga/draf, menulis `approval_decisions` (append-only) dan `audit_logs` berisi nilai sebelum/sesudah + `undo_snapshot`. Jika `tolak`, status menjadi `ditolak` dan data bisnis tetap.
5. Keputusan ganda ditolak (`ACTION_ALREADY_DECIDED`); action tidak ada → `ACTION_NOT_FOUND`.
6. Perubahan yang dapat di-undo dapat dikembalikan lewat `undo_audit` (membuat entri audit undo; `AUDIT_NOT_UNDOABLE`/`AUDIT_ALREADY_UNDONE` untuk kasus tidak valid).

### Tahap 10 — Kuota per Panggilan Model
Pre-flight saja tidak cukup untuk panggilan model yang panjang/paralel, jadi setiap panggilan model melalui `invokeWithQuota`:

1. `reserveLlmCall` membuka transaksi dan mengambil `pg_advisory_xact_lock` per user (mengunci lintas instance serverless).
2. Menghitung estimasi input `ceil(inputChars / 3) + 32`, lalu `reserveOutput = min(max_output_tokens, sisa - inputEstimate)`. Jika `reserveOutput < 16` → `429 QUOTA_EXCEEDED`.
3. Menambahkan estimasi input dan reservasi output ke `usage_daily` (upsert) sebelum memanggil model; model dibatasi `maxOutputTokens = reserveOutput`.
4. Setelah panggilan, token aktual dari `usage_metadata` direkonsiliasi ke `usage_daily` dengan selisih `greatest(0, ...)`.
5. Jika panggilan gagal, reservasi dilepas (`releaseReservation`); retry maksimal 2 untuk error retryable dengan reservasi baru.
6. Event SSE `usage_updated` mengirim pemakaian panggilan, total run, dan snapshot kuota; klien menampilkan sisa kuota (sumber ringkasan juga `GET /api/me/usage`).
7. Jika reservasi gagal di tengah stream (mis. sisa tipis), server mengirim event `error` lalu `run_completed` gagal dan menandai run `quota_exceeded`.

Semua batas dihitung dalam **WIB (Asia/Jakarta)**: hari berganti pukul 17:00:00Z, bulan berganti tanggal 1 00:00 WIB. Admin dapat mengubah limit/status kapan saja; efeknya langsung pada panggilan berikutnya dan tercatat di `limit_audit_log` (immutable). Admin tidak bisa menonaktifkan dirinya sendiri.

### Tahap 11 — Streaming, Error, dan Pemulihan
- Event SSE: `run_started`, `plan_updated`, `tool_started`, `tool_finished`, `canvas_updated`, `usage_updated`, `message_delta`, `input_required`, `approval_required`, `run_completed`, `error`.
- Klien wajib mengabaikan event tak dikenal tanpa crash. Parser ada di `lib/sse.ts`, tipe di `lib/agent/trace.ts`.
- Error sebelum stream → HTTP JSON envelope `{ error, code, details? }`.
- Error setelah stream terbuka → event `error { kode, pesan }` + `run_completed { status: "failed", error_code }`; run ditandai gagal/`quota_exceeded`.
- Semua status percakapan & run persisten di Postgres + `PostgresSaver`; restart server tidak menghilangkan data. Satu thread hanya boleh punya satu run aktif.

### Tahap 12 — Dashboard Admin & Pemakaian
- `/admin/users`: daftar akun dengan role, limit, pemakaian hari ini/bulan ini, status.
- `/admin/users/[userId]`: detail profil, kartu pemakaian, tabel pemakaian 30 hari, form edit limit (`daily_tokens`, `monthly_tokens`, `daily_runs`, `max_output_tokens`, `is_active`, alasan maks 300), riwayat audit limit.
- `/admin` (target): overview agregat — total akun, aktif/nonaktif/belum diprovisi, total token & run hari/bulan (WIB), akun mendekati limit.
- Privasi: service admin **hanya** menyentuh `profiles`, `user_limits`, `usage_daily`, `limit_audit_log`; test `admin.test.ts` menjaga agar tidak ada referensi tabel bisnis.
- Pengguna melihat pemakaiannya sendiri lewat `GET /api/me/usage` (`profile`, `workspaceId`, `limits`, `usage` harian/bulanan, `remaining`).

---

## 4. Diagram Alur Lengkap (Ringkas)

```mermaid
sequenceDiagram
    autonumber
    actor U as Pengguna
    participant B as Browser
    participant R as Route Handler
    participant Q as Kuota
    participant G as LangGraph Agent
    participant T as Tools/Service
    participant E as Engine / Resolver
    participant DB as Supabase Postgres/Storage

    U->>B: Tulis prompt di /workspace
    B->>R: POST /api/agent/stream (message)
    R->>R: same-origin + sesi + validasi payload
    R->>Q: preFlightCheckAndIncrementRun
    Q->>DB: cek is_active, token WIB, increment runs
    Q-->>R: lolos / error HTTP (429/403/503)
    R->>DB: startAgentRun (unique running per thread)
    R-->>B: SSE stream terbuka (run_started)
    loop agent ↔ tools
        G->>R: tool_call (allowlist + Zod)
        R->>T: periksaTool + jalankan tool
        opt panggilan model
            T->>Q: reserveLlmCall (advisory lock)
            Q->>DB: catat estimasi/reservasi
            Note over G: panggil model maxOutputTokens=reserveOutput
            Q->>DB: rekonsiliasi token aktual
        end
        T->>E: hitung deterministik / resolusi kanvas
        E->>DB: simpan dataset / baca snapshot
        R-->>B: tool_started, tool_finished, canvas_updated, usage_updated
        opt butuh klarifikasi / approval
            G->>G: interrupt()
            R-->>B: input_required / approval_required
            U->>B: jawab / setuju / tolak
            B->>R: resume (question/approval)
        end
    end
    R-->>B: message_delta + run_completed
    B-->>U: tampilkan jawaban & kanvas
    U->>R: POST /api/workspace (set_input_value / save_layout / decide_action / undo_audit)
    R->>T: validasi + transaksi
    T->>E: resolver snapshot terbaru
    R-->>B: snapshot { canvases, components, links }
```

---

## 5. Contoh Angka Utuh (Ilustrasi Demo)

Data demo sintetis (lihat test `security-ops`):

| Tahap | Hasil |
|---|---|
| Estimasi laba (setelah HPP & potongan) | Omzet **400.000**, laba estimasi **141.000** |
| Rekonsiliasi dengan file income | Selisih total **-6.000** (uang cair lebih kecil), laba pasti **98.800**, tarif efektif **10%** |
| Verifikasi | Self-check lulus: total baris/total cocok, selisih terdokumentasi |
| Usulan | Mis. harga produk dinaikkan untuk menutup selisih → `pending_actions` status `diusulkan` |
| Approval | Pengguna menekan **Setuju** → harga/tarif berubah, audit & keputusan tercatat; atau **Tolak** → data tetap |
| Kanvas | Frame "Ringkasan" berisi `metric_card` laba pasti + `table` status pesanan; frame "Simulasi" berisi `input_field` target margin + `metric_card` yang menerima link |

> Semua angka di atas dihitung engine; kanvas hanya **merujuk** sumber/angka hasil engine. Nilai input pengguna (mis. target margin 20) adalah data pengguna dan tidak otomatis menghitung ulang harga pada v1.

---

## 6. Mengapa Dirancang Demikian

| Pertanyaan | Jawaban singkat |
|---|---|
| Mengapa AI tidak menghitung sendiri? | Model bahasa bisa salah/halusinasi; uang butuh presisi (`decimal.js`) dan audit. AI memilih tool, engine menghitung. |
| Mengapa manifest komponen? | Agar AI tahu komponen apa yang boleh dibuat, data apa yang cocok, dan UI tidak pernah menerima tipe tak terdaftar. Satu sumber kebenaran untuk tool, validator, resolver, dan renderer. |
| Mengapa banyak frame dalam satu container? | Pengguna ingin kanvas yang bisa berkembang (simulasi, hasil, bukti) tanpa memilih template statis dan tanpa navbar tab yang kaku. |
| Mengapa link satu arah tanpa siklus? | Menjamin resolusi data berhingga dan deterministik; nilai mengalir jelas dari input ke tampilan. |
| Mengapa input read-only saat menerima link? | Mencegah dua sumber nilai yang saling bertabrakan; sumber nilai tunggal. |
| Mengapa HITL lewat `interrupt()`? | Perubahan bisnis harus disetujui manusia; jawaban/keputusan tersimpan di DB dan dapat diaudit/di-undo. |
| Mengapa Postgres + RLS + filter `workspace_id`? | Isolasi data pengguna berlapis; backend tetap memeriksa kepemilikan meski memakai koneksi owner yang melewati RLS. |
| Mengapa kuota WIB dan advisory lock? | Pengguna di Indonesia; lock mencegah dua request paralel menembus batas token/biaya. |
| Mengapa admin tidak boleh melihat data bisnis? | Pemisahan tugas & privasi; admin hanya butuh metrik akun/kuota untuk operasional. |

---

## 7. Kondisi Sekarang vs Target (Ringkas)

| Bagian | Sekarang (kode `main/`) | Target (dokumen `use-tool/`) |
|---|---|---|
| Auth | Sesi Supabase SSR + guard API/admin; halaman login/register placeholder | Form login/register/logout fungsional |
| Data layer | 22 tabel, RLS, trigger append-only, Storage privat, `PostgresSaver`, kuota WIB, `/api/me/usage`, `/admin/users` | Sama + `canvas_components`, `canvas_links`, `canvases` multi-frame, RLS baru |
| Agent | 14 tool + HITL + SSE; `analisis_bisnis` & template masih ada; mode mock/LLM | 21 tool, tanpa template, snapshot `{canvases,components,links}` |
| Kanvas | Satu canvas per workspace, template + widget (`kartu/tabel/grafik_batang/usulan`) | Banyak frame, 10 komponen manifest (9 widget + `input_field`), auto-layout |
| Link/Input | Belum ada | `input_field`, `set_input_value`, link DAG antar-frame, mirror read-only |
| Reorder | Belum ada | `save_layout`, undo/redo klien, reset saat `canvas_updated` |
| UI | `/workspace` welcome view + route kanvas kerangka + sidebar presentasional | Board multi-frame + connector + input + reorder/undo tersambung penuh |
| Admin | `/admin/users` & detail berfungsi; `/admin` `notFound()` | `/admin` overview metrik akun/kuota |
| Test | 7 suite Vitest lulus | Tambahan unit/contract/service/API/security/E2E manual |

---

## 8. Bacaan Lanjutan

- Ingin tahu **aturan tool & snapshot**: baca `AGENT-TOOL-UI-CONTRACT.md`.
- Ingin tahu **daftar komponen, props, sumber, port**: baca `COMPONENT-CATALOG.md`.
- Ingin tahu **tabel, kolom, RLS, migrasi**: baca `DATA-MODEL.md`.
- Ingin tahu **endpoint & bentuk JSON/SSE**: baca `API-CONTRACT.md`.
- Ingin tahu **kuota & admin**: baca `QUOTA-LIMITS.md` dan `ADMIN-DASHBOARD.md`.
- Ingin tahu **keamanan**: baca `SECURITY.md`.
- Ingin mulai coding: baca `ROADMAP.md` dan `TESTING-QA.md`, lalu jalankan `SETUP-AWAL.md`.
