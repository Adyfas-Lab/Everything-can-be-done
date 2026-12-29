import type {
  AnalysisTemplateId,
  GrafikBatangData,
  KartuData,
  SelfCheckResult,
  TabelData,
  WorkspaceData,
} from "@/lib/analysis/types";
import { normalizeAppearance } from "./appearance";
import {
  resolveBoundWidget,
  type BoundDataset,
  type WidgetDataMapping,
} from "./binding-resolver";
import {
  COMPONENT_CATALOG,
  isCatalogComponent,
} from "./catalog";
import { layoutForSize } from "./layout";
import type {
  ActionDecisionHandler,
  BarChartWidgetProps,
  CanvasFrameDto,
  CanvasLinkDto,
  CanvasTree,
  CanvasWidgetNode,
  ComparisonWidgetProps,
  DataTableProps,
  FindingItem,
  FindingListWidgetProps,
  InputFieldData,
  InputFieldValue,
  InsightCardProps,
  KpiScorecardWidgetProps,
  LineChartWidgetProps,
  MetricCardProps,
  MetricUnit,
  PivotTableWidgetProps,
  ResolvedCanvasComponent,
  SemanticTone,
  SourceDetailWidgetProps,
  TemplateKey,
  TemplateMeta,
  VarianceBridgeWidgetProps,
  WidgetComponentType,
  WorkspaceCanvasSnapshot,
  WorkspaceSnapshotData,
} from "./schemas";

export type ResolvedComparisonData = {
  leftLabel: string;
  leftValue: number | null;
  rightLabel: string;
  rightValue: number | null;
  unit: MetricUnit;
  differenceLabel?: string;
  status?: SemanticTone;
};

export type ResolvedLineChartData = {
  labels: string[];
  series: Array<{ name: string; values: number[] }>;
  unit: MetricUnit;
};

export type ResolvedInsightData = {
  summary: string;
  tone: SemanticTone;
  evidenceRef: string;
  highlights: string[];
};

export type ResolvedSourceDetailData = {
  files: Array<{ name: string; jenis: string; rowCount: number; status: string }>;
  period?: string;
  datasetVersion: string;
  formulaSummary: string;
  selfCheck: SelfCheckResult | null;
};

export type ResolvedMetricCardData = Omit<
  Partial<KartuData>,
  "nilai" | "label" | "satuan"
> & {
  nilai: number | null;
  label: string;
  satuan: MetricUnit;
  nilaiDariLink?: boolean;
};

type SourceResolution =
  | { status: "ready"; data: unknown; error: null }
  | { status: "empty"; data: unknown; error: null }
  | { status: "error"; data: null; error: string };

function formatRupiahId(val: number): string {
  const abs = Math.round(Math.abs(val)).toLocaleString("id-ID");
  return val < 0 ? `-Rp${abs}` : `Rp${abs}`;
}

function buildComparisonMeta(
  leftValue: number,
  rightValue: number,
  unit: MetricUnit,
): { differenceLabel: string; status: SemanticTone } {
  const diff = rightValue - leftValue;
  if (diff === 0) {
    return { differenceLabel: "Sesuai estimasi", status: "positif" };
  }
  const formatted =
    unit === "rupiah"
      ? formatRupiahId(diff)
      : unit === "persen"
        ? `${diff > 0 ? "+" : ""}${Number(diff.toFixed(1)).toLocaleString("id-ID")}%`
        : `${diff > 0 ? "+" : ""}${Math.round(diff).toLocaleString("id-ID")}`;
  return {
    differenceLabel: `Selisih ${formatted}`,
    status: diff < 0 ? "bahaya" : "positif",
  };
}

function resolveKartuSource(
  ws: WorkspaceData,
  sourceKey: string | null,
  props: Record<string, unknown>,
  title: string,
): SourceResolution {
  const fallbackUnit =
    props.unit === "rupiah" || props.unit === "persen" || props.unit === "angka"
      ? props.unit
      : "angka";

  if (!sourceKey) {
    const emptyData: ResolvedMetricCardData = {
      nilai: null,
      label: title,
      satuan: fallbackUnit,
    };
    return { status: "empty", data: emptyData, error: null };
  }

  if (sourceKey === "estimasi.total") {
    const est = ws.datasets.estimasi;
    if (!est) return { status: "empty", data: null, error: null };
    const data: KartuData = {
      nilai: est.total.labaEstimasi,
      label: "Estimasi Laba Bersih",
      satuan: "rupiah",
      status: {
        label: `Margin ${est.total.marginPersen}%`,
        tone: est.total.marginPersen >= 15 ? "positif" : "waspada",
      },
      subMetrics: [
        { label: "Total Omzet", nilai: est.total.omzet, satuan: "rupiah" },
        { label: "Total HPP", nilai: est.total.hppTotal, satuan: "rupiah" },
        {
          label: `Potongan (${est.params.persenPotongan}%)`,
          nilai: est.total.potonganEstimasi,
          satuan: "rupiah",
        },
        { label: "Baris Dianalisis", nilai: est.barisDiAnalisis, satuan: "angka" },
      ],
    };
    return { status: "ready", data, error: null };
  }

  if (sourceKey === "rekonsiliasi.selisih_total") {
    const rekon = ws.datasets.rekonsiliasi;
    if (!rekon) return { status: "empty", data: null, error: null };
    const data: KartuData = {
      nilai: rekon.total.labaPasti,
      label: "Laba Pasti (Pesanan Cair)",
      satuan: "rupiah",
      status: {
        label:
          rekon.total.selisihTotal < 0
            ? `Selisih ${formatRupiahId(rekon.total.selisihTotal)}`
            : "Sesuai Estimasi",
        tone: rekon.total.selisihTotal < 0 ? "bahaya" : "positif",
      },
      subMetrics: [
        { label: "Aktual Cair", nilai: rekon.total.aktualNetDiterima, satuan: "rupiah" },
        { label: "Dana Tertahan", nilai: rekon.total.danaBelumCair, satuan: "rupiah" },
        { label: "Tarif Efektif", nilai: rekon.tarifEfektifPersen, satuan: "persen" },
        { label: "Selisih Bersih", nilai: rekon.total.selisihTotal, satuan: "rupiah" },
      ],
    };
    return { status: "ready", data, error: null };
  }

  if (sourceKey === "strategi_harga.ringkasan") {
    const st = ws.datasets.strategiHarga;
    if (!st) return { status: "empty", data: null, error: null };
    const data: KartuData = {
      nilai: st.ringkasan.potensiTambahanLabaPerUnit,
      label: "Potensi Tambahan Laba per Unit",
      satuan: "rupiah",
      status: {
        label:
          st.ringkasan.produkRugi > 0
            ? `${st.ringkasan.produkRugi} Produk Rugi`
            : `${st.ringkasan.produkTipis} Margin Tipis`,
        tone:
          st.ringkasan.produkRugi > 0
            ? "bahaya"
            : st.ringkasan.produkTipis > 0
              ? "waspada"
              : "positif",
      },
      subMetrics: [
        { label: "Tarif Dipakai", nilai: st.tarifDipakaiPersen, satuan: "persen" },
        { label: "Target Margin", nilai: st.targetMarginPersen, satuan: "persen" },
        { label: "Total SKU", nilai: st.ringkasan.totalProduk, satuan: "angka" },
      ],
    };
    return { status: "ready", data, error: null };
  }

  if (sourceKey === "eksekutif.kpi") {
    const exec = ws.datasets.ringkasanEksekutif;
    if (!exec) return { status: "empty", data: null, error: null };
    const data: KartuData = {
      nilai: exec.kpi.labaEstimasi,
      label: "Estimasi Laba Keseluruhan",
      satuan: "rupiah",
      status: {
        label: `Kondisi ${exec.kpi.skorKesehatan.toUpperCase()}`,
        tone:
          exec.kpi.skorKesehatan === "sehat"
            ? "positif"
            : exec.kpi.skorKesehatan === "waspada"
              ? "waspada"
              : "bahaya",
      },
      subMetrics: [
        { label: "Total Omzet", nilai: exec.kpi.omzet, satuan: "rupiah" },
        { label: "Laba Pasti", nilai: exec.kpi.labaPasti, satuan: "rupiah" },
        { label: "Dana Tertahan", nilai: exec.kpi.danaTertahan, satuan: "rupiah" },
        { label: "Kebocoran Potongan", nilai: exec.kpi.kebocoranPotongan, satuan: "rupiah" },
      ],
    };
    return { status: "ready", data, error: null };
  }

  return { status: "error", data: null, error: `Sumber "${sourceKey}" tidak dikenal.` };
}

