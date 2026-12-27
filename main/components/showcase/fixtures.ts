import type {
  BarChartWidgetProps,
  CanvasFormDto,
  CanvasFrameDto,
  CanvasLinkDto,
  CanvasWidgetNode,
  ComparisonWidgetProps,
  DataTableProps,
  FindingItem,
  InputFieldData,
  InsightCardProps,
  LineChartWidgetProps,
  MetricCardProps,
  ResponsiveLayout,
  ResolvedCanvasComponent,
  SourceDetailWidgetProps,
  TemplateKey,
  WidgetComponentType,
  WorkspaceSnapshotData,
} from "@/lib/ai-ui/schemas";
import type {
  AuditLogEntry,
  GrafikBatangData,
  KartuData,
  PendingAction,
  ResolvedCanvasWidget,
  SelfCheckResult,
  TabelData,
  UploadedFileSummary,
} from "@/lib/analysis/types";
import type { PlanTask } from "@/lib/agent/state";
import type { ToolTraceEntry } from "@/lib/agent/trace";
import type { SidebarThread } from "@/lib/type/sidebar-types";
import type { ApprovalInterruptData } from "@/components/system/ApprovalCard";
import type { QuestionInterruptData } from "@/components/system/QuestionCard";
import type { UsageSummaryState } from "@/components/system/WorkspaceContext";

export const FIXED_TIMESTAMP = "2026-12-14T09:00:00.000Z";

const PENJUALAN_SHA =
  "3f9a1c7d2b4e6f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708";
const INCOME_SHA =
  "8b2e4d6f8091a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b";

export const sampleFiles: UploadedFileSummary[] = [
  {
    id: "file-penjualan-1",
    jenis: "penjualan",
    nama: "penjualan-desember-2026.csv",
    mime: "text/csv",
    ukuran: 18432,
    sha256: PENJUALAN_SHA,
    rowCount: 90,
    headers: [
      "order_id",
      "tanggal",
      "produk",
      "qty",
      "harga_satuan",
      "status",
    ],
    kolomProfil: [
      {
        nama: "order_id",
        tipe: "teks",
        kosongPersen: 0,
        contohTersamar: ["INV-***", "INV-***"],
      },
      {
        nama: "tanggal",
        tipe: "tanggal",
        kosongPersen: 0,
        contohTersamar: ["2026-12-01", "2026-12-02"],
      },
      {
        nama: "produk",
        tipe: "teks",
        kosongPersen: 0,
        contohTersamar: ["Kemeja Linen", "Topi Polos"],
      },
      {
        nama: "qty",
        tipe: "angka",
        kosongPersen: 0,
        contohTersamar: ["2", "1"],
      },
    ],
    sampleTersamar: [
      {
        order_id: "INV-***",
        tanggal: "2026-12-01",
        produk: "Kemeja Linen",
        qty: "2",
        harga_satuan: "180000",
        status: "selesai",
      },
    ],
    status: "terpetakan",
    mapping: {
      orderId: "order_id",
      tanggal: "tanggal",
      produk: "produk",
      qty: "qty",
      hargaSatuan: "harga_satuan",
      status: "status",
    },
    duplikatDihapus: 4,
    uploadedAt: "2026-12-01T02:10:00.000Z",
    confirmedAt: "2026-12-01T02:15:00.000Z",
  },
  {
    id: "file-income-1",
    jenis: "income",
    nama: "pencairan-income-desember.xlsx",
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ukuran: 24576,
    sha256: INCOME_SHA,
    rowCount: 68,
    headers: ["order_id", "tanggal_cair", "jumlah_bersih", "potongan_total"],
    kolomProfil: [
      {
        nama: "order_id",
        tipe: "teks",
        kosongPersen: 0,
        contohTersamar: ["INV-***"],
      },
      {
        nama: "tanggal_cair",
        tipe: "tanggal",
        kosongPersen: 1.5,
        contohTersamar: ["2026-12-13"],
      },
      {
        nama: "jumlah_bersih",
        tipe: "angka",
        kosongPersen: 0,
        contohTersamar: ["135000"],
      },
    ],
    sampleTersamar: [
      {
        order_id: "INV-***",
        tanggal_cair: "2026-12-13",
        jumlah_bersih: "135000",
        potongan_total: "15000",
      },
    ],
    status: "terunggah",
    uploadedAt: "2026-12-05T04:20:00.000Z",
  },
];

export const sampleSelfCheck: SelfCheckResult = {
  jenis: "rekonsiliasi",
  lulus: true,
  pemeriksaan: [
    {
      kode: "SC-01",
      nama: "Konservasi baris penjualan",
      lulus: true,
      detail:
        "90 baris sumber, 4 duplikat dikecualikan, 86 baris dianalisis tanpa kehilangan data.",
    },
    {
      kode: "SC-02",
      nama: "Total laba sesuai rincian",
      lulus: true,
      detail:
        "Jumlah laba per baris sama dengan total estimasi Rp2.650.000.",
    },
    {
      kode: "SC-03",
      nama: "Rekonsiliasi dana cair",
      lulus: true,
      detail:
        "Selisih Rp-420.000 terklasifikasi sebagai potongan lebih besar.",
    },
  ],
};

export const sampleSelfCheckFailed: SelfCheckResult = {
  jenis: "estimasi",
  lulus: false,
  pemeriksaan: [
    {
      kode: "SC-01",
      nama: "Konservasi baris penjualan",
      lulus: true,
      detail: "Jumlah baris sesuai dengan file sumber.",
    },
    {
      kode: "SC-02",
      nama: "Kelengkapan HPP produk",
      lulus: false,
      detail: "HPP untuk produk Sepatu Kanvas belum diisi.",
    },
  ],
};

