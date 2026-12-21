# Perbaikan Mekanisme Agent, Tool Use, dan Kinerja Backend Athena

> Status: **rencana, belum diimplementasikan**.
> Tanggal: 21 Desember 2026.
> Lingkup: agent, tool, lapisan data, kontrak event, penyimpanan, kinerja backend, log server,
> kontrak chat/tab rencana.
> Di luar lingkup: implementasi UI (diambil alih pemilik produk), login/autentikasi,
> penagihan/kuota. Kontrak yang dibutuhkan UI diatur di §7.3 dan §7.6.
>
> Dasar audit: branch `UI-demo`, HEAD `1a5e3bb`, ditambah perubahan working tree yang ada saat
> dokumen ini ditulis. Nomor baris merujuk ke kondisi itu dan bisa bergeser setelah kode diubah.

Dokumen ini berdiri sendiri. Isinya keputusan produk yang sudah dikunci, diagnosis kode beta,
rancangan pengganti, dan urutan pengerjaan yang bisa langsung dipakai implementer.

## 0. Ringkasan

Beta Athena terkunci ke satu masalah karena **definisi bisnis ikut ditulis di dalam kode**:
tool per jenis analisis, guard per prasyarat domain, nama sumber data yang tetap, dan bentuk
dataset yang tetap. Akibatnya bisnis lain tidak punya jalur, dan satu nilai HPP yang belum ada
menghentikan seluruh alur tampilan maupun analisis.

Perbaikannya satu perubahan fondasi: **dataset generik + operasi generik + definisi yang
disimpan sebagai data**. AI memilih operasi dan menyusun perhitungan; mesin yang mengeksekusi
angkanya. Komponen UI hanya memvisualisasikan hasil.

Latensi beta juga bukan masalah database. Itu akibat **terlalu banyak putaran model, data
dimuat ulang berkali-kali, dan state checkpoint yang besar**. Rancangan ini memotong jumlah
putaran model per pesan, memuat konteks sekali per run, mengecilkan state, dan streaming agar
tidak ada jeda tanpa kabar.

Lima perubahan inti:

1. Satu bentuk `dataset` untuk semua hasil angka. Tidak ada `kind` domain (`estimasi`,
   `rekonsiliasi`, ...).
2. Tool menjadi kata kerja netral: profil, query, resep, widget, keputusan.
3. Prasyarat domain (HPP, estimasi) dihapus dari guard; diganti validasi tipe dan referensi.
4. Resep per percakapan dan widget yang menunjuk dataset (bukan nama sumber tetap).
5. Anggaran agent (putaran, waktu, token), konteks sekali muat, eksekusi paralel, streaming.

Tambahan dari pemilik pada putaran diskusi terakhir: setiap aksi mesin dicatat ke server log
terstruktur (§7.5); jejak tool tidak tampil di chat, chat menampilkan status thinking/working,
rencana agent ada di tab tersendiri (§7.6); penamaan kode mulai sekarang berbahasa Inggris
(§7.7).

## 1. Diagnosis

### 1.1 Gejala dari sesi beta

| Gejala | Bukti |
|---|---|
| Loop berhenti dengan error | `Recursion limit of 25 reached without hitting a stop condition` (LangGraph) |
| Tabel kosong padahal data masuk | "440 baris masuk tanpa duplikat", tetapi widget "Belum ada data untuk sumber rekonsiliasi.per_pesanan" |
| Agent menjelaskan bahwa dirinya buntu | "Tabel di kanvas hanya bisa mengambil dari sumber hasil engine. Semua sumber itu mensyaratkan estimasi laba yang butuh HPP." |
| Satu HPP kosong memblokir semuanya | Guard menolak `hitung_estimasi_laba`, `cocokkan_income`, `jalankan_analisis` untuk semua produk |
| Setiap langkah lambat | `buat_kanvas` 10.178 ms, `verifikasi_hasil` 16.622 ms, `perbarui_rencana` 26.727 ms, `tambah_komponen` 11.571 ms dan 13.401 ms |
| Tidak ada jejak yang bisa dibaca | UI hanya menampilkan nama tool, durasi, "Selesai"/"Ditolak" — tanpa argumen, hasil, kode error, token |
| Tidak ada log server | Tidak ada log terstruktur per aksi di console; hanya `console.warn` sporadis saat penyimpanan trace gagal |
| Data demo bercampur dengan data user | `penjualan-demo.csv` dan `income-demo.csv` muncul sebagai sumber di workspace |
| Agent mengulang kalimat yang sama | "Langkah lanjut: sebut HPP untuk satu produk dulu" berulang di beberapa balasan |

### 1.2 Akar 1: domain terkunci di dalam kode

Ada empat pengunci yang saling menguatkan.

**a. Tool = langkah bisnis.** Ada 21 tool (`main/lib/agent/tools.ts:772`), antara lain
`hitung_estimasi_laba`, `cocokkan_income`, `simpan_hpp`, `jalankan_analisis` dengan enum
`estimasi_laba | rekonsiliasi_income | strategi_harga | ringkasan_eksekutif`. Tidak ada jalan
untuk "jumlahkan kolom apa pun", "kelompokkan per kolom apa pun", atau "hitung rasio apa pun".
Prompt juga mengunci urutan langkahnya, termasuk kalimat "Bila hasil mapping masih menyisakan
produk dengan HPP kosong ... sebelum memanggil hitung_estimasi_laba"
(`main/lib/agent/model.ts:11`).

**b. Guard = prasyarat domain.** `periksaTool` (`main/lib/agent/tools.ts:830`) menolak
`hitung_estimasi_laba` bila `hppKosong.length > 0` (baris 844) dan menolak `cocokkan_income`
bila belum ada `estimasi` (baris 847). Aturan yang sama ada di `jalankan_analisis`
(baris 852–857). Semua penolakan berupa string `"Ditolak: ..."`, bukan kode terstruktur.

**c. Sumber widget bernama tetap.** `SUMBER_VALID` (`main/lib/analysis/templates.ts:33`) hanya
mengizinkan 16 nama seperti `estimasi.per_produk`, `rekonsiliasi.per_pesanan`,
`eksekutif.kpi`. Data mentah hasil upload tidak punya nama yang boleh dipakai widget. Ini
sebab langsung pesan "Belum ada data untuk sumber rekonsiliasi.per_pesanan".

