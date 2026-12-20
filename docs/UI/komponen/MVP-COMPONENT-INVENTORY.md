# Inventaris Komponen MVP Athena

## Komponen sistem, komponen AI, template analisis, dan prioritas implementasi

Dokumen ini mendefinisikan komponen yang perlu dibuat untuk MVP Athena. Komponen dibagi menjadi dua kelompok utama:

1. **System Components:** komponen dasar aplikasi yang selalu mengelola workspace, chat, canvas, navigasi, dan state UI.
2. **AI Components:** komponen analisis yang dipilih dan disusun oleh agent berdasarkan dataset serta tujuan pengguna.

> **Aturan utama:** agent tidak membuat JSX atau komponen baru secara bebas. Agent memilih komponen dari registry yang sudah dibuat oleh tim frontend.

---

## 1. Struktur Folder

```text
main/
├── components/
│   ├── system/
│   └── ai/
│       ├── widgets/
│       └── templates/
│
└── lib/
    └── ai-ui/
        ├── registry.ts
        ├── schemas.ts
        ├── catalog.ts
        ├── resolver.ts
        └── layout.ts
```

Folder `components` berisi React components. Folder `lib/ai-ui` berisi kontrak, registry, schema, resolver, dan aturan yang menghubungkan agent dengan komponen.

---

## 2. System Components

System Components tidak dipilih oleh agent secara langsung. Komponen ini selalu menjadi bagian dari aplikasi.

### 2.1 `AppShell`

Pembungkus utama seluruh aplikasi.

```text
AppShell
├── ChatSidebar
└── WorkspaceArea
```

Tanggung jawab:

- mengatur layout utama;
- mengatur responsive desktop/mobile;
- menyediakan workspace context;
- menjaga area sidebar dan canvas tetap terpisah.

### 2.2 `WorkspaceHeader`

Menampilkan:

- nama aplikasi;
- nama workspace;
- status agent;
- status sinkronisasi;
- user menu.

### 2.3 `ResponsiveLayout`

Mengatur perubahan layout:

```text
Desktop: sidebar + canvas berdampingan
Tablet: sidebar lebih kecil + canvas
Mobile: chat dan canvas menggunakan tab atau drawer
```

### 2.4 `ChatSidebar`

Container interaksi dengan agent.

Komponen di dalamnya:

- `ThreadList`;
- `MessageList`;
- `ChatComposer`;
- `UploadDropzone`;
- `PlanPanel`;
- `ToolTracePanel`;
- `QuestionCard`;
- `ApprovalCard`.

### 2.5 `ThreadList`

Menampilkan percakapan atau sesi analisis yang tersimpan.

Fitur MVP:

- membuat thread baru;
- memilih thread aktif;
- menampilkan judul thread;
- menampilkan waktu terakhir diperbarui.

### 2.6 `MessageList`

Menampilkan:

- pesan user;
- jawaban agent;
- status proses;
- ringkasan hasil tool;
- error yang aman.

### 2.7 `ChatComposer`

Input task user.

Fitur MVP:

- input teks;
- tombol kirim;
- disabled saat agent sedang berjalan;
- shortcut submit;
- status error.

### 2.8 `UploadDropzone`

Untuk upload CSV/XLSX.

Fitur MVP:

- memilih jenis file;
- drag and drop;
- validasi tipe dan ukuran;
- progress upload;
- menampilkan profil file;
- menampilkan error parsing.

### 2.9 `PlanPanel`

Menampilkan rencana tingkat tinggi agent.

Contoh status:

```text
Selesai     Periksa file
Berjalan    Hitung profit
Menunggu    Buat canvas
Terblokir   Lengkapi HPP
```

Panel ini tidak menampilkan chain-of-thought internal agent.

### 2.10 `ToolTracePanel`

Menampilkan tool yang dipanggil:

- nama tool;
- status;
- durasi;
- ringkasan argumen;
- ringkasan hasil;
- error jika ada.

### 2.11 `QuestionCard`

Menampilkan pertanyaan yang harus dijawab user.

Contoh:

```text
Kolom mana yang harus digunakan sebagai harga jual?

[Harga Awal] [Harga Setelah Diskon]
```

### 2.12 `ApprovalCard`

Menampilkan tindakan yang membutuhkan keputusan user.

```text
Usulan: ubah harga Topi menjadi Rp89.000

[Setuju] [Ubah] [Tolak]
```

### 2.13 `CanvasTabs`

Memungkinkan user berpindah antar-canvas:

- Ringkasan Bisnis;
- Analisis Profit;
- Rekonsiliasi Dana;
- Strategi Harga.

### 2.14 `CanvasToolbar`

Fitur MVP:

- nama canvas;
- refresh canvas;
- pilih template;
- reset demo;
- zoom sederhana jika diperlukan.

### 2.15 `CanvasViewport`

Area scroll utama untuk menampilkan canvas.

Tanggung jawab:

- responsive width;
- vertical scrolling;
- background canvas;
- loading state;
- error state;
- empty state.

### 2.16 `CanvasRenderer`

Merender seluruh tree canvas.

```text
CanvasRenderer
└── CanvasNodeRenderer
    ├── CanvasSection
    ├── CanvasGroup
    └── WidgetRenderer
```

### 2.17 `CanvasNodeRenderer`

Renderer rekursif berdasarkan `node.kind`:

```tsx
if (node.kind === "section" || node.kind === "group") {
  return <CanvasFrame>{renderChildren(node.children)}</CanvasFrame>;
}

if (node.kind === "widget") {
  return <WidgetRenderer widget={node} />;
}
```

### 2.18 `CanvasFrame`

Frame untuk section dan group.

Fitur MVP:

- judul frame;
- collapse/expand;
- layout grid;
- status loading/error pada level frame.

### 2.19 `WidgetRenderer`

Memilih komponen AI berdasarkan `component_type`.

```tsx
const Component = WIDGET_REGISTRY[widget.component_type];
return <Component {...widget.props} />;
```

### 2.20 `AuditPanel`

Menampilkan:

- aksi yang dilakukan;
- aktor;
- nilai sebelum;
- nilai sesudah;
- waktu;
- tombol undo jika tersedia.

---

## 3. AI Components

AI Components adalah komponen yang dapat dipilih dan disusun oleh agent melalui UI specification.

### 3.1 `MetricCard`

Untuk satu atau beberapa KPI.

Contoh penggunaan:

- omzet;
- total HPP;
- laba bersih;
- margin;
- jumlah pesanan;
- dana tertahan.

Props utama:

```ts
type MetricCardProps = {
  title: string;
  value: number;
  unit: "rupiah" | "persen" | "angka";
  subtitle?: string;
  status?: "positif" | "waspada" | "bahaya" | "netral";
};
```

### 3.2 `DataTable`

Untuk data detail dengan banyak baris.

Contoh penggunaan:

- profit per produk;
- detail order;
- rekonsiliasi income;
- pengeluaran per kategori;
- produk yang memiliki masalah.

Aturan:

- tabel tidak menghitung ulang angka;
- format angka diberikan melalui metadata;
- sorting dan filtering tampilan tidak mengubah dataset sumber;
- jumlah baris awal dibatasi untuk menjaga performa.

### 3.3 `BarChartWidget`

Untuk membandingkan kategori.

Contoh:

- profit antarproduk;
- omzet per channel;
- biaya per kategori;
- jumlah order per status.

### 3.4 `LineChartWidget`

Untuk perubahan berdasarkan waktu.

Contoh:

- omzet harian;
- profit bulanan;
- arus kas;
- pertumbuhan order.

Komponen ini dapat menjadi P1 jika waktu MVP terbatas.

### 3.5 `ComparisonWidget`

Untuk membandingkan dua nilai atau kondisi.

Contoh:

- estimasi vs aktual;
- budget vs realisasi;
- bulan ini vs bulan sebelumnya;
- harga lama vs harga rekomendasi.

### 3.6 `FindingListWidget`

Untuk menampilkan masalah atau temuan.

Contoh:

- produk rugi;
- dana belum cair;
- potongan lebih besar dari estimasi;
- data duplikat;
- HPP belum diisi.

### 3.7 `InsightCard`

Untuk penjelasan singkat yang dibuat dari hasil tool.

Contoh:

```text
Topi memiliki omzet tinggi, tetapi margin rendah karena HPP dan potongan marketplace besar.
```

Insight harus memiliki reference ke bukti atau dataset yang mendasarinya.

### 3.8 `ActionProposalWidget`

Untuk menampilkan tindakan yang membutuhkan keputusan user.

Contoh:

- usulan harga baru;
- perbarui tarif potongan;
- simpan draf komplain;
- tandai data untuk diperiksa.

### 3.9 `SourceDetailWidget`

Menampilkan provenance data:

- nama file;
- periode data;
- jumlah baris;
- dataset version;
- rumus atau metric definition;
- status self-check.

Komponen ini meningkatkan kepercayaan user terhadap hasil AI.