export const samplePendingActions: PendingAction[] = [
  {
    id: "act-demo-1",
    jenis: "usulkan_harga_baru",
    target: "Topi Polos",
    parameter: { harga_baru: 89000 },
    alasan: "Margin saat ini negatif setelah potongan marketplace 11,5%.",
    bukti: { harga_lama: 75000, harga_impas: 81500 },
    preview: "Ubah harga jual Topi Polos menjadi Rp89.000",
    status: "diusulkan",
    createdAt: "2026-12-14T09:05:00.000Z",
  },
  {
    id: "act-demo-2",
    jenis: "perbarui_tarif_potongan",
    target: "Marketplace Shopee",
    parameter: { persen_potongan: 11.5 },
    alasan: "Potongan aktual lebih besar 1,5% dari tarif referensi.",
    bukti: { tarif_lama: 10, tarif_efektif: 11.5 },
    preview: "Perbarui tarif potongan Shopee menjadi 11,5%",
    status: "diusulkan",
    createdAt: "2026-12-14T09:06:00.000Z",
  },
  {
    id: "act-demo-3",
    jenis: "buat_draf_komplain",
    target: "INV-004",
    parameter: { order_id: "INV-004", kanal: "Shopee" },
    alasan: "Dana belum cair melewati SLA 7 hari kerja.",
    bukti: { umur_hari: 9, nilai: 89000 },
    preview: "Buat draf komplain untuk INV-004",
    status: "diterapkan",
    createdAt: "2026-12-14T08:40:00.000Z",
    appliedAt: "2026-12-14T08:55:00.000Z",
    catatan: "Disetujui pengguna",
  },
];

export const sampleActionVariants: PendingAction[] = [
  samplePendingActions[0],
  samplePendingActions[2],
  {
    id: "act-demo-4",
    jenis: "usulkan_harga_baru",
    target: "Sepatu Kanvas",
    parameter: { harga_baru: 199000 },
    alasan: "Harga rekomendasi dinilai terlalu tinggi untuk segmen pelajar.",
    bukti: { harga_lama: 180000, margin_target: 15 },
    preview: "Naikkan harga Sepatu Kanvas menjadi Rp199.000",
    status: "ditolak",
    createdAt: "2026-12-13T10:00:00.000Z",
    catatan: "Ditolak pengguna",
  },
  {
    id: "act-demo-5",
    jenis: "perbarui_tarif_potongan",
    target: "Marketplace Tokopedia",
    parameter: { persen_potongan: 8 },
    alasan: "Sedang menunggu verifikasi kontrak kanal.",
    bukti: { tarif_lama: 9, tarif_efektif: 8.5 },
    preview: "Turunkan tarif referensi Tokopedia menjadi 8%",
    status: "dibatalkan",
    createdAt: "2026-12-12T11:30:00.000Z",
    catatan: "Dibatalkan oleh sistem",
  },
];

export const sampleAuditLogs: AuditLogEntry[] = [
  {
    id: "audit-demo-1",
    actor: "agen",
    aksi: "Usulkan harga baru",
    target: "Topi Polos",
    sebelum: { harga_jual: 75000 },
    sesudah: { harga_jual: 89000 },
    refActionId: "act-demo-1",
    undoSnapshot: {
      kind: "product_price",
      target: "Topi Polos",
      previousValue: { harga_jual: 75000 },
    },
    createdAt: "2026-12-14T09:05:00.000Z",
  },
  {
    id: "audit-demo-2",
    actor: "user",
    aksi: "Terapkan usulan tindakan",
    target: "INV-004",
    sebelum: { status: "diusulkan" },
    sesudah: { status: "diterapkan" },
    refActionId: "act-demo-3",
    createdAt: "2026-12-14T08:55:00.000Z",
  },
  {
    id: "audit-demo-3",
    actor: "sistem",
    aksi: "Undo perubahan tarif",
    target: "Marketplace Shopee",
    sebelum: { persen_potongan: 11.5 },
    sesudah: { persen_potongan: 10 },
    undoSnapshot: {
      kind: "fee_rule",
      target: "Marketplace Shopee",
      previousValue: { persen_potongan: 10 },
    },
    undoneAt: "2026-12-13T03:20:00.000Z",
    createdAt: "2026-12-13T03:10:00.000Z",
  },
];

export const sampleThreads: SidebarThread[] = [
  {
    id: "thread-demo-1",
    title: "Analisis profit dan rekonsiliasi",
    updatedAt: "09:12",
    dateLabel: "HARI INI · 09:12",
    messages: [
      {
        id: "msg-demo-1",
        role: "assistant",
        content:
          "Halo, saya Athena. Unggah CSV/XLSX penjualan dan income atau tanyakan analisis profit, rekonsiliasi dana, atau strategi harga.",
        timestamp: "09:00",
      },
      {
        id: "msg-demo-2",
        role: "user",
        content:
          "Cek produk yang rugi dan apakah dana marketplace sudah cair semua.",
        timestamp: "09:04",
      },
      {
        id: "msg-demo-3",
        role: "assistant",
        content:
          "Saya menemukan 1 produk rugi (Topi Polos) dan selisih pencairan Rp-420.000 pada INV-003 karena potongan lebih besar dari estimasi.",
        timestamp: "09:08",
      },
      {
        id: "msg-demo-4",
        role: "system",
        content:
          "Keputusan pengguna: setuju mengubah harga Topi Polos menjadi Rp89.000.",
        timestamp: "09:11",
      },
      {
        id: "msg-demo-5",
        role: "assistant",
        content:
          "Gagal menghubungi layanan pencairan. Data lokal tetap ditampilkan.",
        timestamp: "09:12",
        isError: true,
      },
    ],
  },
  {
    id: "thread-demo-2",
    title: "Strategi harga produk",
    updatedAt: "Kemarin",
    dateLabel: "KEMARIN · 16:20",
    messages: [
      {
        id: "msg-demo-6",
        role: "user",
        content: "Hitung harga jual baru untuk target margin 15%.",
        timestamp: "16:15",
      },
      {
        id: "msg-demo-7",
        role: "assistant",
        content:
          "Rekomendasi harga sudah saya susun di kanvas. Ada 2 SKU yang perlu revisi agar mencapai target margin 15%.",
        timestamp: "16:20",
      },
    ],
  },
];

export const samplePlanSteps: PlanTask[] = [
  { id: "plan-1", judul: "Baca data penjualan & income", status: "done" },
  { id: "plan-2", judul: "Hitung estimasi laba per produk", status: "done" },
  { id: "plan-3", judul: "Rekonsiliasi pencairan dana", status: "in_progress" },
  { id: "plan-4", judul: "Susun usulan tindakan", status: "pending" },
  { id: "plan-5", judul: "Minta persetujuan pengguna", status: "blocked" },
];