**d. Bentuk dataset dikunci per domain.** Tabel `datasets` punya constraint
`kind in ('estimasi', 'rekonsiliasi', 'strategi_harga', 'ringkasan_eksekutif')`
(`main/lib/db/schema/datasets.ts:55–58`). Semua dataset juga milik workspace
(`datasets.workspace_id`, baris 22), bukan milik percakapan seperti keputusan produk.

Empat pengunci ini yang perlu diganti, bukan ditambah tool untuk tiap bisnis.

### 1.3 Akar 2: loop tanpa anggaran dan tanpa kondisi berhenti

- Batas loop saat ini adalah `recursionLimit: 25` (`main/lib/agent/graph.ts:823`, `:854`).
  Karena satu putaran agent ↔ tools memakai dua superstep, 25 superstep setara kira-kira 12
  panggilan model.
- Tidak ada anggaran langkah, waktu, atau token. Tidak ada deteksi panggilan duplikat.
- Penolakan guard dikirim balik ke model sebagai `{ ok: false, error: "Ditolak: ..." }`
  (`graph.ts:496`). Model lalu memanggil model lagi dan sering mengulang permintaan yang sama.
  Itu yang menghabiskan 25 superstep, bukan "limitnya kekecilan".
- `recursionLimit` adalah jaring pengaman LangGraph. Menaikkannya ke 50 hanya membuat loop
  lebih panjang dan lebih mahal.

### 1.4 Akar 3: sumber latensi

Angka 8–26 detik di atas adalah waktu **sebelum/sesudah** tool, bukan waktu tool. Insert satu
komponen ke database tidak mungkin 11 detik. Ia waktu model berpikir, ditambah pekerjaan
berulang di sekelilingnya. Fakta dari kode:

| Sumber biaya | Fakta kode |
|---|---|
| Konteks dibangun ulang setiap putaran model | `agentNode` memanggil `buildWorkspaceContextPrompt` (`graph.ts:351`), yang memanggil `loadWorkspaceData` lalu `getGuardContext` (`graph.ts:143–145`); `getGuardContext` memanggil `loadWorkspaceData` lagi (`main/lib/db/services/workspace.ts:34–35`). Jadi **2 hidrasi per putaran model**. |
| Guard per tool melakukan hidrasi lagi | Setiap tool call memanggil `getGuardContext` (`graph.ts:475`) → satu hidrasi lagi. |
| Hidrasi itu mahal | `hydrateWorkspace` (`main/lib/db/repositories/workspaces.ts:81`) menjalankan **14 query berurutan** dalam satu transaksi dan memuat seluruh baris penjualan/income, semua dataset, kanvas, komponen, link, usulan, keputusan, draf, audit (baris 121–133 dst). |
| Rumus jumlah query | Untuk N putaran model dan M tool call: **(2N + M) × 14 query**, belum termasuk hidrasi setelah mutasi kanvas (`graph.ts:596`) dan `buildRunResult` (`graph.ts:769`). Contoh 4 putaran model + 4 tool call = 12 hidrasi = 168 query untuk satu pesan. |
| Semua tool dijalankan berurutan | `for (const toolCall of lastMessage.tool_calls)` dengan `await` di dalamnya (`graph.ts:450`); bahkan panggilan baca yang independen tidak paralel. |
| Model tidak streaming | `model.invoke` (`graph.ts:366`; jalur kuota `:239`) menunggu jawaban penuh. `message_delta` baru dikirim setelah `invokeAgent` selesai (`app/api/agent/stream/route.ts:242–247`). |
| Token jawaban berlebih | Jalur normal memakai `maxOutputTokens: 1024` (`graph.ts:365`), padahal jawaban yang diminta hanya 80–120 kata. |
| Mutasi kanvas mengirim snapshot penuh | Setiap tool yang mengubah kanvas memuat ulang workspace, me-resolve seluruh kanvas, lalu mengirim `canvases`, `components`, `links` lengkap (`graph.ts:595–611`). |
| State besar di-checkpoint tiap superstep | `AgentState` berisi `messages` penuh (termasuk output tool yang bisa panjang), plan, canvasSummary, datasetRefs (`main/lib/agent/state.ts:24–50`). Checkpointer adalah `PostgresSaver` ke Supabase (`main/lib/agent/checkpointer.ts:64`), jadi tiap superstep menulis state ke jaringan. Riwayat pesan tidak dipangkas. |
| Banyak putaran model yang isinya hanya "berpikir" | `perbarui_rencana`, lalu setelah setiap tool → model lagi, lalu `verifikasi_hasil`, lalu model lagi. Satu permintaan bisa 5–10 panggilan model. |

Karena itu optimasi utama ada di **jumlah panggilan model, jumlah hidrasi, ukuran state, dan
streaming** — bukan sekadar index database.

## 2. Keputusan yang sudah dikunci

| # | Keputusan | Konsekuensi untuk dokumen ini |
|---|---|---|
| 1 | Login + workspace cukup; checkpointer sudah di Supabase | Auth tidak diubah. Checkpointer tetap `PostgresSaver`; yang diubah ukuran state-nya. |
| 2 | Kanvas ada di container sendiri (di luar chat), chat hanya thinking/working/tanya | UI di luar lingkup. Kontrak event dan state harus cukup untuk UI itu. |
| 3 | Sesi agent, chat, kanvas, dan perubahan user harus terekam | Perlu catatan pesan, run/langkah, versi dataset, revisi kanvas. |
| 4 | Tool dan komponen harus generik untuk semua bisnis; AI menyusun perhitungan; komponen hanya visual | Fondasi: dataset generik, query generik, resep, widget binding. |
| 5 | Target 0–3 detik per proses | Anggaran waktu per langkah, streaming, anggaran token. Definisi "proses" ada di §6.5. |
| 6 | File menempel di bubble user; daftar aset di halaman Aset | Menentukan bentuk event/lampiran; UI mengikuti. Aset milik workspace, data milik chat. |
| 7 | Pertanyaan/approval muncul di atas composer dengan opsi + rekomendasi | Satu mekanisme `request_decision`, bukan dua tool terpisah. |
| 8 | Data demo dihapus | `muat_data_demo` dibuang dari jalur produksi. |
| 9 | AI boleh membuat kolom turunan/rumus sendiri | Bahasa ekspresi aman (bukan kode bebas). |
| 10 | Resep per percakapan | `recipe.thread_id`; tidak ada pustaka global. |
| 11 | Tiap chat punya data sendiri | `dataset.thread_id`. Aset/file tetap level workspace. |
| 12 | Boleh join dan gabung kanvas | Join tervalidasi; gabung = salin snapshot + lineage. |
| 13 | Approval dipakai saat AI bertanya, dan untuk membuat/menghapus kanvas dengan alasan | `request_decision` dengan `kind`; mutasi punya alasan + dampak. |
| 14 | Model tetap DeepSeek | `deepseek-chat` untuk tool calling; bukan reasoner secara default. |
| 15 | Setiap aksi mesin meninggalkan log debug di server console | Logger terstruktur (JSON per baris) dengan korelasi workspace/thread/run; tidak pernah dikirim ke klien. §7.5. |
| 16 | Jejak tool hanya di server log; chat menampilkan thinking/working; rencana agent di tab terpisah | `tool_started`/`tool_finished` keluar dari stream klien; `phase` dan `plan_updated` menjadi input UI. §7.6. |
| 17 | Penulisan kode memakai bahasa Inggris | Nama fungsi, tipe, field, enum, kode error, event, komentar, dan pesan log berbahasa Inggris. Copy untuk pengguna tetap Bahasa Indonesia. §7.7. |