function resolveTabelSource(
  ws: WorkspaceData,
  sourceKey: string | null,
  props: Record<string, unknown>,
): SourceResolution {
  if (!sourceKey) return { status: "error", data: null, error: "Sumber tabel wajib diisi." };

  const maxRows =
    typeof props.maxRows === "number" && Number.isInteger(props.maxRows) && props.maxRows >= 1
      ? Math.min(50, props.maxRows)
      : 8;

  const finalize = (kolom: TabelData["kolom"], baris: TabelData["baris"]): SourceResolution => {
    const sliced = baris.slice(0, maxRows);
    return {
      status: sliced.length > 0 ? "ready" : "empty",
      data: { kolom, baris: sliced } satisfies TabelData,
      error: null,
    };
  };

  if (sourceKey === "estimasi.per_produk" || sourceKey === "produk.rugi") {
    const est = ws.datasets.estimasi;
    if (!est) return { status: "empty", data: { kolom: [], baris: [] }, error: null };
    const rows = sourceKey === "produk.rugi" ? est.produkRugi : est.perProduk;
    return finalize(
      [
        { key: "produk", label: "Produk", format: "text" },
        { key: "qtyTerjual", label: "Qty", format: "angka" },
        { key: "omzet", label: "Omzet", format: "rupiah" },
        { key: "hppTotal", label: "HPP", format: "rupiah" },
        { key: "potonganEstimasi", label: "Potongan", format: "rupiah" },
        { key: "labaEstimasi", label: "Laba", format: "rupiah" },
        { key: "marginPersen", label: "Margin", format: "persen" },
        { key: "statusMargin", label: "Status", format: "badge" },
      ],
      rows.map((r) => ({ ...r })),
    );
  }

  if (sourceKey === "estimasi.per_pesanan") {
    const est = ws.datasets.estimasi;
    if (!est) return { status: "empty", data: { kolom: [], baris: [] }, error: null };
    return finalize(
      [
        { key: "orderId", label: "Order ID", format: "text" },
        { key: "produkRingkas", label: "Produk", format: "text" },
        { key: "omzet", label: "Omzet", format: "rupiah" },
        { key: "potonganEstimasi", label: "Potongan", format: "rupiah" },
        { key: "estimasiNet", label: "Estimasi Net", format: "rupiah" },
        { key: "labaEstimasi", label: "Laba", format: "rupiah" },
      ],
      est.perPesanan.map((r) => ({ ...r })),
    );
  }

  if (sourceKey === "rekonsiliasi.per_pesanan" || sourceKey === "rekonsiliasi.temuan") {
    const rekon = ws.datasets.rekonsiliasi;
    if (!rekon) return { status: "empty", data: { kolom: [], baris: [] }, error: null };
    const rows = sourceKey === "rekonsiliasi.temuan" ? rekon.temuan : rekon.perPesanan;
    return finalize(
      [
        { key: "orderId", label: "Order ID", format: "text" },
        { key: "produk", label: "Produk", format: "text" },
        { key: "klasifikasi", label: "Klasifikasi", format: "badge" },
        { key: "estimasiNet", label: "Estimasi Net", format: "rupiah" },
        { key: "aktualNet", label: "Aktual Cair", format: "rupiah" },
        { key: "selisih", label: "Selisih", format: "rupiah" },
        { key: "dugaanPenyebab", label: "Keterangan", format: "text" },
      ],
      rows.map((r) => ({
        orderId: r.orderId,
        produk: r.produk,
        klasifikasi: r.klasifikasi,
        estimasiNet: r.estimasiNet,
        aktualNet: r.aktualNet ?? 0,
        selisih: r.selisih,
        dugaanPenyebab: r.dugaanPenyebab,
      })),
    );
  }

  if (sourceKey === "strategi_harga.per_produk") {
    const st = ws.datasets.strategiHarga;
    if (!st) return { status: "empty", data: { kolom: [], baris: [] }, error: null };
    return finalize(
      [
        { key: "produk", label: "Produk", format: "text" },
        { key: "hpp", label: "HPP", format: "rupiah" },
        { key: "hargaSekarang", label: "Harga Kini", format: "rupiah" },
        { key: "labaBersihPerUnit", label: "Laba/Unit", format: "rupiah" },
        { key: "marginPersen", label: "Margin", format: "persen" },
        { key: "hargaImpas", label: "Harga Impas", format: "rupiah" },
        { key: "hargaRekomendasi", label: "Rekomendasi", format: "rupiah" },
        { key: "statusHarga", label: "Status", format: "badge" },
      ],
      st.perProduk.map((r) => ({ ...r })),
    );
  }

  if (sourceKey === "eksekutif.prioritas") {
    const exec = ws.datasets.ringkasanEksekutif;
    if (!exec) return { status: "empty", data: { kolom: [], baris: [] }, error: null };
    return finalize(
      [
        { key: "prioritas", label: "Prioritas", format: "badge" },
        { key: "kategori", label: "Area", format: "text" },
        { key: "dampakEstimasi", label: "Nilai Dampak", format: "rupiah" },
        { key: "rekomendasi", label: "Tindakan Disarankan", format: "text" },
      ],
      exec.prioritas.map((r) => ({ ...r })),
    );
  }

  return { status: "error", data: null, error: `Sumber tabel "${sourceKey}" tidak dikenal.` };
}