---

## 4. AI Page Templates

Page template adalah susunan lengkap beberapa komponen AI untuk tujuan tertentu.

### 4.1 `ExecutiveSummaryTemplate`

```text
ExecutiveSummaryTemplate
├── MetricCard: Omzet
├── MetricCard: Laba Estimasi
├── MetricCard: Laba Pasti
├── MetricCard: Dana Tertahan
├── BarChart: Profit per Produk
├── FindingList: Prioritas Masalah
└── ActionProposal: Usulan Tindakan
```

### 4.2 `ProfitAnalysisTemplate`

```text
ProfitAnalysisTemplate
├── MetricCard: Omzet
├── MetricCard: Total HPP
├── MetricCard: Laba Bersih
├── MetricCard: Margin Bersih
├── BarChart: Profit per Produk
├── DataTable: Detail Profit Produk
├── FindingList: Produk Rugi
└── SourceDetail: Sumber dan Rumus
```

### 4.3 `ReconciliationTemplate`

```text
ReconciliationTemplate
├── ComparisonWidget: Estimasi vs Aktual
├── MetricCard: Dana Belum Cair
├── DataTable: Rekonsiliasi per Order
├── FindingList: Penyebab Selisih
└── ActionProposal: Usulan Tindakan
```

### 4.4 `PricingStrategyTemplate`

```text
PricingStrategyTemplate
├── MetricCard: Produk Rugi
├── BarChart: Harga Saat Ini vs Rekomendasi
├── DataTable: Harga Impas dan Target Margin
├── InsightCard: Penjelasan Harga
└── ActionProposal: Usulan Harga Baru
```

### 4.5 `SalesPerformanceTemplate`

```text
SalesPerformanceTemplate
├── MetricCard: Total Penjualan
├── MetricCard: Average Order Value
├── LineChart: Tren Penjualan
├── BarChart: Produk Terlaris
├── DataTable: Penjualan per Produk
└── InsightCard: Pola Penjualan
```

---

## 5. Component Registry

### 5.1 Widget registry

```ts
export const WIDGET_REGISTRY = {
  metric_card: MetricCard,
  table: DataTable,
  bar_chart: BarChartWidget,
  line_chart: LineChartWidget,
  comparison: ComparisonWidget,
  finding_list: FindingListWidget,
  insight: InsightCard,
  action_proposal: ActionProposalWidget,
  source_detail: SourceDetailWidget,
} as const;
```

### 5.2 Template registry

```ts
export const TEMPLATE_REGISTRY = {
  executive_summary: ExecutiveSummaryTemplate,
  profit_analysis: ProfitAnalysisTemplate,
  reconciliation: ReconciliationTemplate,
  pricing_strategy: PricingStrategyTemplate,
  sales_performance: SalesPerformanceTemplate,
} as const;
```

### 5.3 Component catalog untuk agent

Registry React hanya digunakan frontend. Agent memerlukan katalog metadata:

```ts
export const COMPONENT_CATALOG = {
  metric_card: {
    description: "Menampilkan KPI utama.",
    expectedShape: "scalar",
    goodFor: ["omzet", "laba", "margin", "jumlah order"],
    requiresApproval: false,
  },
  table: {
    description: "Menampilkan data detail dalam baris dan kolom.",
    expectedShape: "array",
    goodFor: ["profit per produk", "rekonsiliasi", "detail transaksi"],
    requiresApproval: false,
  },
  action_proposal: {
    description: "Menampilkan tindakan yang membutuhkan keputusan user.",
    expectedShape: "pending_action",
    goodFor: ["ubah harga", "update tarif", "draf komplain"],
    requiresApproval: true,
  },
};
```

Agent tidak diberi akses ke komponen yang tidak terdapat dalam katalog.

---

## 6. Struktur Canvas MVP

```text
Workspace
└── Canvas
    ├── Section: Ringkasan
    │   ├── Group: KPI
    │   │   ├── MetricCard
    │   │   └── MetricCard
    │   └── BarChartWidget
    │
    ├── Section: Detail
    │   └── DataTable
    │
    └── Section: Perlu Ditindak
        ├── FindingListWidget
        └── ActionProposalWidget
```

Batas kedalaman MVP:

```text
Canvas → Section → Group → Widget
```

Nested canvas tanpa batas tidak termasuk MVP.

---

## 7. Responsive Layout

Gunakan grid layout agar UI responsif.

### Desktop

```text
12 kolom
MetricCard: 3 kolom
DataTable: 8 kolom
Chart: 4 kolom
```

