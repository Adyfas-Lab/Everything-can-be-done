import type {
  ComponentManifest,
  PortShape,
  SourceManifest,
  WidgetComponentType,
} from "./schemas";

export const SOURCE_CATALOG: Record<string, SourceManifest> = {
  "estimasi.total": {
    key: "estimasi.total",
    datasetOrigin: "estimasi.total",
    shape: "scalar",
    description: "Total omzet, HPP, potongan, laba estimasi, dan margin bersih.",
    acceptedComponents: ["metric_card"],
    isNewTarget: false,
  },
  "estimasi.per_produk": {
    key: "estimasi.per_produk",
    datasetOrigin: "estimasi.perProduk",
    shape: "array",
    description: "Ringkasan qty, omzet, HPP, potongan, laba, dan margin per produk.",
    acceptedComponents: ["table", "bar_chart"],
    isNewTarget: false,
  },
  "estimasi.per_pesanan": {
    key: "estimasi.per_pesanan",
    datasetOrigin: "estimasi.perPesanan",
    shape: "array",
    description: "Estimasi omzet, potongan, net, dan laba per pesanan.",
    acceptedComponents: ["table"],
    isNewTarget: false,
  },
  "produk.rugi": {
    key: "produk.rugi",
    datasetOrigin: "estimasi.produkRugi",
    shape: "findings",
    description: "Daftar produk dengan status margin rugi.",
    acceptedComponents: ["table", "finding_list"],
    isNewTarget: false,
  },
  "rekonsiliasi.selisih_total": {
    key: "rekonsiliasi.selisih_total",
    datasetOrigin: "rekonsiliasi.total",
    shape: "scalar",
    description: "Laba pasti, dana cair aktual, dana tertahan, tarif efektif, dan selisih bersih.",
    acceptedComponents: ["metric_card"],
    isNewTarget: false,
  },
  "rekonsiliasi.temuan": {
    key: "rekonsiliasi.temuan",
    datasetOrigin: "rekonsiliasi.temuan",
    shape: "findings",
    description: "Temuan selisih pencairan dan dugaan penyebab per pesanan.",
    acceptedComponents: ["table", "finding_list"],
    isNewTarget: false,
  },
  "rekonsiliasi.per_pesanan": {
    key: "rekonsiliasi.per_pesanan",
    datasetOrigin: "rekonsiliasi.perPesanan",
    shape: "array",
    description: "Detail pencocokan estimasi vs pencairan aktual per pesanan.",
    acceptedComponents: ["table"],
    isNewTarget: false,
  },
  "strategi_harga.ringkasan": {
    key: "strategi_harga.ringkasan",
    datasetOrigin: "strategiHarga.ringkasan",
    shape: "scalar",
    description: "Ringkasan kesehatan harga SKU dan potensi tambahan laba per unit.",
    acceptedComponents: ["metric_card"],
    isNewTarget: false,
  },
  "strategi_harga.per_produk": {
    key: "strategi_harga.per_produk",
    datasetOrigin: "strategiHarga.perProduk",
    shape: "array",
    description: "Harga impas, harga sekarang, rekomendasi harga, dan margin per produk.",
    acceptedComponents: ["table", "bar_chart"],
    isNewTarget: false,
  },
  "eksekutif.kpi": {
    key: "eksekutif.kpi",
    datasetOrigin: "ringkasanEksekutif.kpi",
    shape: "scalar",
    description: "KPI eksekutif gabungan dan skor kesehatan bisnis.",
    acceptedComponents: ["metric_card"],
    isNewTarget: false,
  },
  "eksekutif.prioritas": {
    key: "eksekutif.prioritas",
    datasetOrigin: "ringkasanEksekutif.prioritas",
    shape: "findings",
    description: "Prioritas tindak lanjut bisnis beserta estimasi dampak.",
    acceptedComponents: ["table", "finding_list"],
    isNewTarget: false,
  },
  "usulan.daftar": {
    key: "usulan.daftar",
    datasetOrigin: "pending_actions",
    shape: "pending_action",
    description: "Daftar usulan tindakan yang menunggu atau sudah diputuskan pengguna.",
    acceptedComponents: ["action_proposal"],
    isNewTarget: false,
  },
  "penjualan.tren_harian": {
    key: "penjualan.tren_harian",
    datasetOrigin: "sales_rows",
    shape: "series",
    description: "Tren omzet harian dari baris penjualan aktif (status selesai/diproses).",
    acceptedComponents: ["line_chart"],
    isNewTarget: true,
  },
  "rekonsiliasi.perbandingan": {
    key: "rekonsiliasi.perbandingan",
    datasetOrigin: "rekonsiliasi.total",
    shape: "pair",
    description: "Perbandingan langsung antara estimasi net dan aktual cair.",
    acceptedComponents: ["comparison"],
    isNewTarget: true,
  },
  "eksekutif.narasi": {
    key: "eksekutif.narasi",
    datasetOrigin: "ringkasanEksekutif",
    shape: "narrative",
    description: "Narasi ringkasan deterministik berbasis KPI dan prioritas eksekutif.",
    acceptedComponents: ["insight"],
    isNewTarget: true,
  },
  "provenance.workspace": {
    key: "provenance.workspace",
    datasetOrigin: "files + fee_rules + selfCheck",
    shape: "provenance",
    description: "Daftar file sumber, periode, versi dataset, rumus potongan, dan status self-check.",
    acceptedComponents: ["source_detail"],
    isNewTarget: true,
  },
};