function resolveBarChartSource(
  ws: WorkspaceData,
  sourceKey: string | null,
): SourceResolution {
  if (!sourceKey) return { status: "error", data: null, error: "Sumber grafik wajib diisi." };

  if (sourceKey === "strategi_harga.per_produk") {
    const st = ws.datasets.strategiHarga;
    if (!st || st.perProduk.length === 0) {
      return {
        status: "empty",
        data: { kategori: [], seri: [], satuan: "rupiah" } satisfies GrafikBatangData,
        error: null,
      };
    }
    const rows = st.perProduk;
    return {
      status: "ready",
      data: {
        kategori: rows.map((r) => r.produk),
        seri: [
          { nama: "Harga Sekarang", nilai: rows.map((r) => r.hargaSekarang) },
          { nama: "Harga Rekomendasi", nilai: rows.map((r) => r.hargaRekomendasi) },
        ],
        satuan: "rupiah",
      } satisfies GrafikBatangData,
      error: null,
    };
  }

  if (sourceKey === "estimasi.per_produk") {
    const est = ws.datasets.estimasi;
    if (!est || est.perProduk.length === 0) {
      return {
        status: "empty",
        data: { kategori: [], seri: [], satuan: "rupiah" } satisfies GrafikBatangData,
        error: null,
      };
    }
    const rows = est.perProduk;
    return {
      status: "ready",
      data: {
        kategori: rows.map((r) => r.produk),
        seri: [{ nama: "Laba Estimasi", nilai: rows.map((r) => r.labaEstimasi) }],
        satuan: "rupiah",
      } satisfies GrafikBatangData,
      error: null,
    };
  }

  return { status: "error", data: null, error: `Sumber grafik "${sourceKey}" tidak dikenal.` };
}

function resolveLineChartSource(
  ws: WorkspaceData,
  sourceKey: string | null,
): SourceResolution {
  if (sourceKey !== "penjualan.tren_harian") {
    return {
      status: "error",
      data: null,
      error: `Sumber grafik garis "${sourceKey ?? "-"}" tidak dikenal.`,
    };
  }

  const dailyTotals = new Map<string, number>();
  for (const row of ws.salesRows) {
    if (row.excluded) continue;
    if (row.status !== "selesai" && row.status !== "diproses") continue;
    const prev = dailyTotals.get(row.tanggal) ?? 0;
    dailyTotals.set(row.tanggal, prev + row.qty * row.hargaSatuan);
  }

  if (dailyTotals.size === 0) {
    return {
      status: "empty",
      data: { labels: [], series: [], unit: "rupiah" } satisfies ResolvedLineChartData,
      error: null,
    };
  }

  const labels = Array.from(dailyTotals.keys()).sort((a, b) => a.localeCompare(b));
  const values = labels.map((day) => Math.round(dailyTotals.get(day) ?? 0));

  return {
    status: "ready",
    data: {
      labels,
      series: [{ name: "Omzet", values }],
      unit: "rupiah",
    } satisfies ResolvedLineChartData,
    error: null,
  };
}

function resolveComparisonSource(
  ws: WorkspaceData,
  sourceKey: string | null,
  props: Record<string, unknown>,
): SourceResolution {
  const fallbackUnit: MetricUnit =
    props.unit === "rupiah" || props.unit === "persen" || props.unit === "angka"
      ? props.unit
      : "rupiah";

  if (!sourceKey) {
    return {
      status: "empty",
      data: {
        leftLabel: "Nilai Kiri",
        leftValue: null,
        rightLabel: "Nilai Kanan",
        rightValue: null,
        unit: fallbackUnit,
      } satisfies ResolvedComparisonData,
      error: null,
    };
  }

  if (sourceKey !== "rekonsiliasi.perbandingan") {
    return {
      status: "error",
      data: null,
      error: `Sumber perbandingan "${sourceKey}" tidak dikenal.`,
    };
  }

  const rekon = ws.datasets.rekonsiliasi;
  if (!rekon) {
    return { status: "empty", data: null, error: null };
  }

  const leftValue = rekon.total.estimasiNetTotal;
  const rightValue = rekon.total.aktualNetDiterima;
  const selisih = rekon.total.selisihTotal;
  const status: SemanticTone =
    selisih < 0 ? "bahaya" : selisih === 0 ? "positif" : "netral";
  const differenceLabel =
    selisih < 0
      ? `Selisih ${formatRupiahId(selisih)}`
      : selisih > 0
        ? `Selisih +${formatRupiahId(selisih)}`
        : "Sesuai estimasi";

  return {
    status: "ready",
    data: {
      leftLabel: "Estimasi Net",
      leftValue,
      rightLabel: "Aktual Cair",
      rightValue,
      unit: "rupiah",
      differenceLabel,
      status,
    } satisfies ResolvedComparisonData,
    error: null,
  };
}

function resolveFindingListSource(
  ws: WorkspaceData,
  sourceKey: string | null,
  componentId: string,
): SourceResolution {
  if (!sourceKey) {
    return { status: "error", data: null, error: "Sumber daftar temuan wajib diisi." };
  }

  if (sourceKey === "produk.rugi") {
    const est = ws.datasets.estimasi;
    if (!est) return { status: "empty", data: { items: [] }, error: null };
    const items: FindingItem[] = est.produkRugi.map((row, idx) => ({
      id: `finding_${componentId}_${idx}`,
      label: row.produk,
      category: row.statusMargin === "rugi" ? "Rugi" : "Margin tipis",
      severity: row.statusMargin === "rugi" ? "tinggi" : "sedang",
      detail: `Qty ${row.qtyTerjual} unit, margin ${row.marginPersen}%`,
      amount: row.labaEstimasi,
      unit: "rupiah",
    }));
    return { status: "ready", data: { items }, error: null };
  }

  if (sourceKey === "rekonsiliasi.temuan") {
    const rekon = ws.datasets.rekonsiliasi;
    if (!rekon) return { status: "empty", data: { items: [] }, error: null };
    const items: FindingItem[] = rekon.temuan.map((row, idx) => ({
      id: `finding_${componentId}_${idx}`,
      label: `${row.orderId} · ${row.produk}`,
      category: row.klasifikasi.replaceAll("_", " "),
      severity:
        row.klasifikasi === "potongan_lebih_besar"
          ? "tinggi"
          : row.klasifikasi === "dana_belum_cair"
            ? "sedang"
            : "info",
      detail: row.dugaanPenyebab,
      amount: row.selisih,
      unit: "rupiah",
    }));
    return { status: "ready", data: { items }, error: null };
  }

  if (sourceKey === "eksekutif.prioritas") {
    const exec = ws.datasets.ringkasanEksekutif;
    if (!exec) return { status: "empty", data: { items: [] }, error: null };
    const items: FindingItem[] = exec.prioritas.map((row, idx) => {
      const prio = row.prioritas.toLowerCase();
      return {
        id: `finding_${componentId}_${idx}`,
        label: row.kategori,
        category: row.prioritas,
        severity:
          prio.includes("tinggi") || prio === "1"
            ? "tinggi"
            : prio.includes("rendah")
              ? "rendah"
              : "sedang",
        detail: row.rekomendasi,
        amount: row.dampakEstimasi,
        unit: "rupiah",
      };
    });
    return { status: "ready", data: { items }, error: null };
  }

  return {
    status: "error",
    data: null,
    error: `Sumber daftar temuan "${sourceKey}" tidak dikenal.`,
  };
}