## 3. Prinsip rancangan

1. **AI memilih, mesin menghitung.** AI tidak pernah menulis angka bisnis; semua angka berasal
   dari eksekusi deterministik (`decimal.js`) atas dataset. Setiap angka bisa dilacak ke
   dataset versi + spec.
2. **Pengetahuan bisnis adalah data, bukan kode.** "HPP", "omzet", "MRR" tidak pernah menjadi
   nama tool. Ia nama kolom, peran kolom, atau resep yang disimpan.
3. **Satu bentuk data untuk semua.** Upload, hasil query, hasil join, hasil resep: semuanya
   dataset. Tidak ada jenis dataset khusus domain.
4. **Validasi, bukan gerbang.** Yang diperiksa: kolom ada, tipe cocok, hak pakai. Bukan "sudah
   isi HPP?". Kegagalan → kode + usulan, lalu AI memutuskan.
5. **Anggaran, bukan limit tak terbatas.** Setiap run punya batas putaran model, waktu, dan
   token; loop yang tidak menghasilkan progres dihentikan.
6. **Tidak ada sunyi lebih dari 3 detik.** Setiap langkah mengirim event; yang lama mengirim
   progres/heartbeat.
7. **State kecil, data di DB.** Checkpoint hanya menyimpan ID dan ringkasan; angka, baris,
   riwayat lengkap ada di tabel.
8. **Komponen UI adalah perender.** Ia menerima dataset + mapping; tidak tahu domain.

## 4. Rancangan data dan tool generik

### 4.1 Bentuk data

Usulan tipe (bukan kode yang sudah ada):

```ts
type ColumnType = "number" | "string" | "date" | "boolean";
type ColumnRole =
  | "identifier"   // unique per row, used for joins
  | "dimension"    // category, used for grouping
  | "measure"      // numeric value that can be summed/averaged
  | "time"         // date/time
  | "status"       // small enum used for filtering
  | "text"
  | "unknown";

interface ColumnMeta {
  name: string;              // original column name from the file
  type: ColumnType;
  role: ColumnRole;          // AI suggestion, user can correct
  unit?: string;             // "IDR", "%", "unit", "hour" — free text, not an enum
  nullable: boolean;
  description?: string;
  stats?: { count: number; nulls: number; distinct: number; sample: unknown[]; min?: unknown; max?: unknown };
  confidence?: number;       // AI suggestion only (0..1)
}

interface DatasetMeta {
  id: string;
  threadId: string;          // decision: data belongs to the conversation
  name: string;
  kind: "raw" | "derived";   // not "estimasi"/"rekonsiliasi"
  version: number;
  columns: ColumnMeta[];
  rowCount: number;
  provenance: {
    fileIds?: string[];
    query?: QuerySpec;
    recipeId?: string;
    parents?: { datasetId: string; version: number }[];
  };
  createdBy: "user" | "agent";
}
```

- **Baris tidak ikut di state agent.** Baris disimpan di tabel `dataset_rows`
  (`dataset_id`, `row_index`, `data jsonb`); AI hanya melihat metadata + sampel terbatas.
- **Profil kolom dihitung sekali saat ingest** (null, distinct, min/max, sampel). Bukan
  dihitung ulang tiap percakapan.
- **Kamus data** adalah `columns` di atas: peran, satuan, deskripsi, keyakinan. AI boleh
  mengisi/mengubah lewat tool `update_data_dictionary`; user boleh mengoreksi; koreksi user menang.

### 4.2 Bagaimana ini bekerja untuk bisnis yang berbeda

Tidak ada daftar "jenis bisnis". Yang universal hanya tipe, peran, dan kata kerja. AI
membaca data lalu mengusulkan peran dari bukti:

- kolom dengan 4 nilai berulang dan persentase → `status`;
- kolom angka ~Rp, unik per baris → `measure` dengan unit `IDR`;
- kolom tanggal → `time`;
- kolom ID → `identifier`.

Setelah itu definisi bisnis ditulis sebagai resep per percakapan, misalnya
`omzet = sum(jumlah) where status = "lunas"`. Bisnis lain menulis definisinya sendiri. Operasi
yang dipakai sama.

### 4.3 Query spec dan bahasa ekspresi

AI tidak menulis SQL atau JavaScript bebas. AI menulis `QuerySpec` yang divalidasi:

```ts
interface QuerySpec {
  source: string;                                       // dataset id
  joins?: Array<{
    with: string;
    how: "left" | "inner";
    on: Array<{ left: string; right: string }>;
  }>;
  where?: string;                                       // expression
  derive?: Array<{ name: string; expr: string; unit?: string }>;
  groupBy?: string[];
  metrics?: Array<{
    name: string;
    fn: "sum" | "avg" | "min" | "max" | "count" | "count_distinct";
    column?: string;
  }>;
  having?: string;
  sort?: Array<{ column: string; dir: "asc" | "desc" }>;
  limit?: number;
}
```

Aturan:

- Parser ekspresi sendiri (AST), bukan `eval`/`new Function`. Fungsi yang diizinkan: aritmetika,
  perbandingan, `and/or/not`, `if`, `coalesce`, `round`, tanggal (`hari_antar`, `bulan`), teks
  (`lower`, `contains`). Tidak ada akses jaringan/file/loop.