export const SUMBER_VALID_SET = new Set<string>(Object.keys(SOURCE_CATALOG));

export const COMPONENT_CATALOG: Record<WidgetComponentType, ComponentManifest> = {
  metric_card: {
    type: "metric_card",
    label: "Kartu Metrik",
    description: "Menampilkan KPI utama beserta sub-metrik dan status.",
    expectedShape: "scalar",
    goodFor: ["omzet", "laba", "margin", "jumlah order", "dana tertahan"],
    avoidWhen: ["data banyak baris", "tren waktu", "perbandingan dua sisi"],
    acceptedSources: [
      "estimasi.total",
      "rekonsiliasi.selisih_total",
      "strategi_harga.ringkasan",
      "eksekutif.kpi",
    ],
    sourceRequired: false,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "sepertiga",
    defaultLayout: {
      desktop: { columnSpan: 4, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {
      unit: {
        type: "enum",
        required: false,
        description: "Satuan fallback bila tidak ada source_key.",
        allowedValues: ["rupiah", "persen", "angka"],
      },
    },
    resolvedDataShape: "{ nilai, label, satuan, status?, subMetrics?, nilaiDariLink? }",
    inputs: [
      {
        name: "value",
        shape: "number",
        description: "Meng-override nilai KPI utama dari link input angka.",
        effect: "override_primary_value",
      },
    ],
    outputs: [],
    renderer: "components/ai/widgets/MetricCard.tsx",
  },
  table: {
    type: "table",
    label: "Tabel Data",
    description: "Menampilkan data detail dalam baris dan kolom dengan format aman.",
    expectedShape: "array",
    goodFor: ["profit per produk", "rekonsiliasi", "detail transaksi", "harga impas"],
    avoidWhen: ["satu angka KPI", "tren kontinu"],
    acceptedSources: [
      "estimasi.per_produk",
      "produk.rugi",
      "estimasi.per_pesanan",
      "rekonsiliasi.per_pesanan",
      "rekonsiliasi.temuan",
      "strategi_harga.per_produk",
      "eksekutif.prioritas",
    ],
    sourceRequired: true,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "penuh",
    defaultLayout: {
      desktop: { columnSpan: 12, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {
      maxRows: {
        type: "number",
        required: false,
        description: "Jumlah baris maksimum yang ditampilkan (1-50, default 8).",
      },
    },
    resolvedDataShape: "{ kolom: DataTableColumn[], baris: Record<string, string | number>[] }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/DataTable.tsx",
  },
  bar_chart: {
    type: "bar_chart",
    label: "Grafik Batang",
    description: "Membandingkan nilai antar kategori atau dua seri secara visual.",
    expectedShape: "series",
    goodFor: ["profit per produk", "harga lama vs rekomendasi"],
    avoidWhen: ["tren waktu kontinu tanpa kategori", "tabel detail"],
    acceptedSources: ["estimasi.per_produk", "strategi_harga.per_produk"],
    sourceRequired: true,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "setengah",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {},
    resolvedDataShape: "{ kategori: string[], seri: { nama, nilai[] }[], satuan }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/BarChartWidget.tsx",
  },
  line_chart: {
    type: "line_chart",
    label: "Grafik Garis",
    description: "Menampilkan perubahan metrik berdasarkan urutan waktu.",
    expectedShape: "series",
    goodFor: ["omzet harian", "tren penjualan"],
    avoidWhen: ["kategori nominal tanpa urutan waktu"],
    acceptedSources: ["penjualan.tren_harian"],
    sourceRequired: true,
    requiresApproval: false,
    priority: "P1",
    defaultSize: "setengah",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {},
    resolvedDataShape: "{ labels: string[], series: { name, values[] }[], unit }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/LineChartWidget.tsx",
  },
  comparison: {
    type: "comparison",
    label: "Perbandingan",
    description: "Membandingkan dua nilai atau kondisi secara langsung.",
    expectedShape: "pair",
    goodFor: ["estimasi vs aktual", "budget vs realisasi", "harga lama vs baru"],
    avoidWhen: ["banyak kategori sekaligus"],
    acceptedSources: ["rekonsiliasi.perbandingan"],
    sourceRequired: false,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "setengah",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {
      unit: {
        type: "enum",
        required: false,
        description: "Satuan fallback bila tidak ada source_key.",
        allowedValues: ["rupiah", "persen", "angka"],
      },
    },
    resolvedDataShape: "{ leftLabel, leftValue, rightLabel, rightValue, unit, differenceLabel?, status? }",
    inputs: [
      {
        name: "left_value",
        shape: "number",
        description: "Meng-override nilai sisi kiri dari link angka.",
        effect: "override_side",
      },
      {
        name: "right_value",
        shape: "number",
        description: "Meng-override nilai sisi kanan dari link angka.",
        effect: "override_side",
      },
    ],
    outputs: [],
    renderer: "components/ai/widgets/ComparisonWidget.tsx",
  },
  finding_list: {
    type: "finding_list",
    label: "Daftar Temuan",
    description: "Menampilkan daftar temuan, anomali, atau prioritas masalah.",
    expectedShape: "findings",
    goodFor: ["produk rugi", "dana belum cair", "potongan lebih besar", "prioritas"],
    avoidWhen: ["tabel angka lengkap", "KPI tunggal"],
    acceptedSources: [
      "produk.rugi",
      "rekonsiliasi.temuan",
      "eksekutif.prioritas",
    ],
    sourceRequired: true,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "setengah",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {},
    resolvedDataShape: "{ items: FindingItem[] }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/FindingListWidget.tsx",
  },
  insight: {
    type: "insight",
    label: "Kartu Insight",
    description: "Penjelasan ringkas deterministik berbasis bukti hasil engine.",
    expectedShape: "narrative",
    goodFor: ["ringkasan kondisi bisnis", "highlight prioritas"],
    avoidWhen: ["opini bebas tanpa sumber data"],
    acceptedSources: ["eksekutif.narasi"],
    sourceRequired: true,
    requiresApproval: false,
    priority: "P1",
    defaultSize: "setengah",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {},
    resolvedDataShape: "{ summary, tone, evidenceRef, highlights[] }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/InsightCard.tsx",
  },
  action_proposal: {
    type: "action_proposal",
    label: "Usulan Tindakan",
    description: "Menampilkan usulan tindakan yang membutuhkan keputusan user.",
    expectedShape: "pending_action",
    goodFor: ["ubah harga", "update tarif", "draf komplain"],
    avoidWhen: ["informasi netral tanpa keputusan"],
    acceptedSources: ["usulan.daftar"],
    sourceRequired: true,
    requiresApproval: true,
    priority: "P0",
    defaultSize: "setengah",
    defaultLayout: {
      desktop: { columnSpan: 6, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {},
    resolvedDataShape: "{ items: PendingAction[] }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/ActionProposalWidget.tsx",
  },
  source_detail: {
    type: "source_detail",
    label: "Detail Sumber",
    description: "Menampilkan provenance data, rumus metrik, dan status self-check.",
    expectedShape: "provenance",
    goodFor: ["sumber file", "rumus metrik", "status verifikasi"],
    avoidWhen: ["KPI utama", "data analitis detail"],
    acceptedSources: ["provenance.workspace"],
    sourceRequired: true,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "penuh",
    defaultLayout: {
      desktop: { columnSpan: 12, rowSpan: 1 },
      tablet: { columnSpan: 8, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {},
    resolvedDataShape: "{ files[], period?, datasetVersion, formulaSummary, selfCheck }",
    inputs: [],
    outputs: [],
    renderer: "components/ai/widgets/SourceDetailWidget.tsx",
  },
  input_field: {
    type: "input_field",
    label: "Kolom Input",
    description: "Menerima satu nilai asumsi/parameter dari pengguna untuk dihubungkan via link.",
    expectedShape: "input",
    goodFor: ["target margin", "asumsi skenario", "input parameter pengguna"],
    avoidWhen: ["menggantikan hasil hitung deterministik"],
    acceptedSources: [],
    sourceRequired: false,
    requiresApproval: false,
    priority: "P0",
    defaultSize: "sepertiga",
    defaultLayout: {
      desktop: { columnSpan: 4, rowSpan: 1 },
      tablet: { columnSpan: 4, rowSpan: 1 },
      mobile: { columnSpan: 1, rowSpan: 1 },
    },
    configProps: {
      input_type: {
        type: "enum",
        required: true,
        description: "Tipe kolom input pengguna.",
        allowedValues: ["number", "text", "select"],
      },
      unit: {
        type: "enum",
        required: false,
        description: "Satuan untuk input_type=number.",
        allowedValues: ["rupiah", "persen", "angka"],
      },
      placeholder: {
        type: "string",
        required: false,
        description: "Teks petunjuk singkat (maks 120 karakter).",
      },
      min: {
        type: "number",
        required: false,
        description: "Batas minimum untuk input_type=number.",
      },
      max: {
        type: "number",
        required: false,
        description: "Batas maksimum untuk input_type=number.",
      },
      step: {
        type: "number",
        required: false,
        description: "Kelipatan positif untuk input_type=number.",
      },
      options: {
        type: "string_array",
        required: false,
        description: "Wajib untuk input_type=select (2-20 opsi unik).",
      },
    },
    resolvedDataShape: "{ inputType, value, unit, placeholder, min, max, step, options, readOnly, linkedFrom }",
    inputs: [
      {
        name: "value",
        shape: "from_input_type",
        description: "Mirror read-only dari input_field sumber.",
        effect: "mirror_read_only",
      },
    ],
    outputs: [
      {
        name: "value",
        shape: "from_input_type",
        description: "Nilai input pengguna yang dialirkan ke komponen target.",
      },
    ],
    renderer: "components/ai/widgets/InputFieldWidget.tsx",
  },
};

export function isCatalogComponent(
  componentType: string,
): componentType is WidgetComponentType {
  return Object.prototype.hasOwnProperty.call(COMPONENT_CATALOG, componentType);
}

export function getComponentManifest(
  componentType: WidgetComponentType,
): ComponentManifest {
  return COMPONENT_CATALOG[componentType];
}

export function isSourceAccepted(
  componentType: WidgetComponentType,
  sourceKey: string,
): boolean {
  return (
    SUMBER_VALID_SET.has(sourceKey) &&
    COMPONENT_CATALOG[componentType].acceptedSources.includes(sourceKey)
  );
}

export function requiresSourceKey(componentType: WidgetComponentType): boolean {
  return COMPONENT_CATALOG[componentType].sourceRequired;
}

export function getPortShape(
  componentType: WidgetComponentType,
  props: Record<string, unknown>,
  direction: "input" | "output",
  portName: string,
): PortShape | null {
  const manifest = COMPONENT_CATALOG[componentType];
  const ports = direction === "input" ? manifest.inputs : manifest.outputs;
  const port = ports.find((p) => p.name === portName);
  if (!port) return null;
  if (port.shape === "from_input_type") {
    return props.input_type === "number" ? "number" : "text";
  }
  return port.shape;
}

export function getAgentComponentCatalog(filterType?: WidgetComponentType) {
  const entries = filterType
    ? [COMPONENT_CATALOG[filterType]]
    : Object.values(COMPONENT_CATALOG);

  return entries.map((m) => ({
    type: m.type,
    label: m.label,
    description: m.description,
    expectedShape: m.expectedShape,
    goodFor: m.goodFor,
    avoidWhen: m.avoidWhen,
    acceptedSources: m.acceptedSources,
    sourceRequired: m.sourceRequired,
    props: m.configProps,
    inputs: m.inputs.map((p) => ({ name: p.name, shape: p.shape, effect: p.effect })),
    outputs: m.outputs.map((p) => ({ name: p.name, shape: p.shape })),
    defaultSize: m.defaultSize,
    requiresApproval: m.requiresApproval,
  }));
}