function resolveInsightSource(
  ws: WorkspaceData,
  sourceKey: string | null,
): SourceResolution {
  if (sourceKey !== "eksekutif.narasi") {
    return {
      status: "error",
      data: null,
      error: `Sumber insight "${sourceKey ?? "-"}" tidak dikenal.`,
    };
  }

  const exec = ws.datasets.ringkasanEksekutif;
  if (!exec) {
    return { status: "empty", data: null, error: null };
  }

  const { kpi, prioritas } = exec;
  const est = ws.datasets.estimasi;
  const tone: SemanticTone =
    kpi.skorKesehatan === "sehat"
      ? "positif"
      : kpi.skorKesehatan === "waspada"
        ? "waspada"
        : "bahaya";

  const rugiCount = est?.produkRugi.length ?? 0;
  const marginText = `${kpi.marginBersihPersen.toLocaleString("id-ID")}%`;
  const parts = [
    `Margin bersih estimasi ${marginText} dengan kondisi ${kpi.skorKesehatan}`,
  ];
  if (rugiCount > 0) {
    parts.push(`${rugiCount} produk rugi`);
  }
  if (kpi.danaTertahan > 0) {
    parts.push(`dana tertahan ${formatRupiahId(kpi.danaTertahan)}`);
  }
  const summary = `${parts.join(", ")}. Estimasi laba ${formatRupiahId(kpi.labaEstimasi)} dan laba pasti ${formatRupiahId(kpi.labaPasti)}.`;

  const evidenceParts = [`Ringkasan eksekutif v${exec.versi}`];
  if (est) {
    evidenceParts.push(`Dataset estimasi v${est.versi}`);
    evidenceParts.push(`${est.barisDiAnalisis} baris dianalisis`);
  }

  const highlights = prioritas.slice(0, 3).map((p) => `${p.kategori}: ${p.rekomendasi}`);

  return {
    status: "ready",
    data: {
      summary,
      tone,
      evidenceRef: evidenceParts.join(" · "),
      highlights,
    } satisfies ResolvedInsightData,
    error: null,
  };
}

function resolveProvenanceSource(
  ws: WorkspaceData,
  sourceKey: string | null,
  selfCheck: SelfCheckResult | null,
): SourceResolution {
  if (sourceKey !== "provenance.workspace") {
    return {
      status: "error",
      data: null,
      error: `Sumber provenance "${sourceKey ?? "-"}" tidak dikenal.`,
    };
  }

  const versions: string[] = [];
  if (ws.datasets.estimasi) versions.push(`estimasi v${ws.datasets.estimasi.versi}`);
  if (ws.datasets.rekonsiliasi) versions.push(`rekonsiliasi v${ws.datasets.rekonsiliasi.versi}`);
  if (ws.datasets.strategiHarga) versions.push(`strategi_harga v${ws.datasets.strategiHarga.versi}`);
  if (ws.datasets.ringkasanEksekutif) {
    versions.push(`ringkasan_eksekutif v${ws.datasets.ringkasanEksekutif.versi}`);
  }

  const activeDates = ws.salesRows
    .filter((r) => !r.excluded)
    .map((r) => r.tanggal)
    .sort((a, b) => a.localeCompare(b));
  const period =
    activeDates.length > 0
      ? activeDates[0] === activeDates[activeDates.length - 1]
        ? activeDates[0]
        : `${activeDates[0]} s.d. ${activeDates[activeDates.length - 1]}`
      : undefined;

  const data: ResolvedSourceDetailData = {
    files: ws.files.map((f) => ({
      name: f.nama,
      jenis: f.jenis,
      rowCount: f.rowCount,
      status: f.status,
    })),
    ...(period ? { period } : {}),
    datasetVersion: versions.length > 0 ? versions.join(" · ") : "belum ada dataset",
    formulaSummary: `Potongan referensi ${ws.feeRule.persenPotongan}% + biaya tetap ${formatRupiahId(ws.feeRule.biayaTetap)}`,
    selfCheck,
  };

  return { status: "ready", data, error: null };
}

function resolveInputFieldBase(
  props: Record<string, unknown>,
  inputValue: InputFieldValue | Record<string, unknown> | null,
): SourceResolution {
  const inputType =
    props.input_type === "number" ||
    props.input_type === "text" ||
    props.input_type === "select" ||
    props.input_type === "date" ||
    props.input_type === "checkbox" ||
    props.input_type === "file"
      ? props.input_type
      : "text";

  const unit: MetricUnit | null =
    inputType === "number" &&
    (props.unit === "rupiah" || props.unit === "persen" || props.unit === "angka")
      ? props.unit
      : null;

  const data: InputFieldData = {
    inputType,
    value: (inputValue ?? null) as InputFieldValue,
    unit,
    placeholder: typeof props.placeholder === "string" ? props.placeholder : null,
    min: typeof props.min === "number" ? props.min : null,
    max: typeof props.max === "number" ? props.max : null,
    step: typeof props.step === "number" ? props.step : null,
    options: Array.isArray(props.options) ? (props.options as string[]) : null,
    required: props.required === true,
    readOnly: false,
    linkedFrom: null,
  };
  return { status: "ready", data, error: null };
}