export const sampleTraces: ToolTraceEntry[] = [
  {
    traceId: "trace-demo-1",
    tool: "hitung_estimasi_laba",
    argsRingkas: '{"targetMargin": 15}',
    status: "ok",
    durasiMs: 128,
    ringkasan: "86 baris dianalisis, laba estimasi Rp2.650.000.",
    startedAt: "2026-12-14T09:01:00.000Z",
  },
  {
    traceId: "trace-demo-2",
    tool: "cocokkan_income",
    argsRingkas: '{"toleransi": 100}',
    status: "running",
    startedAt: "2026-12-14T09:02:00.000Z",
  },
  {
    traceId: "trace-demo-3",
    tool: "ubah_tarif_potongan",
    argsRingkas: '{"kanal": "Shopee", "persen": 11.5}',
    status: "rejected",
    durasiMs: 42,
    ringkasan: "Ditolak pengguna saat konfirmasi.",
    startedAt: "2026-12-14T09:03:00.000Z",
  },
  {
    traceId: "trace-demo-4",
    tool: "muat_data_demo",
    argsRingkas: "{}",
    status: "error",
    durasiMs: 90,
    ringkasan: "Sumber data demo sedang tidak tersedia.",
    startedAt: "2026-12-14T09:04:00.000Z",
  },
];

export const sampleQuestion: QuestionInterruptData = {
  question_id: "q-demo-1",
  pertanyaan: "Kanal mana yang ingin direkonsiliasi lebih dulu?",
  pilihan: ["Semua kanal marketplace", "Hanya Shopee", "Hanya Tokopedia"],
  field: "kanal",
  alasan: "Pilihan ini menentukan tarif potongan yang dipakai.",
};

export const sampleApproval: ApprovalInterruptData = {
  action_id: "act-demo-1",
  jenis: "usulkan_harga_baru",
  target: "Topi Polos",
  preview: "Ubah harga jual Topi Polos menjadi Rp89.000",
  parameter: { harga_baru: 89000 },
  alasan: "Margin saat ini negatif setelah potongan marketplace 11,5%.",
};

export const sampleUsageSummary: UsageSummaryState = {
  dailyTokensRemaining: 48200,
  dailyTokensLimit: 60000,
  dailyRunsUsed: 3,
  dailyRunsLimit: 20,
  isActive: true,
};

export const widgetMetric: MetricCardProps = {
  title: "Laba Estimasi",
  value: 2650000,
  unit: "rupiah",
  subtitle: "Estimasi laba bersih setelah HPP & potongan kanal",
  status: "positif",
  statusLabel: "Margin 21,4%",
  subMetrics: [
    { label: "Total Omzet", value: 12400000, unit: "rupiah" },
    { label: "Total HPP", value: 7200000, unit: "rupiah" },
    { label: "Potongan (10%)", value: 1350000, unit: "rupiah" },
    { label: "Baris Dianalisis", value: 86, unit: "angka" },
  ],
};

export const widgetTable: DataTableProps = {
  title: "Rincian Margin per Produk",
  subtitle: "10 SKU · data demo",
  columns: [
    { key: "produk", label: "Produk", format: "text" },
    { key: "qtyTerjual", label: "Qty", format: "angka" },
    { key: "omzet", label: "Omzet", format: "rupiah" },
    { key: "labaEstimasi", label: "Laba", format: "rupiah" },
    { key: "marginPersen", label: "Margin", format: "persen" },
    { key: "statusMargin", label: "Status", format: "badge" },
  ],
  rows: [
    {
      produk: "Kemeja Linen",
      qtyTerjual: 30,
      omzet: 5400000,
      labaEstimasi: 1420000,
      marginPersen: 26.3,
      statusMargin: "sehat",
    },
    {
      produk: "Sepatu Kanvas",
      qtyTerjual: 20,
      omzet: 3600000,
      labaEstimasi: 980000,
      marginPersen: 27.2,
      statusMargin: "sehat",
    },
    {
      produk: "Topi Polos",
      qtyTerjual: 25,
      omzet: 1250000,
      labaEstimasi: -145000,
      marginPersen: -11.6,
      statusMargin: "rugi",
    },
    {
      produk: "Tote Bag",
      qtyTerjual: 8,
      omzet: 520000,
      labaEstimasi: 138000,
      marginPersen: 26.5,
      statusMargin: "sehat",
    },
    {
      produk: "Tumbler",
      qtyTerjual: 5,
      omzet: 425000,
      labaEstimasi: 92000,
      marginPersen: 21.6,
      statusMargin: "sehat",
    },
    {
      produk: "Kaos Polos",
      qtyTerjual: 4,
      omzet: 300000,
      labaEstimasi: 41000,
      marginPersen: 13.7,
      statusMargin: "tipis",
    },
    {
      produk: "Jaket Bomber",
      qtyTerjual: 2,
      omzet: 380000,
      labaEstimasi: 74000,
      marginPersen: 19.5,
      statusMargin: "sehat",
    },
    {
      produk: "Celana Chino",
      qtyTerjual: 3,
      omzet: 390000,
      labaEstimasi: 61000,
      marginPersen: 15.6,
      statusMargin: "sehat",
    },
    {
      produk: "Sweater Rajut",
      qtyTerjual: 2,
      omzet: 310000,
      labaEstimasi: 36000,
      marginPersen: 11.6,
      statusMargin: "tipis",
    },
    {
      produk: "Masker Kain",
      qtyTerjual: 6,
      omzet: 90000,
      labaEstimasi: -9000,
      marginPersen: -10.0,
      statusMargin: "rugi",
    },
  ],
  maxRows: 6,
};

export const widgetBarSingle: BarChartWidgetProps = {
  title: "Laba Estimasi per Produk",
  subtitle: "4 produk teratas",
  categories: ["Kemeja Linen", "Sepatu Kanvas", "Topi Polos", "Tote Bag"],
  series: [
    {
      name: "Laba Estimasi",
      values: [1420000, 980000, -145000, 138000],
    },
  ],
  unit: "rupiah",
};

export const widgetBarMulti: BarChartWidgetProps = {
  title: "Harga Sekarang vs Rekomendasi",
  categories: ["Topi Polos", "Kemeja Linen", "Sepatu Kanvas"],
  series: [
    { name: "Harga Sekarang", values: [75000, 180000, 180000] },
    { name: "Harga Rekomendasi", values: [89000, 185000, 199000] },
  ],
  unit: "rupiah",
};

export const widgetLine: LineChartWidgetProps = {
  title: "Tren Omzet Harian",
  subtitle: "7 hari terakhir · Desember 2026",
  labels: ["10", "11", "12", "13", "14", "15", "16"],
  series: [
    {
      name: "Omzet",
      values: [1750000, 1920000, 1680000, 2240000, 2410000, 2650000, 2200000],
    },
  ],
  unit: "rupiah",
};

