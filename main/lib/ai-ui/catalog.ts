import type { ResponsiveLayout, WidgetComponentType } from "./schemas";

export type ComponentCatalogEntry = {
  description: string;
  expectedShape:
    | "scalar"
    | "array"
    | "series"
    | "pair"
    | "findings"
    | "narrative"
    | "pending_action"
    | "provenance";
  goodFor: string[];
  requiresApproval: boolean;
  priority: "P0" | "P1";
  defaultLayout: ResponsiveLayout;
};

export const COMPONENT_CATALOG: Record<
  WidgetComponentType,
  ComponentCatalogEntry
> = {
  metric_card: {
    description: "Menampilkan KPI utama beserta sub-metrik dan status.",
    expectedShape: "scalar",
    goodFor: ["omzet", "laba", "margin", "jumlah order", "dana tertahan"],
    requiresApproval: false,
    priority: "P0",
    defaultLayout: {
      desktop: { columnSpan: 3, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
  },
  table: {
    description: "Menampilkan data detail dalam baris dan kolom dengan format aman.",
    expectedShape: "array",
    goodFor: ["profit per produk", "rekonsiliasi", "detail transaksi", "harga impas"],
    requiresApproval: false,
    priority: "P0",
    defaultLayout: {
      desktop: { columnSpan: 8, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
  },
  bar_chart: {
    description: "Membandingkan nilai antar kategori atau dua seri secara visual.",
    expectedShape: "series",
    goodFor: ["profit per produk", "omzet per channel", "harga lama vs rekomendasi"],
    requiresApproval: false,
    priority: "P0",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
  },
  line_chart: {
    description: "Menampilkan perubahan metrik berdasarkan urutan waktu.",
    expectedShape: "series",
    goodFor: ["omzet harian", "profit bulanan", "arus kas", "pertumbuhan order"],
    requiresApproval: false,
    priority: "P1",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
  },
  comparison: {
    description: "Membandingkan dua nilai atau kondisi secara langsung.",
    expectedShape: "pair",
    goodFor: ["estimasi vs aktual", "budget vs realisasi", "harga lama vs baru"],
    requiresApproval: false,
    priority: "P0",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
  },
  finding_list: {
    description: "Menampilkan daftar temuan, anomali, atau prioritas masalah.",
    expectedShape: "findings",
    goodFor: ["produk rugi", "dana belum cair", "potongan lebih besar", "duplikat"],
    requiresApproval: false,
    priority: "P0",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
  },
  insight: {
    description: "Penjelasan ringkas berbasis bukti hasil tool analisis.",
    expectedShape: "narrative",
    goodFor: ["ringkasan temuan", "penjelasan harga", "pola penjualan"],
    requiresApproval: false,
    priority: "P1",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
  },
  action_proposal: {
    description: "Menampilkan usulan tindakan yang membutuhkan keputusan user.",
    expectedShape: "pending_action",
    goodFor: ["ubah harga", "update tarif", "draf komplain"],
    requiresApproval: true,
    priority: "P0",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
  },
  source_detail: {
    description: "Menampilkan provenance data, rumus metrik, dan status self-check.",
    expectedShape: "provenance",
    goodFor: ["sumber file", "rumus metrik", "status verifikasi"],
    requiresApproval: false,
    priority: "P0",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
  },
};

export function isCatalogComponent(
  componentType: string,
): componentType is WidgetComponentType {
  return Object.prototype.hasOwnProperty.call(COMPONENT_CATALOG, componentType);
}