function resolveBaseComponent(
  ws: WorkspaceData,
  component: WorkspaceData["canvasComponents"][number],
  selfCheck: SelfCheckResult | null,
  boundDatasets?: Map<string, BoundDataset>,
): SourceResolution {
  if (!isCatalogComponent(component.componentType)) {
    return {
      status: "error",
      data: null,
      error: `Component type "${component.componentType}" is not registered.`,
    };
  }

  const type = component.componentType;
  if (type === "input_field") {
    return resolveInputFieldBase(component.props, component.inputValue);
  }

  if (component.datasetId && boundDatasets) {
    return resolveBoundWidget(
      {
        id: component.id,
        componentType: type,
        title: component.title,
        datasetId: component.datasetId,
        datasetVersion: component.datasetVersion ?? null,
        mapping: (component.mapping ?? {}) as WidgetDataMapping,
        props: component.props,
        inputValue: component.inputValue,
      },
      boundDatasets,
    );
  }

  switch (type) {
    case "metric_card":
      return resolveKartuSource(ws, component.sourceKey, component.props, component.title);
    case "table":
      return resolveTabelSource(ws, component.sourceKey, component.props);
    case "bar_chart":
      return resolveBarChartSource(ws, component.sourceKey);
    case "line_chart":
      return resolveLineChartSource(ws, component.sourceKey);
    case "comparison":
      return resolveComparisonSource(ws, component.sourceKey, component.props);
    case "finding_list":
      return resolveFindingListSource(ws, component.sourceKey, component.id);
    case "insight":
      return resolveInsightSource(ws, component.sourceKey);
    case "action_proposal": {
      const items = ws.pendingActions.map((a) => ({ ...a }));
      return {
        status: items.length > 0 ? "ready" : "empty",
        data: { items },
        error: null,
      };
    }
    case "source_detail":
      return resolveProvenanceSource(ws, component.sourceKey, selfCheck);
    case "kpi_scorecard":
      return { status: "empty", data: { items: [], unit: "angka" }, error: null };
    case "pivot_table":
      return { status: "empty", data: { columns: [], rows: [], unit: "angka" }, error: null };
    case "variance_bridge":
      return { status: "empty", data: { steps: [], unit: "rupiah" }, error: null };
  }
}

export function detectCyclePath(
  links: Array<{ sourceComponentId: string; targetComponentId: string }>,
  newSourceId: string,
  newTargetId: string,
): boolean {
  if (newSourceId === newTargetId) return true;
  const adj = new Map<string, string[]>();
  for (const link of links) {
    const list = adj.get(link.sourceComponentId) ?? [];
    list.push(link.targetComponentId);
    adj.set(link.sourceComponentId, list);
  }

  const visited = new Set<string>();
  const stack = [newTargetId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === newSourceId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const nexts = adj.get(current);
    if (nexts) {
      for (const nxt of nexts) {
        if (!visited.has(nxt)) stack.push(nxt);
      }
    }
  }
  return false;
}