- Tipe diperiksa sebelum jalan: `sum` hanya untuk angka, `join` butuh tipe kunci yang sama.
- Uang memakai `decimal.js`; pembulatan hanya di output.
- Null punya arti jelas: `x * null` → null, bukan nol.
- Batas: maksimum baris hasil, ukuran hasil, waktu eksekusi. Pelanggaran → kode error.
- `join` memeriksa keunikan kunci dan memberi peringatan bila menghasilkan baris berlipat.

### 4.4 Katalog tool target

Kira-kira 15 tool, semuanya generik. Nama boleh diubah, yang penting pembagiannya.

| Kelompok | Tool | Kegunaan |
|---|---|---|
| Baca | `list_datasets` | daftar dataset thread: nama, kolom, jumlah baris, versi |
| Baca | `profile_dataset` | statistik + sampel + kamus kolom sebuah dataset |
| Baca | `sample_rows` | N baris, projection kolom tertentu |
| Baca | `distinct_values` | nilai unik + frekuensi satu kolom |
| Hitung | `run_query` | validasi + eksekusi `QuerySpec`; hasil berupa preview + `datasetId` hasil |
| Hitung | `save_recipe` / `list_recipes` / `use_recipe` | resep per thread |
| Kamus | `update_data_dictionary` | simpan/koreksi peran, satuan, deskripsi kolom |
| Tampil | `create_widget` / `update_widget` / `delete_widget` | widget terikat ke `datasetId` + mapping |
| Kanvas | `create_canvas`, `list_canvases`, `add_component`, `update_component`, `delete_component`, `move_component`, `link_canvases`, `unlink_canvases`, `delete_canvas` | tool kanvas yang sudah ada; `delete_canvas` belum ada, perlu ditambah |
| Rencana | `update_plan` | langkah untuk tab rencana; dikirim dalam giliran yang sama dengan tool lain, tidak boleh menambah panggilan model |
| Keputusan | `request_decision` | pertanyaan / input data / persetujuan; alasan, pilihan, rekomendasi, dampak |

Tool yang dihapus atau digabung:

| Sekarang | Pengganti |
|---|---|
| `hitung_estimasi_laba`, `cocokkan_income`, `jalankan_analisis` | `run_query` + `save_recipe` |
| `simpan_hpp` | dataset (kolom/nilai); bukan tool khusus |
| `baca_file`, `petakan_kolom` | ingest + profil otomatis saat upload; AI memakai `profile_dataset` / `update_data_dictionary` |
| `verifikasi_hasil` | invarian divalidasi mesin setelah query; bukan panggilan model |
| `perbarui_rencana` | `update_plan`: tetap ada untuk tab rencana; tidak boleh memicu putaran model sendiri |
| `tanya_pengguna`, `usulkan_tindakan`, `terapkan_perubahan` | satu `request_decision` + apply yang disetujui |
| `muat_data_demo` | dihapus dari produksi |
| `daftar_komponen` | tidak perlu; tipe widget adalah kontrak statis di prompt |
| Nama tool kanvas lama (`buat_kanvas`, `daftar_kanvas`, `tambah_komponen`, `ubah_komponen`, `hapus_komponen`, `pindah_komponen`, `hubungkan_kanvas`, `putus_hubungan`) | nama Inggris: `create_canvas`, `list_canvases`, `add_component`, `update_component`, `delete_component`, `move_component`, `link_canvases`, `unlink_canvases` |

Catatan rencana: `update_plan` hanya untuk tab rencana dan tidak boleh menjadi putaran
tersendiri. Bila AI perlu memperbarui rencana, ia mengirim `update_plan` bersama tool call lain
di giliran yang sama. Rencana tetap tersedia sebagai data untuk UI; jejak tool tetap hanya di
server log.

### 4.5 Resep

```ts
interface Recipe {
  id: string;
  threadId: string;
  name: string;             // "Pendapatan bersih klinik"
  description: string;      // business sentence: used by the AI to pick a recipe
  spec: QuerySpec;
  outputColumns: string[];
  version: number;
  createdBy: "agent" | "user";
}
```

- Per percakapan (keputusan pemilik). Tidak ada pustaka global di fase ini.
- Resep adalah data: tidak ada eksekusi kode.
- Resep bisa dipakai ulang di pesan berikutnya di chat yang sama.

### 4.6 Widget: menunjuk data, bukan nama sumber

`SUMBER_VALID` dan resolver nama tetap diganti binding:

```ts
interface WidgetBinding {
  widgetType: "kartu" | "tabel" | "grafik_batang" | "grafik_garis" | ...; // existing types
  datasetId: string;
  datasetVersion: number;
  title: string;
  mapping: { label?: string; value?: string; x?: string; series?: string[] };
  // provenance: query / recipe that produced the dataset
}
```

Dengan begitu tabel income mentah bisa tampil tanpa HPP. HPP hanya mengganggu widget yang
memang membutuhkan kolom itu.

### 4.7 Join, gabung kanvas, isolasi

- **Join** di dalam thread memakai `QuerySpec.joins`. Kunci dipilih AI dari profil; mesin
  memeriksa kardinalitas dan memberi peringatan bila baris berlipat.
- **Gabung kanvas lintas chat**: dataset sumber **disalin** ke chat tujuan sebagai snapshot,
  dengan `provenance.parents` yang menunjuk asal (thread, dataset, versi). Bukan link hidup;
  perubahan di chat sumber tidak mengubah kanvas gabungan. Dataset dengan hash isi sama boleh
  di-dedupe.
- **Isolasi**: dataset dan resep milik satu thread tidak terlihat dari thread lain. File
  (aset) tetap milik workspace.

### 4.8 Keputusan dan persetujuan

Satu mekanisme untuk semua kebutuhan AI:

```ts
interface DecisionRequest {
  kind: "question" | "input_data" | "approval";
  question: string;
  reason: string;
  options?: Array<{ label: string; value: unknown; recommended?: boolean }>;
  impact?: { summary: string; diff?: unknown };
}
```

- Untuk pertanyaan: 2–3 pilihan + satu ditandai rekomendasi; user tetap bisa mengetik bebas.
- Untuk persetujuan: tampilkan alasan, dampak, dan diff. `delete_canvas` dan operasi merusak
  lainnya wajib lewat sini.
- Mutasi aditif yang bisa di-undo (tambah widget, dataset turunan) boleh langsung diterapkan
  dengan catatan undo; ini perlu diputuskan pemilik — default usulan dokumen ini.
- Persetujuan tetap invarian kode (status pending dicek di server), bukan kesopanan prompt.

## 5. Alur target

### 5.1 Upload