export const widgetLineMulti: LineChartWidgetProps = {
  title: "Omzet vs Laba",
  labels: ["10", "11", "12", "13", "14", "15", "16"],
  series: [
    {
      name: "Omzet",
      values: [1750000, 1920000, 1680000, 2240000, 2410000, 2650000, 2200000],
    },
    {
      name: "Laba Bersih",
      values: [310000, 420000, 280000, 510000, 560000, 640000, 470000],
    },
  ],
  unit: "rupiah",
};

export const widgetComparison: ComparisonWidgetProps = {
  title: "Estimasi vs Aktual",
  subtitle: "Pencairan dana marketplace",
  leftLabel: "Estimasi Net",
  leftValue: 8540000,
  rightLabel: "Aktual Cair",
  rightValue: 8120000,
  unit: "rupiah",
  differenceLabel: "Potongan lebih besar",
  status: "bahaya",
};

export const widgetFindings: FindingItem[] = [
  {
    id: "finding-demo-1",
    label: "INV-003 · Topi Polos",
    category: "Potongan lebih besar",
    severity: "tinggi",
    detail:
      "Potongan aktual 22% vs estimasi 10%; selisih Rp-42.000 per pesanan.",
    amount: -42000,
    unit: "rupiah",
  },
  {
    id: "finding-demo-2",
    label: "INV-004 · Tumbler",
    category: "Dana belum cair",
    severity: "sedang",
    detail: "Dana belum masuk 9 hari kerja sejak pengiriman.",
    amount: 89000,
    unit: "rupiah",
  },
  {
    id: "finding-demo-3",
    label: "INV-002 · Tote Bag",
    category: "Perlu ditinjau",
    severity: "rendah",
    detail: "Selisih biaya tetap Rp1.500 masih dalam batas toleransi.",
    amount: 1500,
    unit: "rupiah",
  },
  {
    id: "finding-demo-4",
    label: "86 baris penjualan",
    category: "Informasi dataset",
    severity: "info",
    detail: "4 duplikat dikecualikan otomatis sebelum perhitungan.",
  },
];

export const widgetInsight: InsightCardProps = {
  title: "Pola penjualan",
  summary:
    "Akhir pekan mendorong lonjakan transaksi tertinggi, dengan dua SKU utama menyumbang lebih dari 60% omzet.",
  tone: "positif",
  evidenceRef: "Dataset estimasi v3 · 86 baris dianalisis",
  highlights: [
    "Kemeja Linen dan Sepatu Kanvas menyumbang 65% omzet.",
    "Topi Polos masih rugi setelah potongan marketplace.",
    "Dua pesanan menunggu pencairan di atas SLA 7 hari.",
  ],
};

export const widgetSource: SourceDetailWidgetProps = {
  title: "Sumber & Pemeriksaan",
  subtitle: "Provenance data workspace",
  files: sampleFiles.map((file) => ({
    name: file.nama,
    jenis: file.jenis,
    rowCount: file.rowCount,
    status: file.status,
  })),
  period: "2026-12-01 s.d. 2026-12-20",
  datasetVersion: "estimasi v3 · rekonsiliasi v2",
  formulaSummary:
    "Laba Estimasi = Omzet - Total HPP - Estimasi Potongan Kanal",
  selfCheck: sampleSelfCheck,
};

export const sampleInputNumber: InputFieldData = {
  inputType: "number",
  value: 15,
  unit: "persen",
  placeholder: null,
  min: 0,
  max: 100,
  step: 0.5,
  options: null,
  readOnly: false,
  linkedFrom: null,
};

export const sampleInputText: InputFieldData = {
  inputType: "text",
  value: "Shopee",
  unit: null,
  placeholder: "Nama kanal",
  min: null,
  max: null,
  step: null,
  options: null,
  readOnly: false,
  linkedFrom: null,
};

export const sampleInputSelect: InputFieldData = {
  inputType: "select",
  value: "Marketplace",
  unit: null,
  placeholder: "Pilih kanal...",
  min: null,
  max: null,
  step: null,
  options: ["Marketplace", "Direct", "Reseller"],
  readOnly: false,
  linkedFrom: null,
};

export const sampleInputLinked: InputFieldData = {
  inputType: "number",
  value: 1500,
  unit: "rupiah",
  placeholder: null,
  min: null,
  max: null,
  step: null,
  options: null,
  readOnly: true,
  linkedFrom: {
    linkId: "link-demo-1",
    componentId: "comp-input-tarif",
    port: "value",
  },
};

export type RecordFormFieldFixture = {
  id: string;
  title: string;
  data: InputFieldData;
};

export const sampleFormFields: RecordFormFieldFixture[] = [
  {
    id: "field-tanggal",
    title: "Tanggal transaksi",
    data: {
      inputType: "date",
      value: "2026-12-24",
      unit: null,
      placeholder: "YYYY-MM-DD",
      min: null,
      max: null,
      step: null,
      options: null,
      required: true,
      readOnly: false,
      linkedFrom: null,
    },
  },
  {
    id: "field-item",
    title: "Nama item",
    data: {
      inputType: "text",
      value: null,
      unit: null,
      placeholder: "Mis. Jaket Denim",
      min: null,
      max: null,
      step: null,
      options: null,
      required: true,
      readOnly: false,
      linkedFrom: null,
    },
  },
  {
    id: "field-nominal",
    title: "Nominal",
    data: {
      inputType: "number",
      value: 125000,
      unit: "rupiah",
      placeholder: "125000",
      min: 0,
      max: 100000000,
      step: 1000,
      options: null,
      required: true,
      readOnly: false,
      linkedFrom: null,
    },
  },
  {
    id: "field-verifikasi",
    title: "Sudah diverifikasi",
    data: {
      inputType: "checkbox",
      value: true,
      unit: null,
      placeholder: "Ya, data sesuai bukti",
      min: null,
      max: null,
      step: null,
      options: null,
      required: false,
      readOnly: false,
      linkedFrom: null,
    },
  },
  {
    id: "field-biaya-tetap",
    title: "Biaya Tetap (read-only link)",
    data: sampleInputLinked,
  },
];

export const sampleFormFieldsReadOnly: RecordFormFieldFixture[] = [
  {
    ...sampleFormFields[0],
    id: "field-tanggal-ro",
    data: { ...sampleFormFields[0].data, readOnly: true },
  },
  {
    ...sampleFormFields[1],
    id: "field-item-ro",
  },
];