export function resolveWorkspaceCanvas(
  ws: WorkspaceData,
  selfCheck: SelfCheckResult | null = null,
  boundDatasets?: Map<string, BoundDataset>,
): WorkspaceCanvasSnapshot {
  const sortedFrames = [...ws.canvases].sort((a, b) => {
    if (a.urutan !== b.urutan) return a.urutan - b.urutan;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const frameOrder = new Map<string, number>();
  const canvases: CanvasFrameDto[] = sortedFrames.map((f, idx) => {
    frameOrder.set(f.id, idx);
    return {
      id: f.id,
      nama: f.nama,
      deskripsi: f.deskripsi,
      urutan: f.urutan,
      x: f.x,
      y: f.y,
      created_at: f.createdAt,
      updated_at: f.updatedAt,
    };
  });

  const sortedComponents = [...ws.canvasComponents].sort((a, b) => {
    const fa = frameOrder.get(a.canvasId) ?? 0;
    const fb = frameOrder.get(b.canvasId) ?? 0;
    if (fa !== fb) return fa - fb;
    if (a.urutan !== b.urutan) return a.urutan - b.urutan;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const resolvedMap = new Map<string, ResolvedCanvasComponent>();
  const canvasByComponentId = new Map<string, string>();

  for (const comp of sortedComponents) {
    canvasByComponentId.set(comp.id, comp.canvasId);
    const base = resolveBaseComponent(ws, comp, selfCheck, boundDatasets);
    const type: WidgetComponentType = isCatalogComponent(comp.componentType)
      ? comp.componentType
      : "metric_card";
    resolvedMap.set(comp.id, {
      id: comp.id,
      canvas_id: comp.canvasId,
      component_type: type,
      title: comp.title,
      source_key: comp.sourceKey,
      dataset_id: comp.datasetId ?? null,
      dataset_version: comp.datasetVersion ?? null,
      mapping: comp.mapping ?? {},
      provenance: comp.provenance ?? {},
      props: comp.props,
      appearance: normalizeAppearance(comp.appearance),
      input_value: (comp.inputValue ?? null) as InputFieldValue,
      urutan: comp.urutan,
      ukuran: comp.ukuran,
      layout: layoutForSize(comp.ukuran),
      data: base.data,
      status: base.status,
      error: base.error,
      linked_from: null,
      read_only: false,
      created_at: comp.createdAt,
      updated_at: comp.updatedAt,
    });
  }

  const validLinks = ws.canvasLinks.filter(
    (l) => resolvedMap.has(l.sourceComponentId) && resolvedMap.has(l.targetComponentId),
  );
  // Only value links participate in reactive DAG propagation; record_field/dataset_feed are structural.
  const reactiveLinks = validLinks.filter((l) => (l.relationKind ?? "value") === "value");

  // Kahn topological sort ensures chained mirror input_field links propagate in one pass.
  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, typeof reactiveLinks>();
  const incomingByTarget = new Map<string, typeof reactiveLinks>();

  for (const id of resolvedMap.keys()) {
    inDegree.set(id, 0);
  }
  for (const link of reactiveLinks) {
    inDegree.set(link.targetComponentId, (inDegree.get(link.targetComponentId) ?? 0) + 1);
    const out = outgoing.get(link.sourceComponentId) ?? [];
    out.push(link);
    outgoing.set(link.sourceComponentId, out);
    const inc = incomingByTarget.get(link.targetComponentId) ?? [];
    inc.push(link);
    incomingByTarget.set(link.targetComponentId, inc);
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const processed = new Set<string>();
  const outputValueMap = new Map<string, InputFieldValue>();

  const readOutputValue = (comp: ResolvedCanvasComponent): InputFieldValue => {
    if (comp.component_type === "input_field") {
      const data = comp.data as InputFieldData | null;
      return data ? data.value : comp.input_value;
    }
    return null;
  };

  while (queue.length > 0) {
    const id = queue.shift()!;
    processed.add(id);
    const comp = resolvedMap.get(id)!;

    const incoming = incomingByTarget.get(id) ?? [];
    if (incoming.length > 0) {
      applyIncomingLinks(comp, incoming, outputValueMap);
    }

    outputValueMap.set(id, readOutputValue(comp));

    const outs = outgoing.get(id) ?? [];
    for (const edge of outs) {
      const nextDeg = (inDegree.get(edge.targetComponentId) ?? 1) - 1;
      inDegree.set(edge.targetComponentId, nextDeg);
      if (nextDeg === 0) queue.push(edge.targetComponentId);
    }
  }

  if (processed.size < resolvedMap.size) {
    for (const [id, comp] of resolvedMap.entries()) {
      if (!processed.has(id)) {
        comp.status = "error";
        comp.error = "Siklus link terdeteksi";
      }
    }
  }

  const links: CanvasLinkDto[] = validLinks.map((l) => ({
    id: l.id,
    source_component_id: l.sourceComponentId,
    source_port: l.sourcePort,
    target_component_id: l.targetComponentId,
    target_port: l.targetPort,
    relation_kind: l.relationKind ?? "value",
    config: l.config ?? {},
    source_canvas_id: canvasByComponentId.get(l.sourceComponentId) ?? "",
    target_canvas_id: canvasByComponentId.get(l.targetComponentId) ?? "",
    created_at: l.createdAt,
  }));

  return {
    canvases,
    components: sortedComponents.map((c) => resolvedMap.get(c.id)!),
    links,
  };
}

function applyIncomingLinks(
  target: ResolvedCanvasComponent,
  incoming: WorkspaceData["canvasLinks"],
  outputValueMap: Map<string, InputFieldValue>,
): void {
  const firstLink = incoming[0];
  target.linked_from = {
    link_id: firstLink.id,
    component_id: firstLink.sourceComponentId,
    port: firstLink.sourcePort,
  };

  if (target.component_type === "input_field" && firstLink.targetPort === "value") {
    const propagated = outputValueMap.get(firstLink.sourceComponentId) ?? null;
    const baseData = (target.data ?? {}) as InputFieldData;
    target.read_only = true;
    target.data = {
      ...baseData,
      value: propagated,
      readOnly: true,
      linkedFrom: {
        linkId: firstLink.id,
        componentId: firstLink.sourceComponentId,
        port: firstLink.sourcePort,
      },
    } satisfies InputFieldData;
    target.status = "ready";
    target.error = null;
    return;
  }

  if (target.component_type === "metric_card" && firstLink.targetPort === "value") {
    const propagated = outputValueMap.get(firstLink.sourceComponentId) ?? null;
    const baseData = (target.data ?? null) as Partial<KartuData> | null;
    const fallbackUnit: MetricUnit =
      target.props.unit === "rupiah" ||
      target.props.unit === "persen" ||
      target.props.unit === "angka"
        ? target.props.unit
        : "angka";
    const satuan: MetricUnit = baseData?.satuan ?? fallbackUnit;
    const label = baseData?.label ?? target.title;

    if (typeof propagated !== "number" || !Number.isFinite(propagated)) {
      target.data = {
        ...(baseData ?? {}),
        nilai: null,
        label,
        satuan,
        nilaiDariLink: true,
      } satisfies ResolvedMetricCardData;
      target.status = "empty";
      target.error = null;
      return;
    }

    target.data = {
      ...(baseData ?? {}),
      nilai: propagated,
      label,
      satuan,
      nilaiDariLink: true,
    } satisfies ResolvedMetricCardData;
    target.status = "ready";
    target.error = null;
    return;
  }

  if (target.component_type === "comparison") {
    const baseData = (target.data ?? {
      leftLabel: "Nilai Kiri",
      leftValue: null,
      rightLabel: "Nilai Kanan",
      rightValue: null,
      unit:
        target.props.unit === "rupiah" ||
        target.props.unit === "persen" ||
        target.props.unit === "angka"
          ? target.props.unit
          : "rupiah",
    }) as ResolvedComparisonData;

    const updated: ResolvedComparisonData = { ...baseData };
    for (const edge of incoming) {
      const val = outputValueMap.get(edge.sourceComponentId) ?? null;
      const numeric = typeof val === "number" && Number.isFinite(val) ? val : null;
      if (edge.targetPort === "left_value") updated.leftValue = numeric;
      if (edge.targetPort === "right_value") updated.rightValue = numeric;
    }

    if (updated.leftValue === null || updated.rightValue === null) {
      delete updated.differenceLabel;
      delete updated.status;
      target.data = updated;
      target.status = "empty";
      target.error = null;
      return;
    }

    const meta = buildComparisonMeta(updated.leftValue, updated.rightValue, updated.unit);
    updated.differenceLabel = meta.differenceLabel;
    updated.status = meta.status;
    target.data = updated;
    target.status = "ready";
    target.error = null;
  }
}

export const TEMPLATE_CATALOG: TemplateMeta[] = [
  {
    key: "executive_summary",
    backendId: "ringkasan_eksekutif",
    label: "Ringkasan bisnis",
    description:
      "Gambaran menyeluruh kesehatan bisnis: omzet, laba estimasi, laba pasti, dana tertahan, dan prioritas tindakan.",
    priority: "P0",
  },
  {
    key: "profit_analysis",
    backendId: "estimasi_laba",
    label: "Analisis profit",
    description:
      "Membedah omzet, total HPP, potongan, laba bersih, serta margin setiap SKU.",
    priority: "P0",
  },
  {
    key: "reconciliation",
    backendId: "rekonsiliasi_income",
    label: "Rekonsiliasi dana",
    description:
      "Mencocokkan estimasi pesanan dengan pencairan dana aktual dan melacak selisih potongan.",
    priority: "P0",
  },
  {
    key: "pricing_strategy",
    backendId: "strategi_harga",
    label: "Strategi harga",
    description:
      "Menghitung harga impas (BEP), margin aktual, dan rekomendasi penyesuaian harga jual.",
    priority: "P1",
  },
  {
    key: "sales_performance",
    label: "Performa penjualan",
    description:
      "Memantau tren penjualan, rata-rata nilai order, produk terlaris, dan pola penjualan.",
    priority: "P1",
  },
];

export function backendTemplateToKey(
  templateId?: AnalysisTemplateId | null,
): TemplateKey {
  switch (templateId) {
    case "estimasi_laba":
      return "profit_analysis";
    case "rekonsiliasi_income":
      return "reconciliation";
    case "strategi_harga":
      return "pricing_strategy";
    case "ringkasan_eksekutif":
    default:
      return "executive_summary";
  }
}

export function templateKeyToBackendId(
  key: TemplateKey,
): AnalysisTemplateId | null {
  switch (key) {
    case "executive_summary":
      return "ringkasan_eksekutif";
    case "profit_analysis":
      return "estimasi_laba";
    case "reconciliation":
      return "rekonsiliasi_income";
    case "pricing_strategy":
      return "strategi_harga";
    case "sales_performance":
      return null;
  }
}

function componentToLegacyWidgetNode(
  comp: ResolvedCanvasComponent,
  options?: {
    onDecide?: ActionDecisionHandler;
    busyActionId?: string | null;
  },
): CanvasWidgetNode {
  const base: Omit<CanvasWidgetNode, "props"> = {
    id: comp.id,
    kind: "widget",
    component_type: comp.component_type,
    title: comp.title,
    source: comp.source_key ?? undefined,
    layout: comp.layout,
    error: comp.error,
  };

  if (comp.component_type === "metric_card") {
    const d = (comp.data ?? {}) as Partial<ResolvedMetricCardData>;
    const props: MetricCardProps = {
      title: comp.title,
      value: typeof d.nilai === "number" ? d.nilai : 0,
      unit: d.satuan ?? "angka",
      subtitle: d.label,
      status: d.status?.tone ?? "netral",
      statusLabel: d.status?.label,
      subMetrics: d.subMetrics?.map((s) => ({
        label: s.label,
        value: s.nilai,
        unit: s.satuan,
      })),
    };
    return { ...base, props };
  }

  if (comp.component_type === "table") {
    const d = (comp.data ?? { kolom: [], baris: [] }) as TabelData;
    const props: DataTableProps = {
      title: comp.title,
      columns: d.kolom,
      rows: d.baris,
      maxRows: typeof comp.props.maxRows === "number" ? comp.props.maxRows : 8,
    };
    return { ...base, props };
  }

  if (comp.component_type === "bar_chart") {
    const d = (comp.data ?? { kategori: [], seri: [], satuan: "rupiah" }) as GrafikBatangData;
    const mode =
      comp.props.mode === "grouped" ||
      comp.props.mode === "stacked" ||
      comp.props.mode === "horizontal"
        ? comp.props.mode
        : undefined;
    const props: BarChartWidgetProps = {
      title: comp.title,
      categories: d.kategori,
      series: d.seri.map((s) => ({ name: s.nama, values: s.nilai })),
      unit: d.satuan,
      ...(mode ? { mode } : {}),
      ...(typeof comp.props.showLegend === "boolean"
        ? { showLegend: comp.props.showLegend }
        : {}),
    };
    return { ...base, props };
  }

  if (comp.component_type === "line_chart") {
    const d = (comp.data ?? { labels: [], series: [], unit: "rupiah" }) as ResolvedLineChartData;
    const props: LineChartWidgetProps = {
      title: comp.title,
      labels: d.labels,
      series: d.series,
      unit: d.unit,
      ...(typeof comp.props.area === "boolean" ? { area: comp.props.area } : {}),
      ...(typeof comp.props.targetSeries === "string"
        ? { targetSeries: comp.props.targetSeries }
        : {}),
      ...(typeof comp.props.forecastStartIndex === "number"
        ? { forecastStartIndex: comp.props.forecastStartIndex }
        : {}),
      ...(typeof comp.props.showLegend === "boolean"
        ? { showLegend: comp.props.showLegend }
        : {}),
    };
    return { ...base, props };
  }

  if (comp.component_type === "comparison") {
    const d = (comp.data ?? {
      leftLabel: "Kiri",
      leftValue: 0,
      rightLabel: "Kanan",
      rightValue: 0,
      unit: "rupiah",
    }) as ResolvedComparisonData;
    const props: ComparisonWidgetProps = {
      title: comp.title,
      leftLabel: d.leftLabel,
      leftValue: d.leftValue ?? 0,
      rightLabel: d.rightLabel,
      rightValue: d.rightValue ?? 0,
      unit: d.unit,
      differenceLabel: d.differenceLabel,
      status: d.status,
    };
    return { ...base, props };
  }

  if (comp.component_type === "finding_list") {
    const d = (comp.data ?? { items: [] }) as { items: FindingItem[] };
    const props: FindingListWidgetProps = {
      title: comp.title,
      items: d.items,
    };
    return { ...base, props };
  }

  if (comp.component_type === "insight") {
    const d = (comp.data ?? { summary: "", tone: "netral", evidenceRef: "", highlights: [] }) as ResolvedInsightData;
    const props: InsightCardProps = {
      title: comp.title,
      summary: d.summary,
      tone: d.tone,
      evidenceRef: d.evidenceRef,
      highlights: d.highlights,
    };
    return { ...base, props };
  }

  if (comp.component_type === "action_proposal") {
    const d = (comp.data ?? { items: [] }) as { items: WorkspaceSnapshotData["pendingActions"] };
    return {
      ...base,
      props: {
        title: comp.title,
        items: d.items,
        onDecide: options?.onDecide,
        busyActionId: options?.busyActionId ?? null,
      },
    };
  }

  if (comp.component_type === "source_detail") {
    const d = (comp.data ?? {
      files: [],
      datasetVersion: "-",
      formulaSummary: "-",
      selfCheck: null,
    }) as ResolvedSourceDetailData;
    const props: SourceDetailWidgetProps = {
      title: comp.title,
      files: d.files,
      period: d.period,
      datasetVersion: d.datasetVersion,
      formulaSummary: d.formulaSummary,
      selfCheck: d.selfCheck,
    };
    return { ...base, props };
  }

  if (comp.component_type === "kpi_scorecard") {
    const d = (comp.data ?? { items: [], unit: "angka" }) as {
      items: KpiScorecardWidgetProps["items"];
      unit?: MetricUnit;
    };
    const props: KpiScorecardWidgetProps = {
      title: comp.title,
      items: d.items,
      unit: d.unit ?? "angka",
    };
    return { ...base, props };
  }

  if (comp.component_type === "pivot_table") {
    const d = (comp.data ?? {
      columns: [],
      rows: [],
      unit: "angka",
    }) as Omit<PivotTableWidgetProps, "title">;
    const props: PivotTableWidgetProps = {
      title: comp.title,
      rowLabel: d.rowLabel,
      columns: d.columns,
      rows: d.rows,
      unit: d.unit ?? "angka",
      showTotals: d.showTotals,
    };
    return { ...base, props };
  }

  if (comp.component_type === "variance_bridge") {
    const d = (comp.data ?? { steps: [], unit: "rupiah" }) as {
      steps: VarianceBridgeWidgetProps["steps"];
      unit?: MetricUnit;
    };
    const props: VarianceBridgeWidgetProps = {
      title: comp.title,
      steps: d.steps,
      unit: d.unit ?? "rupiah",
    };
    return { ...base, props };
  }

  return {
    ...base,
    props: {
      title: comp.title,
      data: comp.data as InputFieldData | undefined,
    },
  };
}

export type ResolvedWidgetRenderOptions = {
  onDecide?: ActionDecisionHandler;
  busyActionId?: string | null;
  onSaveValue?: (
    componentId: string,
    value: InputFieldValue,
  ) => Promise<{ ok: boolean; error?: string }>;
  onUploadFile?: (
    file: File,
  ) => Promise<
    | { ok: true; ref: { file_id: string; filename: string; mime_type?: string; size_bytes?: number } }
    | { ok: false; error: string }
  >;
  disabled?: boolean;
};

export function resolvedComponentToWidgetProps(
  comp: ResolvedCanvasComponent,
  options?: ResolvedWidgetRenderOptions,
): Record<string, unknown> {
  if (comp.component_type === "input_field") {
    return {
      componentId: comp.id,
      title: comp.title,
      data: comp.data as InputFieldData | undefined,
      onSaveValue: options?.onSaveValue,
      onUploadFile: options?.onUploadFile,
      disabled: options?.disabled ?? false,
    };
  }
  return componentToLegacyWidgetNode(comp, options).props;
}

// Adapter keeps legacy CanvasRenderer/WorkspaceContext compiling until P5 multi-frame UI replaces it.
export function resolveSnapshotToCanvasTree(
  snapshot: WorkspaceSnapshotData,
  options?: {
    onDecide?: ActionDecisionHandler;
    busyActionId?: string | null;
  },
): CanvasTree {
  const sections = snapshot.canvases.map((frame) => {
    const frameComponents = snapshot.components.filter((c) => c.canvas_id === frame.id);
    return {
      id: frame.id,
      kind: "section" as const,
      title: frame.nama,
      description: frame.deskripsi ?? undefined,
      collapsible: true,
      defaultCollapsed: false,
      children: frameComponents.map((c) => componentToLegacyWidgetNode(c, options)),
    };
  });

  if (sections.length === 0) {
    const sourceProps: SourceDetailWidgetProps = {
      title: "Sumber data & verifikasi sistem",
      subtitle: `Workspace ${snapshot.workspaceId} · Kanal ${snapshot.feeRule.kanal}`,
      files: snapshot.files.map((f) => ({
        name: f.nama,
        jenis: f.jenis,
        rowCount: f.rowCount,
        status: f.status,
      })),
      formulaSummary: `Potongan referensi ${snapshot.feeRule.persenPotongan}% + biaya tetap ${formatRupiahId(snapshot.feeRule.biayaTetap)}`,
      selfCheck: snapshot.selfCheck,
    };
    sections.push({
      id: "sec_provenance",
      kind: "section" as const,
      title: "Sumber data & pemeriksaan",
      description: "Belum ada frame kanvas dibuat di workspace ini.",
      collapsible: true,
      defaultCollapsed: false,
      children: [
        {
          id: "w_source_detail",
          kind: "widget",
          component_type: "source_detail",
          title: sourceProps.title,
          props: sourceProps,
          layout: layoutForSize("penuh"),
        },
      ],
    });
  }

  return {
    id: `canvas_${snapshot.workspaceId}`,
    title: "Kanvas Athena",
    templateKey: "executive_summary",
    sections,
  };
}

export function createFallbackDemoSnapshot(
  templateKey: TemplateKey = "executive_summary",
  workspaceId = "default",
): WorkspaceSnapshotData {
  void templateKey;
  const now = new Date().toISOString();
  const frameId = "demo-frame-1";
  const pendingActions: WorkspaceSnapshotData["pendingActions"] = [
    {
      id: "demo-act-1",
      jenis: "usulkan_harga_baru",
      target: "Topi Polos",
      parameter: { harga_baru: 89000 },
      alasan: "Margin saat ini negatif setelah potongan marketplace 11,5%.",
      bukti: { harga_lama: 75000, harga_impas: 81500 },
      preview: "Ubah harga jual Topi Polos menjadi Rp89.000",
      status: "diusulkan",
      createdAt: "Mode demo",
    },
  ];

  return {
    workspaceId,
    canvases: [
      {
        id: frameId,
        nama: "Ringkasan bisnis (demo)",
        deskripsi: "Snapshot demo lokal",
        urutan: 0,
        created_at: now,
        updated_at: now,
      },
    ],
    components: [
      {
        id: "demo-comp-kpi",
        canvas_id: frameId,
        component_type: "metric_card",
        title: "Kesehatan laba & omzet",
        source_key: "eksekutif.kpi",
        props: {},
        input_value: null,
        urutan: 0,
        ukuran: "setengah",
        layout: layoutForSize("setengah"),
        data: {
          nilai: 2650000,
          label: "Estimasi laba keseluruhan (demo)",
          satuan: "rupiah",
          status: { label: "Kondisi waspada", tone: "waspada" },
          subMetrics: [
            { label: "Total omzet", nilai: 12400000, satuan: "rupiah" },
            { label: "Laba pasti", nilai: 1980000, satuan: "rupiah" },
          ],
        },
        status: "ready",
        error: null,
        linked_from: null,
        read_only: false,
        created_at: now,
        updated_at: now,
      },
      {
        id: "demo-comp-action",
        canvas_id: frameId,
        component_type: "action_proposal",
        title: "Usulan tindakan",
        source_key: "usulan.daftar",
        props: {},
        input_value: null,
        urutan: 1,
        ukuran: "setengah",
        layout: layoutForSize("setengah"),
        data: { items: pendingActions },
        status: "ready",
        error: null,
        linked_from: null,
        read_only: false,
        created_at: now,
        updated_at: now,
      },
    ],
    links: [],
    forms: [],
    feeRule: {
      kanal: "Marketplace demo",
      persenPotongan: 10,
      biayaTetap: 1500,
      updatedAt: "Mode demo",
    },
    files: [],
    pendingActions,
    auditLogs: [],
    selfCheck: {
      jenis: "estimasi",
      lulus: true,
      pemeriksaan: [
        {
          kode: "SC_DEMO_01",
          nama: "Konservasi baris & total",
          lulus: true,
          detail: "Snapshot demo lokal aktif (tanpa login/database).",
        },
      ],
    },
  };
}

export function getSalesPerformanceSyntheticTree(): CanvasTree {
  return {
    id: "canvas_synthetic_sales_performance",
    title: "Performa penjualan",
    templateKey: "sales_performance",
    sections: [
      {
        id: "sec_sales_kpi",
        kind: "section",
        sectionKey: "estimasi",
        title: "Ringkasan penjualan",
        description: "Data pratinjau performa penjualan lintas produk.",
        collapsible: true,
        children: [],
      },
    ],
  };
}

export function getComponentManifestSummary(type: WidgetComponentType) {
  return COMPONENT_CATALOG[type];
}