### Tablet

```text
8 kolom
MetricCard: 4 kolom
DataTable: 8 kolom
Chart: 8 kolom
```

### Mobile

```text
1 kolom
Semua widget ditumpuk vertikal
```

Contoh konfigurasi:

```ts
type ResponsiveLayout = {
  desktop: {
    columnSpan: number;
    rowSpan: number;
  };
  tablet: {
    columnSpan: number;
    rowSpan: number;
  };
  mobile: {
    columnSpan: number;
    rowSpan: number;
  };
};
```

---

## 8. Prioritas MVP

### P0: wajib untuk alur kompetisi

#### System components

- `AppShell`;
- `ResponsiveLayout`;
- `ChatSidebar`;
- `MessageList`;
- `ChatComposer`;
- `UploadDropzone`;
- `PlanPanel`;
- `ToolTracePanel`;
- `QuestionCard`;
- `ApprovalCard`;
- `CanvasTabs`;
- `CanvasViewport`;
- `CanvasRenderer`;
- `CanvasNodeRenderer`;
- `CanvasFrame`;
- `WidgetRenderer`;
- `LoadingState`;
- `EmptyState`;
- `ErrorState`.

#### AI widgets

- `MetricCard`;
- `DataTable`;
- `BarChartWidget`;
- `ComparisonWidget`;
- `FindingListWidget`;
- `ActionProposalWidget`;
- `SourceDetailWidget`.

#### AI templates

- `ProfitAnalysisTemplate`;
- `ReconciliationTemplate`;
- `ExecutiveSummaryTemplate`.

### P1: setelah alur P0 stabil

- `LineChartWidget`;
- `InsightCard`;
- `PricingStrategyTemplate`;
- `SalesPerformanceTemplate`;
- `WidgetContextMenu`;
- resize widget;
- drag and drop sederhana;
- filter data;
- drill-down detail;
- export image atau PDF.

### Di luar MVP

- custom component dari prompt;
- canvas nested tanpa batas;
- connector antar-widget seperti Figma;
- arbitrary JavaScript dari agent;
- layout bebas tanpa schema;
- marketplace API langsung;
- multi-user collaboration real-time.

---

## 9. Definition of Done Komponen MVP

Komponen dianggap siap jika:

- memiliki TypeScript props yang jelas;
- memiliki loading, empty, dan error state;
- dapat dirender dari JSON fixture;
- terdaftar pada widget registry jika merupakan AI component;
- tidak melakukan perhitungan bisnis tersembunyi;
- dapat menerima data hasil resolver backend;
- responsive pada desktop dan mobile;
- tidak mengakses database secara langsung;
- tidak memanggil LLM secara langsung;
- memiliki fallback jika `component_type` tidak dikenal.

Untuk template, tambahan syaratnya:

- semua source dataset memiliki schema;
- semua widget memiliki mapping props;
- template dapat dirender menggunakan data sintetis;
- template tidak menampilkan angka yang tidak berasal dari dataset;
- template dapat menampilkan status self-check.

---

## 10. Urutan Pembangunan Tim

### Frontend system team

1. `AppShell` dan `ResponsiveLayout`;
2. `ChatSidebar`;
3. `CanvasViewport`;
4. `CanvasRenderer`;
5. `CanvasNodeRenderer`;
6. `WidgetRenderer`;
7. state UI.

### Frontend AI components team

1. `MetricCard`;
2. `DataTable`;
3. `BarChartWidget`;
4. `ComparisonWidget`;
5. `FindingListWidget`;
6. `ActionProposalWidget`;
7. `SourceDetailWidget`;
8. template analysis.

### Agent/backend team

1. component catalog;
2. UI specification schema;
3. tool `pilih_template`;
4. tool `buat_widget`;
5. UI specification validator;
6. canvas resolver;
7. event `canvas_updated`;
8. persistence Supabase.

---

## 11. Ringkasan

```text
System Components
→ menyediakan workspace, chat, canvas, approval, dan navigasi

AI Components
→ menyediakan kartu, tabel, grafik, insight, temuan, dan usulan

Agent
→ memilih template dan widget melalui registry

Backend
→ memvalidasi source dan mengisi data dari dataset

Frontend
→ menerima props dan merender komponen
```

Prinsip final:

> **Komponen sistem mengatur tempat kerja. Komponen AI mengisi tempat kerja dengan analisis. Agent memilih komponen dari katalog, backend memvalidasi dan mengisi data, lalu frontend merendernya secara responsif.**