export const sampleCanvases: CanvasFrameDto[] = [
  {
    id: "frame-ringkasan",
    nama: "Ringkasan bisnis",
    deskripsi: "Frame utama KPI dan prioritas tindakan.",
    urutan: 0,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-14T09:05:00.000Z",
  },
  {
    id: "frame-rekonsiliasi",
    nama: "Rekonsiliasi dana",
    deskripsi: "Pencocokan estimasi vs pencairan aktual per pesanan.",
    urutan: 1,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-14T09:06:00.000Z",
  },
];

const LAYOUT_FULL: ResponsiveLayout = {
  desktop: { columnSpan: 12, rowSpan: 1 },
  tablet: { columnSpan: 8, rowSpan: 1 },
  mobile: { columnSpan: 1, rowSpan: 1 },
};

const LAYOUT_HALF: ResponsiveLayout = {
  desktop: { columnSpan: 6, rowSpan: 1 },
  tablet: { columnSpan: 8, rowSpan: 1 },
  mobile: { columnSpan: 1, rowSpan: 1 },
};

const LAYOUT_THIRD: ResponsiveLayout = {
  desktop: { columnSpan: 4, rowSpan: 1 },
  tablet: { columnSpan: 4, rowSpan: 1 },
  mobile: { columnSpan: 1, rowSpan: 1 },
};

type ComponentSeed = {
  id: string;
  canvasId: string;
  type: WidgetComponentType;
  title: string;
  sourceKey: string | null;
  data: unknown;
  urutan: number;
  layout: ResponsiveLayout;
  props?: Record<string, unknown>;
  inputValue?: number | string | null;
  status?: ResolvedCanvasComponent["status"];
  error?: string | null;
  readOnly?: boolean;
  linkedFrom?: ResolvedCanvasComponent["linked_from"];
};

function makeComponent(seed: ComponentSeed): ResolvedCanvasComponent {
  const size =
    seed.layout.desktop.columnSpan >= 12
      ? "penuh"
      : seed.layout.desktop.columnSpan >= 6
        ? "setengah"
        : "sepertiga";
  return {
    id: seed.id,
    canvas_id: seed.canvasId,
    component_type: seed.type,
    title: seed.title,
    source_key: seed.sourceKey,
    props: seed.props ?? {},
    input_value: seed.inputValue ?? null,
    urutan: seed.urutan,
    ukuran: size,
    layout: seed.layout,
    data: seed.data,
    status: seed.status ?? "ready",
    error: seed.error ?? null,
    linked_from: seed.linkedFrom ?? null,
    read_only: seed.readOnly ?? false,
    created_at: FIXED_TIMESTAMP,
    updated_at: FIXED_TIMESTAMP,
  };
}