```
POST /api/files (threadId)
  → parse CSV/XLSX (sekali)
  → simpan dataset raw v1 + baris
  → hitung profil kolom (null, distinct, min/max, sampel)          [tanpa LLM]
  → event: dataset_created
```

Tidak ada panggilan model di jalur upload.

### 5.2 Satu pesan user

```
POST /api/agent/stream { threadId, message }
  RUN SNAPSHOT: baca sekali konteks yang perlu saja (dataset meta, kanvas, dsb)
  PUTARAN MODEL #1
    AI melihat ringkasan dataset (bukan semua baris)
    AI → tool (bisa beberapa dalam satu jawaban):
      profile_dataset, sample_rows, distinct_values      ← baca, boleh paralel
      run_query(spec)
      save_recipe, update_data_dictionary
      create_widget / update_widget
      update_plan (opsional; satu giliran dengan tool lain → tab rencana)
    Server: validasi → eksekusi → simpan hasil → kembalikan ringkasan
  PUTARAN MODEL #2 (hanya bila perlu)
    AI membacakan hasil / mengajukan keputusan / jawaban akhir   [streaming]
  SELESAI: event run_completed
```

Aturan agar tidak meledak:

- Target normal **≤ 2 panggilan model per pesan**; maksimum 4 untuk kasus kompleks.
- Bila AI mengeluarkan beberapa tool call dalam satu jawaban, semua tool **baca** dijalankan
  paralel. Tool tulis tetap berurutan; tool yang butuh izin berhenti di `request_decision`.
- Hasil tool ke model berupa **ringkasan**: skema, jumlah baris, 5–10 baris contoh, ID dataset
  hasil. Bukan seluruh hasil.
- Penolakan/validasi gagal mengembalikan kode terstruktur (contoh di bawah). AI boleh
  memperbaiki spec **satu kali**; bila gagal dengan kode sama, ia harus bertanya atau
  menyatakan tidak bisa. Bukan mengulang tanpa akhir.

```json
{ "ok": false, "code": "COLUMN_NOT_FOUND", "field": "hpp",
  "message": "Column hpp not found in dataset income_20261221",
  "suggestions": ["ask the user for HPP", "compute without HPP", "use harga_satuan"] }
```

### 5.3 Contoh bisnis lain (bukti generalisasi)

Dataset `invoice_klinik.xlsx`: `tanggal, pasien_id, tindakan, dokter, tarif, diskon, status_bayar`.

1. Profil: `tindakan` → dimension, `tarif`/`diskon` → measure IDR, `status_bayar` → status.
2. AI bertanya: "Pendapatan dihitung hanya untuk status Lunas atau semua?"
3. Resep: `pendapatan_klinik = sum(tarif - diskon) where status_bayar = "Lunas"`.
4. `run_query` group by `tindakan` → dataset hasil → widget grafik.

Tidak ada kode yang menyebut klinik, tarif, atau tindakan. Operasi yang sama menghasilkan
analisis retail, jasa, atau SaaS.

## 6. Kinerja

### 6.1 Perbaikan dan dampaknya

| # | Sekarang | Perbaikan | Hasil yang dituju |
|---|---|---|---|
| 1 | 2 hidrasi per putaran model + 1 per tool call | Satu `RunSnapshot` per run: muat sekali, pakai ulang; guard memakai snapshot | hidrasi per run: 1, bukan 12–20 |
| 2 | Tiap tool call memvalidasi dengan hidrasi penuh | Validasi di memori terhadap snapshot | validasi < 1 ms |
| 3 | 5–10 panggilan model per pesan | batch tool call; `verifikasi_hasil` jadi validasi mesin; `update_plan` hanya ikut giliran yang sama; target 1–2 panggilan | waktu per pesan turun drastis |
| 4 | `model.invoke` tanpa streaming; `message_delta` di akhir | `stream()` token + event `phase` | token pertama terlihat; tidak ada jeda sunyi |
| 5 | `maxOutputTokens: 1024` untuk semua | anggaran per jenis giliran: tool-call ≤ 300, jawaban ≤ 500–800 | generasi selesai lebih cepat |
| 6 | tool call berurutan | baca paralel (`Promise.all`), tulis berurutan | panggilan baca N kali ≈ satu kali |
| 7 | Hasil tool penuh masuk `messages` & checkpoint | ringkasan ke model; hasil lengkap di DB; riwayat diringkas | token & checkpoint lebih kecil |
| 8 | Semua riwayat pesan ikut di state tiap superstep | state hanya ID + ringkasan; riwayat di tabel pesan | checkpoint tidak membengkak per percakapan |
| 9 | Snapshot kanvas penuh tiap mutasi | event delta: `widget_created`, `widget_updated`, dst. | payload kecil |
| 10 | Data profil dihitung berulang | profil sekali saat ingest; cache query `(dataset versi, hash spec)` | jawaban kedua instan |
| 11 | Denial guard → model → ulang | kode error + aturan "perbaiki sekali"; deteksi panggilan duplikat | tidak ada loop panjang |
| 12 | `recursionLimit` = satu-satunya batas | anggaran eksplisit: putaran, waktu, token | berhenti dengan pesan jelas, bukan error LangGraph |

### 6.2 Hal yang tidak perlu diganti

- LangGraph dan `PostgresSaver` tetap boleh dipakai. Yang penting state-nya ramping.
- DeepSeek tetap (`deepseek-chat`), `temperature` rendah.
- `decimal.js` dan mesin angka deterministik tetap.
- Renderer komponen tetap; hanya inputnya berubah jadi binding.

### 6.3 Anggaran per pesan (usulan)

| Anggaran | Nilai |
|---|---|
| Panggilan model | normal ≤ 2; maksimum 4 |
| Tool call | ≤ 12 |
| Waktu dinding | 30 detik; setelah itu hentikan dengan state bisa dilanjut |
| Token output per giliran | 300 (tool call) / 500–800 (jawaban) |
| Panggilan tool duplikat | hentikan setelah 1 pengulangan |
| `recursionLimit` | tetap tinggi sebagai pengaman (mis. 40); anggaran di atas yang mengontrol |

Bila anggaran habis: kirim `run_completed { status: "partial" }` + pesan singkat yang bisa
ditindaklanjuti, bukan error mentah. Pengguna bisa "lanjutkan".

### 6.4 Instrumentasi (kerjakan lebih dulu)

- Tambah metrik per run: `wall_ms`, `llm_calls`, `llm_ms`, `llm_ttft_ms`, `tool_ms`, `db_ms`,
  `hydrate_count`, `prompt_tokens`, `completion_tokens`, `tool_calls`.