export const sampleComponents: ResolvedCanvasComponent[] = [
  makeComponent({
    id: "comp-kpi",
    canvasId: "frame-ringkasan",
    type: "metric_card",
    title: "Kesehatan Laba & Omzet",
    sourceKey: "eksekutif.kpi",
    urutan: 0,
    layout: LAYOUT_THIRD,
    data: {
      nilai: 2650000,
      label: "Estimasi Laba Keseluruhan",
      satuan: "rupiah",
      status: { label: "Kondisi WASPADA", tone: "waspada" },
      subMetrics: [
        { label: "Total Omzet", nilai: 12400000, satuan: "rupiah" },
        { label: "Laba Pasti", nilai: 1980000, satuan: "rupiah" },
      ],
    } satisfies KartuData,
  }),
  makeComponent({
    id: "comp-profit-chart",
    canvasId: "frame-ringkasan",
    type: "bar_chart",
    title: "Laba Estimasi per Produk",
    sourceKey: "estimasi.per_produk",
    urutan: 1,
    layout: LAYOUT_HALF,
    data: {
      kategori: ["Kemeja Linen", "Sepatu Kanvas", "Topi Polos", "Tote Bag"],
      seri: [
        { nama: "Laba Estimasi", nilai: [1420000, 980000, -145000, 138000] },
      ],
      satuan: "rupiah",
    } satisfies GrafikBatangData,
  }),
  makeComponent({
    id: "comp-insight",
    canvasId: "frame-ringkasan",
    type: "insight",
    title: "Ringkasan Eksekutif",
    sourceKey: "eksekutif.narasi",
    urutan: 2,
    layout: LAYOUT_HALF,
    data: {
      summary:
        "Margin bersih estimasi 21,4% dengan kondisi waspada. Satu produk rugi dan dana tertahan Rp620.000.",
      tone: "waspada",
      evidenceRef: "Ringkasan eksekutif v2 · Dataset estimasi v3",
      highlights: [
        "Topi Polos masih rugi setelah potongan marketplace.",
        "Dana belum cair Rp620.000 menunggu verifikasi.",
      ],
    },
  }),
  makeComponent({
    id: "comp-action",
    canvasId: "frame-ringkasan",
    type: "action_proposal",
    title: "Usulan Tindakan",
    sourceKey: "usulan.daftar",
    urutan: 3,
    layout: LAYOUT_FULL,
    data: { items: samplePendingActions },
  }),
  makeComponent({
    id: "comp-rekon-kpi",
    canvasId: "frame-rekonsiliasi",
    type: "metric_card",
    title: "Dana Cair & Selisih",
    sourceKey: "rekonsiliasi.selisih_total",
    urutan: 0,
    layout: LAYOUT_THIRD,
    data: {
      nilai: 1980000,
      label: "Laba Pasti (Pesanan Cair)",
      satuan: "rupiah",
      status: { label: "Selisih -Rp420.000", tone: "bahaya" },
      subMetrics: [
        { label: "Aktual Cair", nilai: 8120000, satuan: "rupiah" },
        { label: "Dana Tertahan", nilai: 620000, satuan: "rupiah" },
      ],
    } satisfies KartuData,
  }),
  makeComponent({
    id: "comp-comparison",
    canvasId: "frame-rekonsiliasi",
    type: "comparison",
    title: "Estimasi vs Aktual",
    sourceKey: "rekonsiliasi.perbandingan",
    urutan: 1,
    layout: LAYOUT_HALF,
    data: {
      leftLabel: "Estimasi Net",
      leftValue: 8540000,
      rightLabel: "Aktual Cair",
      rightValue: 8120000,
      unit: "rupiah",
      differenceLabel: "Selisih -Rp420.000",
      status: "bahaya",
    },
  }),
  makeComponent({
    id: "comp-input-tarif",
    canvasId: "frame-rekonsiliasi",
    type: "input_field",
    title: "Biaya Tetap (Rp)",
    sourceKey: null,
    urutan: 2,
    layout: LAYOUT_THIRD,
    inputValue: 1500,
    props: {
      input_type: "number",
      unit: "rupiah",
      min: 0,
      max: 50000,
      step: 500,
    },
    data: {
      inputType: "number",
      value: 1500,
      unit: "rupiah",
      placeholder: null,
      min: 0,
      max: 50000,
      step: 500,
      options: null,
      readOnly: false,
      linkedFrom: null,
    } satisfies InputFieldData,
  }),
  makeComponent({
    id: "comp-input-link",
    canvasId: "frame-rekonsiliasi",
    type: "input_field",
    title: "Nilai Terkait (read-only)",
    sourceKey: null,
    urutan: 3,
    layout: LAYOUT_THIRD,
    inputValue: 1500,
    readOnly: true,
    linkedFrom: {
      link_id: "link-demo-1",
      component_id: "comp-input-tarif",
      port: "value",
    },
    props: { input_type: "number", unit: "rupiah" },
    data: sampleInputLinked,
  }),
  makeComponent({
    id: "comp-rekon-table",
    canvasId: "frame-rekonsiliasi",
    type: "table",
    title: "Temuan Rekonsiliasi",
    sourceKey: "rekonsiliasi.temuan",
    urutan: 4,
    layout: LAYOUT_FULL,
    data: {
      kolom: [
        { key: "orderId", label: "Order ID", format: "text" },
        { key: "produk", label: "Produk", format: "text" },
        { key: "klasifikasi", label: "Klasifikasi", format: "badge" },
        { key: "estimasiNet", label: "Estimasi Net", format: "rupiah" },
        { key: "aktualCair", label: "Aktual Cair", format: "rupiah" },
        { key: "selisih", label: "Selisih", format: "rupiah" },
      ],
      baris: [
        {
          orderId: "INV-003",
          produk: "Topi Polos",
          klasifikasi: "potongan_lebih_besar",
          estimasiNet: 163000,
          aktualCair: 121000,
          selisih: -42000,
        },
        {
          orderId: "INV-004",
          produk: "Tumbler",
          klasifikasi: "dana_belum_cair",
          estimasiNet: 74500,
          aktualCair: 0,
          selisih: -74500,
        },
        {
          orderId: "INV-001",
          produk: "Kaos Polos",
          klasifikasi: "cocok",
          estimasiNet: 133500,
          aktualCair: 133500,
          selisih: 0,
        },
      ],
    } satisfies TabelData,
  }),
  makeComponent({
    id: "comp-error",
    canvasId: "frame-rekonsiliasi",
    type: "metric_card",
    title: "Widget gagal dimuat",
    sourceKey: "eksekutif.kpi",
    urutan: 5,
    layout: LAYOUT_THIRD,
    data: null,
    status: "error",
    error: "Sumber data tidak dapat dihubungi. Coba muat ulang kanvas.",
  }),
  makeComponent({
    id: "comp-empty",
    canvasId: "frame-rekonsiliasi",
    type: "table",
    title: "Data pesanan belum tersedia",
    sourceKey: "rekonsiliasi.per_pesanan",
    urutan: 6,
    layout: LAYOUT_THIRD,
    data: { kolom: [], baris: [] },
    status: "empty",
  }),
  makeComponent({
    id: "comp-source",
    canvasId: "frame-rekonsiliasi",
    type: "source_detail",
    title: "Sumber & Pemeriksaan",
    sourceKey: "provenance.workspace",
    urutan: 7,
    layout: LAYOUT_FULL,
    data: {
      files: sampleFiles.map((file) => ({
        name: file.nama,
        jenis: file.jenis,
        rowCount: file.rowCount,
        status: file.status,
      })),
      period: "2026-12-01 s.d. 2026-12-20",
      datasetVersion: "estimasi v3 · rekonsiliasi v2",
      formulaSummary:
        "Laba Estimasi = Omzet - Total HPP - Estimasi Potongan Kanal",
      selfCheck: sampleSelfCheck,
    },
  }),
];

export const sampleForms: CanvasFormDto[] = [
  {
    id: "form-demo-1",
    canvas_id: "frame-rekonsiliasi",
    title: "Catat Koreksi Biaya Tetap",
    description: "Isi nominal biaya tetap aktual untuk dicatat sebagai baris record baru.",
    submit_label: "Simpan record",
    inputs: [
      { input_component_id: "comp-input-tarif", position: 0 },
      { input_component_id: "comp-input-link", position: 1 },
    ],
    created_at: FIXED_TIMESTAMP,
    updated_at: FIXED_TIMESTAMP,
  },
];

export const sampleLinks: CanvasLinkDto[] = [
  {
    id: "link-demo-1",
    source_component_id: "comp-input-tarif",
    source_port: "value",
    target_component_id: "comp-input-link",
    target_port: "value",
    source_canvas_id: "frame-rekonsiliasi",
    target_canvas_id: "frame-rekonsiliasi",
    created_at: FIXED_TIMESTAMP,
  },
];

export const sampleSnapshot: WorkspaceSnapshotData = {
  workspaceId: "ws-showcase",
  canvases: sampleCanvases,
  components: sampleComponents,
  links: sampleLinks,
  forms: sampleForms,
  feeRule: {
    kanal: "Marketplace Shopee",
    persenPotongan: 10,
    biayaTetap: 1500,
    updatedAt: "2026-12-01T00:00:00.000Z",
  },
  files: sampleFiles,
  pendingActions: samplePendingActions,
  auditLogs: sampleAuditLogs,
  selfCheck: sampleSelfCheck,
};

export const sampleEmptySnapshot: WorkspaceSnapshotData = {
  ...sampleSnapshot,
  canvases: [],
  components: [],
  links: [],
  forms: [],
  auditLogs: [],
  pendingActions: [],
  files: [],
  selfCheck: null,
};

const productColumns = [
  { key: "produk", label: "Produk", format: "text" },
  { key: "qtyTerjual", label: "Qty", format: "angka" },
  { key: "omzet", label: "Omzet", format: "rupiah" },
  { key: "hppTotal", label: "HPP", format: "rupiah" },
  { key: "labaEstimasi", label: "Laba", format: "rupiah" },
  { key: "marginPersen", label: "Margin", format: "persen" },
  { key: "statusMargin", label: "Status", format: "badge" },
] as const;

const productRows: Array<Record<string, string | number>> = [
  {
    produk: "Kemeja Linen",
    qtyTerjual: 30,
    omzet: 5400000,
    hppTotal: 3150000,
    labaEstimasi: 1420000,
    marginPersen: 26.3,
    statusMargin: "sehat",
  },
  {
    produk: "Sepatu Kanvas",
    qtyTerjual: 20,
    omzet: 3600000,
    hppTotal: 2000000,
    labaEstimasi: 980000,
    marginPersen: 27.2,
    statusMargin: "sehat",
  },
  {
    produk: "Topi Polos",
    qtyTerjual: 25,
    omzet: 1250000,
    hppTotal: 1125000,
    labaEstimasi: -145000,
    marginPersen: -11.6,
    statusMargin: "rugi",
  },
  {
    produk: "Tote Bag",
    qtyTerjual: 8,
    omzet: 520000,
    hppTotal: 200000,
    labaEstimasi: 138000,
    marginPersen: 26.5,
    statusMargin: "sehat",
  },
];

export const sampleTemplateCanvas: ResolvedCanvasWidget[] = [
  {
    id: "tw-exec-kpi",
    section: "estimasi",
    type: "kartu",
    judul: "Kesehatan Laba & Omzet",
    sumber: "eksekutif.kpi",
    data: {
      nilai: 2650000,
      label: "Estimasi Laba Keseluruhan",
      satuan: "rupiah",
      status: { label: "Kondisi WASPADA", tone: "waspada" },
      subMetrics: [
        { label: "Total Omzet", nilai: 12400000, satuan: "rupiah" },
        { label: "Laba Pasti", nilai: 1980000, satuan: "rupiah" },
        { label: "Dana Tertahan", nilai: 620000, satuan: "rupiah" },
        { label: "Kebocoran Potongan", nilai: 1350000, satuan: "rupiah" },
      ],
    } satisfies KartuData,
  },
  {
    id: "tw-estimasi-total",
    section: "estimasi",
    type: "kartu",
    judul: "Total Estimasi Laba",
    sumber: "estimasi.total",
    data: {
      nilai: 2650000,
      label: "Estimasi Laba Bersih",
      satuan: "rupiah",
      status: { label: "Margin 21.4%", tone: "positif" },
      subMetrics: [
        { label: "Total Omzet", nilai: 12400000, satuan: "rupiah" },
        { label: "Total HPP", nilai: 7200000, satuan: "rupiah" },
        { label: "Potongan (10%)", nilai: 1350000, satuan: "rupiah" },
        { label: "Baris Dianalisis", nilai: 86, satuan: "angka" },
      ],
    } satisfies KartuData,
  },
  {
    id: "tw-rekon-kpi",
    section: "sudah_pasti",
    type: "kartu",
    judul: "Laba Pasti & Selisih Pencairan",
    sumber: "rekonsiliasi.selisih_total",
    data: {
      nilai: 1980000,
      label: "Laba Pasti (Pesanan Cair)",
      satuan: "rupiah",
      status: { label: "Selisih -Rp420.000", tone: "bahaya" },
      subMetrics: [
        { label: "Aktual Cair", nilai: 8120000, satuan: "rupiah" },
        { label: "Dana Tertahan", nilai: 620000, satuan: "rupiah" },
        { label: "Tarif Efektif", nilai: 11.5, satuan: "persen" },
        { label: "Selisih Bersih", nilai: -420000, satuan: "rupiah" },
      ],
    } satisfies KartuData,
  },
  {
    id: "tw-strategi-ringkasan",
    section: "estimasi",
    type: "kartu",
    judul: "Kesehatan Harga Produk",
    sumber: "strategi_harga.ringkasan",
    data: {
      nilai: 14000,
      label: "Potensi Tambahan Laba per Unit",
      satuan: "rupiah",
      status: { label: "2 Produk Rugi", tone: "bahaya" },
      subMetrics: [
        { label: "Tarif Dipakai", nilai: 11.5, satuan: "persen" },
        { label: "Target Margin", nilai: 15, satuan: "persen" },
        { label: "Total SKU", nilai: 4, satuan: "angka" },
      ],
    } satisfies KartuData,
  },
  {
    id: "tw-estimasi-chart",
    section: "estimasi",
    type: "grafik_batang",
    judul: "Laba Estimasi per Produk",
    sumber: "estimasi.per_produk",
    data: {
      kategori: ["Kemeja Linen", "Sepatu Kanvas", "Topi Polos", "Tote Bag"],
      seri: [
        { nama: "Laba Estimasi", nilai: [1420000, 980000, -145000, 138000] },
      ],
      satuan: "rupiah",
    } satisfies GrafikBatangData,
  },
  {
    id: "tw-estimasi-table",
    section: "estimasi",
    type: "tabel",
    judul: "Rincian Margin per Produk",
    sumber: "estimasi.per_produk",
    data: {
      kolom: [...productColumns],
      baris: productRows,
    } satisfies TabelData,
  },
  {
    id: "tw-produk-rugi",
    section: "perlu_ditindak",
    type: "tabel",
    judul: "Produk Margin Tipis atau Rugi",
    sumber: "produk.rugi",
    data: {
      kolom: [...productColumns],
      baris: productRows.filter((row) => row.statusMargin !== "sehat"),
    } satisfies TabelData,
  },
  {
    id: "tw-strategi-chart",
    section: "estimasi",
    type: "grafik_batang",
    judul: "Harga Jual Sekarang vs Rekomendasi",
    sumber: "strategi_harga.per_produk",
    data: {
      kategori: ["Topi Polos", "Kemeja Linen", "Sepatu Kanvas"],
      seri: [
        { nama: "Harga Sekarang", nilai: [75000, 180000, 180000] },
        { nama: "Harga Rekomendasi", nilai: [89000, 185000, 199000] },
      ],
      satuan: "rupiah",
    } satisfies GrafikBatangData,
  },
  {
    id: "tw-strategi-table",
    section: "perlu_ditindak",
    type: "tabel",
    judul: "Matriks Titik Impas & Harga Baru",
    sumber: "strategi_harga.per_produk",
    data: {
      kolom: [
        { key: "produk", label: "Produk", format: "text" },
        { key: "hargaSekarang", label: "Harga Kini", format: "rupiah" },
        { key: "hargaImpas", label: "Harga Impas", format: "rupiah" },
        { key: "hargaRekomendasi", label: "Rekomendasi", format: "rupiah" },
        { key: "marginPersen", label: "Margin", format: "persen" },
        { key: "statusHarga", label: "Status", format: "badge" },
      ],
      baris: [
        {
          produk: "Topi Polos",
          hargaSekarang: 75000,
          hargaImpas: 81500,
          hargaRekomendasi: 89000,
          marginPersen: -11.6,
          statusHarga: "rugi_per_unit",
        },
        {
          produk: "Kemeja Linen",
          hargaSekarang: 180000,
          hargaImpas: 142000,
          hargaRekomendasi: 185000,
          marginPersen: 26.3,
          statusHarga: "sehat",
        },
        {
          produk: "Sepatu Kanvas",
          hargaSekarang: 180000,
          hargaImpas: 168000,
          hargaRekomendasi: 199000,
          marginPersen: 12.1,
          statusHarga: "margin_tipis",
        },
      ],
    } satisfies TabelData,
  },
  {
    id: "tw-eksekutif-prioritas",
    section: "perlu_ditindak",
    type: "tabel",
    judul: "Prioritas Tindak Lanjut Bisnis",
    sumber: "eksekutif.prioritas",
    data: {
      kolom: [
        { key: "prioritas", label: "Prioritas", format: "badge" },
        { key: "kategori", label: "Area", format: "text" },
        { key: "dampakEstimasi", label: "Dampak Estimasi", format: "rupiah" },
        { key: "rekomendasi", label: "Rekomendasi", format: "text" },
      ],
      baris: [
        {
          prioritas: "Tinggi",
          kategori: "Margin produk negatif",
          dampakEstimasi: 145000,
          rekomendasi:
            "Naikkan harga Topi Polos ke Rp89.000 atau negosiasi ulang HPP.",
        },
        {
          prioritas: "Sedang",
          kategori: "Dana belum cair",
          dampakEstimasi: 620000,
          rekomendasi:
            "Tindak lanjuti pesanan di atas SLA 7 hari ke tim marketplace.",
        },
      ],
    } satisfies TabelData,
  },
  {
    id: "tw-rekon-per-pesanan",
    section: "sudah_pasti",
    type: "tabel",
    judul: "Status Rekonsiliasi per Pesanan",
    sumber: "rekonsiliasi.per_pesanan",
    data: {
      kolom: [
        { key: "orderId", label: "Order ID", format: "text" },
        { key: "produk", label: "Produk", format: "text" },
        { key: "estimasiNet", label: "Estimasi Net", format: "rupiah" },
        { key: "aktualNet", label: "Aktual Cair", format: "rupiah" },
        { key: "selisih", label: "Selisih", format: "rupiah" },
        { key: "klasifikasi", label: "Status", format: "badge" },
      ],
      baris: [
        {
          orderId: "INV-001",
          produk: "Kaos Polos",
          estimasiNet: 133500,
          aktualNet: 133500,
          selisih: 0,
          klasifikasi: "cocok",
        },
        {
          orderId: "INV-002",
          produk: "Tote Bag",
          estimasiNet: 56900,
          aktualNet: 56900,
          selisih: 0,
          klasifikasi: "cocok",
        },
        {
          orderId: "INV-003",
          produk: "Topi Polos",
          estimasiNet: 88500,
          aktualNet: 46500,
          selisih: -42000,
          klasifikasi: "potongan_lebih_besar",
        },
        {
          orderId: "INV-004",
          produk: "Tumbler",
          estimasiNet: 74500,
          aktualNet: 0,
          selisih: -74500,
          klasifikasi: "dana_belum_cair",
        },
      ],
    } satisfies TabelData,
  },
  {
    id: "tw-rekon-temuan",
    section: "perlu_ditindak",
    type: "tabel",
    judul: "Temuan Selisih & Bukti",
    sumber: "rekonsiliasi.temuan",
    data: {
      kolom: [
        { key: "orderId", label: "Order ID", format: "text" },
        { key: "produk", label: "Produk", format: "text" },
        { key: "klasifikasi", label: "Klasifikasi", format: "badge" },
        { key: "selisih", label: "Selisih", format: "rupiah" },
        { key: "dugaanPenyebab", label: "Dugaan Penyebab", format: "text" },
      ],
      baris: [
        {
          orderId: "INV-003",
          produk: "Topi Polos",
          klasifikasi: "potongan_lebih_besar",
          selisih: -42000,
          dugaanPenyebab:
            "Potongan aktual 22% lebih besar dari tarif referensi 10%.",
        },
        {
          orderId: "INV-004",
          produk: "Tumbler",
          klasifikasi: "dana_belum_cair",
          selisih: -74500,
          dugaanPenyebab: "Dana belum masuk 9 hari kerja sejak pengiriman.",
        },
      ],
    } satisfies TabelData,
  },
];