- `agent_runs` sudah ada (token, waktu, status); `tool_traces` sudah ada (durasi). Tambahkan
  kolom `metrics jsonb` atau panggil OpenTelemetry dengan `run_id` sebagai trace id.
- Tanpa baseline, angka target di bawah tidak bisa dibuktikan. Ukur dulu kondisi sekarang
  dengan skenario tetap, lalu bandingkan sesudah.

### 6.5 Target angka

Definisi "proses" yang dipakai dokumen ini: satu langkah yang terlihat oleh pengguna
(satu operasi tool atau satu giliran model), bukan satu request penuh.

| Ukuran | Target |
|---|---|
| Umpan balik UI setelah pesan dikirim | ≤ 300 ms |
| Operasi tool deterministik (query ≤ 5.000 baris, tulis widget) | p95 ≤ 300 ms |
| Token pertama model | p50 ≤ 1,5 s; p95 ≤ 3 s |
| Jeda event | ≤ 2 s; heartbeat `phase` tiap 1 s |
| Request sederhana (≤ 1 putaran model) | p50 ≤ 3 s |
| Request 2 putaran model | ≤ 8 s |
| Hidrasi per run | ≤ 1 |

Catatan jujur: total waktu generasi model berada di luar kendali kita. "0–3 detik" bisa
dijanjikan untuk operasi deterministik dan token pertama; total jawaban model bisa lebih.
Karena itu jawaban harus streaming dan setiap langkah mengirim progres.

## 7. Perubahan backend dan penyimpanan

### 7.1 Tabel

| Tabel | Perubahan |
|---|---|
| `datasets` | tambah `thread_id`; hapus check constraint `kind`; `kind` jadi `raw`/`derived`; `columns` (jsonb) untuk kamus; `version` per thread |
| `dataset_rows` (baru) | `dataset_id`, `row_index`, `data jsonb` |
| `recipes` (baru) | `id`, `thread_id`, `name`, `description`, `spec jsonb`, `output_columns`, `version` |
| `messages` (baru) | `id`, `thread_id`, `run_id`, `role`, `content`, `attachments`, `created_at` |
| `agent_runs` | tambah `metrics jsonb` (llm_ms, ttft, hydrate_count, ...) |
| `canvas_revisions` (baru) | `canvas_id`, `revision`, `snapshot jsonb`, `actor`, `run_id`, `created_at` |

`agent_runs` dan `tool_traces` sudah ada dan dipakai. Rekam juga jawaban keputusan
(`user_answers` sudah ada) agar replay lengkap.

### 7.2 State agent

Sekarang: `messages` penuh, `plan`, `canvasSummary`, `datasetRefs`, `pendingInterrupt`
(`main/lib/agent/state.ts:24–50`).

Target: state hanya berisi `threadId`, `runId`, `stepCount`, `budget`, `pendingDecisionId`,
`lastDatasetId` — ID dan angka kecil. Riwayat pesan ada di tabel `messages`; riwayat tool ada di
`tool_traces`; angka ada di dataset. Checkpointer tetap menyimpan posisi untuk resume, tetapi
payloadnya kecil.

Bila ingin tetap memakai `messages` di state LangGraph untuk percakapan, batasi dengan
pemangkasan (mis. hanya 10 pesan terakhir + ringkasan) dan jangan simpan hasil tool mentah.

### 7.3 Event SSE untuk klien

Event yang ada sekarang: `run_started`, `plan_updated`, `tool_started`, `tool_finished`,
`canvas_updated`, `message_delta`, `input_required`, `approval_required`, `run_completed`,
`error`, `usage_updated` (`main/lib/agent/trace.ts`).

Perubahan yang perlu:

- `message_delta` benar-benar dikirim per token (model streaming).
- Tambah `phase`: `{ state: "thinking" | "working" | "done", label?, elapsed_ms? }`. `label`
  adalah kalimat kasar untuk "sedang melakukan apa" (contoh: "Membaca data", "Menghitung
  total"). Tidak berisi nama tool, argumen, hasil, atau durasi tool.
- `plan_updated` tetap dikirim untuk tab rencana (judul langkah + status).
- **`tool_started` dan `tool_finished` dihapus dari stream klien.** Semua jejak tool hanya ke
  server log (§7.5); tidak dirender UI. Bila perlu stream debug internal, buat channel
  terpisah yang tidak dimuat UI.
- Ganti `canvas_updated` snapshot penuh dengan delta per perubahan.
- Satukan `input_required` / `approval_required` menjadi `decision_required`
  (`kind`: `question` | `input_data` | `approval`) beserta pilihan + rekomendasi.
- `run_completed { status: completed | interrupted | partial | failed }`.

Yang dikirim ke klien hanya: `run_started`, `phase`, `plan_updated`, `message_delta`,
`decision_required`, `canvas_updated` (delta), `run_completed`, `error`, `usage_updated`.
`dataset_created`, `dataset_updated`, `recipe_saved` dan seluruh jejak tool masuk server log,
bukan chat.

### 7.4 Rekam & putar ulang

Minimum untuk kebutuhan keputusan #3: pesan, run, langkah tool, versi dataset, keputusan user,
dan revisi kanvas. Replay = membaca event secara berurutan dan merender ulang state; tidak
memanggil model.

### 7.5 Server debug log (console)

Tujuan: setiap aksi mesin meninggalkan jejak di server console (stdout) supaya pemilik bisa
melihat apa yang AI lakukan dan apa yang sistem lakukan. Log ini untuk operator; tidak pernah
dikirim ke klien dan tidak dirender di UI.

Bentuk: satu baris JSON per event lewat satu helper
(`main/lib/observability/log.ts`), contoh:

```json
{"ts":"2026-12-21T06:24:10.512Z","level":"info","event":"tool.finished",
 "workspace_id":"...","thread_id":"...","run_id":"...","step":3,
 "tool":"run_query","status":"ok","duration_ms":87,"error_code":null}
```

Aturan:

- Satu helper logger (`log.debug/info/warn/error`), bukan `console.log` tersebar. Nama event
  dan field berbahasa Inggris.
- Konteks korelasi diambil otomatis dari AsyncLocalStorage yang sudah ada
  (`runContextStorage`): `workspace_id`, `thread_id`, `run_id`, `step`.
- Level: `debug` untuk detail internal, `info` untuk tonggak langkah, `warn` untuk penolakan
  validasi/retry, `error` untuk kegagalan. Ambang lewat env `ATHENA_LOG_LEVEL`; default `info`.
- Jangan log rahasia, token, baris penuh, atau PII. Argumen/hasil diringkas dan dipotong
  (misalnya ≤ 500 karakter; hanya kunci); simpan `args_hash` untuk korelasi.
- Console log di Vercel bersifat sementara. Rekaman durable tetap di `agent_runs`,
  `tool_traces`, `messages`, `canvas_revisions` (§7.4). Logger bukan pengganti record DB.
- Jangan mencatat isi pikiran model. Log mencatat event: panggilan model, nama tool, ringkasan
  argumen/hasil, keputusan, error.

Minimum event yang dicatat:

| Event | Level | Kapan |
|---|---|---|
| `run.start` / `run.end` | info | pesan masuk dan selesai; status, wall_ms |
| `llm.call.start` / `llm.call.end` | info | model, latency, token in/out, nama tool yang dipilih |
| `tool.call.start` / `tool.call.end` | info | nama, args ringkas, status, durasi, error_code |
| `validation.failed` | warn | kode, field, usulan |
| `query.start` / `query.end` | debug | dataset, operasi, jumlah baris masuk/keluar, durasi |
| `dataset.created` / `dataset.updated` | info | id, kind, jumlah baris, asal |
| `widget.created` / `widget.updated` / `widget.deleted` | info | canvas id, dataset, actor |
| `decision.requested` / `decision.answered` | info | kind, jumlah opsi, hasil |
| `workspace.hydrated` | debug | durasi, jumlah baris, jumlah query |
| `ingest.start` / `ingest.end` | info | ukuran file, jumlah baris, durasi |
| `budget.exhausted` | warn | alasan, step, waktu |
| `error` | error | kode, pesan, stack |

### 7.6 Kontrak chat dan tab rencana agent

Dokumen ini tidak mengatur implementasi UI (diambil alih pemilik produk). Yang diatur adalah
apa yang boleh tampil di chat dan event apa yang disediakan backend.

Chat hanya berisi percakapan:

- bubble user + lampiran (file pill);
- status assistant: `thinking` → `working` (label kasar "sedang melakukan apa");
- jawaban akhir berupa teks streaming;
- kartu pertanyaan/persetujuan di atas composer (opsi + satu ditandai rekomendasi).

Tidak tampil di chat: nama tool, argumen, hasil, durasi, pesan "Ditolak", langkah rencana,
maupun log. Semua itu hanya server log (§7.5).

Tab rencana agent (`plan_updated`): daftar langkah beserta status (`pending`, `in_progress`,
`done`, `blocked`). Tab ini menjawab "apa yang direncanakan", bukan "tool apa yang dipanggil";
jejak tool tidak ditampilkan di sini.

`thinking` / `working` adalah status proses, bukan chain-of-thought. `deepseek-chat` tidak
memberikan teks alasan internal untuk ditampilkan.

Event yang dibutuhkan UI: `phase`, `plan_updated`, `message_delta`, `decision_required`,
`canvas_updated` (delta), `run_completed`, `error`.

### 7.7 Kaidah penulisan (bahasa Inggris)

Mulai dari pekerjaan ini, semua yang ditulis untuk kode memakai bahasa Inggris:

- nama fungsi, variabel, tipe, field API/JSON, nilai enum, konstanta, nama event, kode error,
  nama tabel/kolom DB, komentar, dan pesan log;
- contoh: `run_query`, `request_decision`, `COLUMN_NOT_FOUND`, `dataset_id`, `working`;
- nama lama yang masih berbahasa Indonesia dimigrasikan saat file/bagian itu disentuh; jangan
  menambah nama Indonesia baru.

Yang tetap Bahasa Indonesia: copy yang dilihat pengguna (teks UI, pertanyaan dan jawaban AI,
judul langkah rencana) karena penggunanya penjual Indonesia. Bila pemilik ingin UI juga
berbahasa Inggris, ubah butir ini.

Dokumen ini ditulis dalam Bahasa Indonesia; kaidah di atas berlaku untuk kode dan log.

## 8. Urutan pengerjaan dan kriteria selesai

Setiap milestone bisa dikerjakan dan diuji terpisah. Jangan mulai dari mengubah prompt.

### M0 — Ukur baseline
- Tambah metrik run (`metrics`), hitung hidrasi, panggil model, token.
- Pasang logger terstruktur (§7.5) di ingest, graph, tool, query, dan workspace hydration.
  Logger ini sekaligus jadi sumber angka baseline.
- Siapkan 3 dataset uji (retail, jasa, klinik/SaaS) dengan skema berbeda.
- **AC:** laporan baseline p50/p95 untuk skenario "tampilkan total per kategori".
  Mencatat jumlah panggilan model, hidrasi, dan waktu per tahap. Satu skenario menghasilkan
  jejak log lengkap dengan `workspace_id`/`thread_id`/`run_id` dan tanpa rahasia/PII.

### M1 — Lapisan data generik (tanpa LLM)
- Tipe dataset generik, `dataset_rows`, profil kolom, kamus.
- Parser ekspresi + validator + eksekutor `QuerySpec` (decimal, batas).
- **AC:** spec yang sama menghasilkan angka benar untuk 3 dataset; kolom hilang mengembalikan
  `COLUMN_NOT_FOUND`; tidak ada istilah domain di modul baru; unit test untuk validasi.

### M2 — Tool generik, guard domain dicabut
- Tambah tool baru: `profile_dataset`, `run_query`, `save_recipe`, `update_data_dictionary`,
  `create_widget` binding, `request_decision`, `update_plan`.
- Prompt ditulis ulang: alur profil → putuskan → query → tampil; hapus HPP dari prompt.
- Hapus penolakan `hppKosong`/`adaEstimasi` dari `periksaTool`.
- **AC:** agent menjawab benar untuk 3 bisnis tanpa perubahan kode; pada dataset tanpa HPP,
  tabel/total tetap tampil dan widget laba meminta input lewat keputusan; tidak ada error
  recursion di skenario yang sama; setiap kegagalan memakai kode terstruktur; stream klien
  tidak lagi memuat `tool_started`/`tool_finished`; `phase`, `plan_updated`, `message_delta`,
  dan `decision_required` tersedia untuk chat dan tab rencana.

### M3 — Resep dan widget binding
- Resep per thread; widget menunjuk dataset + mapping; hapus `SUMBER_VALID` dan nama sumber
  tetap.
- Migrasi 4 template lama menjadi resep bawaan atau dibuang.
- **AC:** widget bisa menunjuk dataset raw maupun derived; data mentah tampil tanpa HPP;
  tidak ada referensi `rekonsiliasi.per_pesanan` yang di-hardcode; resep bisa dipakai ulang di
  thread yang sama, tidak terlihat di thread lain.

### M4 — Kecepatan
- `RunSnapshot` sekali per run; replace semua `getGuardContext` hidrasi.
- Batch tool call; baca paralel; `verifikasi_hasil` jadi validasi mesin; `update_plan` ikut
  giliran yang sama.
- Streaming model; phase event; batasi `maxOutputTokens` per giliran.
- State ramping; hasil tool diringkas; cache query.
- Anggaran + deteksi duplikat; recursionLimit jadi pengaman.
- **AC:** hidrasi per run ≤ 1; panggilan model normal ≤ 2; token pertama p95 ≤ 3 s;
  tidak ada event gap > 2 s; skenario baseline membaik sesuai §6.5; budget habis → `partial`.
  Jeda > 3 s harus selalu punya `phase`/heartbeat dan tidak pernah berupa tool trace.

### M5 — Pembersihan dan rekam/putar
- Hapus `muat_data_demo` dari jalur produksi; hapus data demo dari seed.
- Tabel `messages`, `canvas_revisions`; event replay; metrik lengkap.
- **AC:** sesi bisa diputar ulang tanpa memanggil model; data demo tidak muncul di daftar
  aset/sumber.

## 9. Rencana uji

Skenario wajib:

1. **Retail tanpa HPP.** Upload 440 baris income. "Tampilkan tabel data pencairan dan totalnya"
   harus berhasil tanpa HPP. "Hitung laba" harus meminta nilai HPP (pertanyaan, bukan
   penolakan).
2. **Jasa.** Kolom `jam`, `tarif`, `klien`: total per klien dan jam × tarif.
3. **Klinik.** Skema di §5.3: kategori tindakan, filter status bayar.
4. **Error path.** Kolom tidak ada, tipe salah (`sum` teks), join dengan kunci duplikat.
5. **Isolasi.** Dataset thread A tidak terlihat di thread B.
6. **Gabung kanvas.** Gabung dua chat: snapshot tersalin, asal tercatat, perubahan sumber
   tidak mengubah tujuan.
7. **Percakapan panjang.** Setelah 20 pesan, waktu dan ukuran checkpoint tidak membesar tanpa
   batas.
8. **Loop.** Paksa penolakan berulang: run berhenti dengan `STEP_LIMIT` cepat, bukan error
   LangGraph.
9. **Latensi.** Ukur p50/p95 sesuai §6.5; simpan hasil di tabel metrik run.
10. **Replay.** Event sesi menghasilkan kanvas yang sama tanpa panggilan model.
11. **Server debug log.** Satu skenario menghasilkan `run.*`, `llm.call.*`, `tool.call.*`,
    `query.*` dan `validation.*` di console dengan `workspace_id`/`thread_id`/`run_id`;
    tidak ada baris penuh, rahasia, atau token di log.
12. **Kontrak chat.** Respons SSE ke klien tidak berisi `tool_started`/`tool_finished`; yang
    tampil hanya `phase`, `plan_updated` (tab rencana), `message_delta`, dan kartu keputusan.

## 10. Risiko dan hal yang masih terbuka

- **Ukuran data.** Mesin query di TypeScript + memori cukup untuk ribuan baris (batas upload
  sekarang 5.000 baris per file). Bila nanti ratusan ribu baris, perlu pushdown agregasi ke
  SQL. Belum diputuskan; ukur di M1.
- **Cakupan kanvas.** Dokumen ini mengasumsikan dataset dan resep milik thread; kanvas tetap
  milik workspace. Perlu konfirmasi bila kanvas juga harus punya thread.
- **Tier approval.** Usulan: mutasi aditif yang bisa di-undo langsung diterapkan; hapus/timpa/
  gabung wajib persetujuan. Belum dikunci pemilik.
- **Label "thinking".** `deepseek-chat` tidak mengirim chain-of-thought. Yang ditampilkan
  adalah status + timer + rencana ringkas, bukan isi pikiran. `deepseek-reasoner` lebih lambat
  dan tidak dianjurkan untuk target ini.
- **Angka target.** §6.5 adalah usulan. Setelah M0, ganti dengan baseline nyata.
- **UI.** Perubahan bentuk event dan binding widget harus dikoordinasikan dengan pemilik UI.
  Dokumen ini sengaja tidak mengatur detail tampilan.

## Lampiran A — Peta rujukan kode (kondisi saat audit)

| Lokasi | Isi |
|---|---|
| `main/lib/agent/graph.ts:143–145` | `buildWorkspaceContextPrompt` → 2 hidrasi |
| `main/lib/agent/graph.ts:351` | konteks dibangun tiap putaran model |
| `main/lib/agent/graph.ts:365–366` | `maxOutputTokens: 1024`, `model.invoke` |
| `main/lib/agent/graph.ts:450` | tool loop berurutan |
| `main/lib/agent/graph.ts:475` | guard context per tool call |
| `main/lib/agent/graph.ts:595–611` | snapshot kanvas penuh tiap mutasi |
| `main/lib/agent/graph.ts:823`, `:854` | `recursionLimit: 25` |
| `main/lib/agent/tools.ts:830` | `periksaTool` |
| `main/lib/agent/tools.ts:844–857` | guard HPP/estimasi |
| `main/lib/agent/model.ts:9–17` | prompt mengunci alur HPP |
| `main/lib/agent/model.ts:48` | default `maxTokens: 320` |
| `main/lib/agent/state.ts:24–50` | channel state (termasuk `messages` penuh) |
| `main/lib/agent/checkpointer.ts:64` | `PostgresSaver` Supabase |
| `main/lib/db/repositories/workspaces.ts:81` | `hydrateWorkspace` |
| `main/lib/db/repositories/workspaces.ts:121–133` | memuat seluruh penjualan/income |
| `main/lib/db/services/workspace.ts:34–45` | `getGuardContext` → hidrasi penuh |
| `main/lib/db/schema/datasets.ts:22`, `:55–58` | dataset milik workspace; constraint 4 kind |
| `main/lib/analysis/templates.ts:33` | `SUMBER_VALID` |
| `main/app/api/agent/stream/route.ts:242–247` | `message_delta` setelah run selesai |
| `main/lib/agent/trace.ts` | daftar event SSE saat ini |