export const sampleTemplateSnapshot: WorkspaceSnapshotData & {
  canvas: ResolvedCanvasWidget[];
} = {
  ...sampleSnapshot,
  canvas: sampleTemplateCanvas,
};

export const sampleTemplateCatalog: Array<{
  key: TemplateKey;
  label: string;
  description: string;
}> = [
  {
    key: "executive_summary",
    label: "Ringkasan Eksekutif",
    description:
      "KPI utama, perbandingan profit per produk, prioritas masalah, dan usulan keputusan.",
  },
  {
    key: "profit_analysis",
    label: "Analisis Profit",
    description:
      "Membedah omzet, HPP, margin per SKU, produk rugi, dan provenance data.",
  },
  {
    key: "reconciliation",
    label: "Rekonsiliasi Dana",
    description:
      "Estimasi net vs aktual cair, temuan selisih per pesanan, dan usulan tindakan.",
  },
  {
    key: "pricing_strategy",
    label: "Strategi Harga",
    description:
      "Jumlah produk perlu revisi, harga sekarang vs rekomendasi, dan matriks titik impas.",
  },
  {
    key: "sales_performance",
    label: "Performa Penjualan",
    description:
      "Total penjualan, rata-rata nilai order, tren harian, produk terlaris, dan insight.",
  },
];

export const sampleCanvasTreeWidgetNodes: CanvasWidgetNode[] = [
  {
    id: "tree-metric",
    kind: "widget",
    component_type: "metric_card",
    title: "Kartu via WidgetRenderer",
    source: "estimasi.total",
    props: {
      ...widgetMetric,
      title: "Kartu via WidgetRenderer",
    },
  },
  {
    id: "tree-unknown",
    kind: "widget",
    component_type: "heatmap_produk",
    title: "Heatmap produk",
    props: {},
  },
];
