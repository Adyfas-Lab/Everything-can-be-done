import type {
  AnalysisTemplateId,
  CanvasSection,
  ResolvedCanvasWidget,
} from "@/lib/analysis/types";
import type {
  ActionDecisionHandler,
  BarChartWidgetProps,
  CanvasGroupNode,
  CanvasSectionNode,
  CanvasTree,
  CanvasWidgetNode,
  ComparisonWidgetProps,
  DataTableProps,
  FindingItem,
  FindingListWidgetProps,
  MetricCardProps,
  SourceDetailWidgetProps,
  TemplateKey,
  TemplateMeta,
  WorkspaceSnapshotData,
} from "./schemas";

export const TEMPLATE_CATALOG: TemplateMeta[] = [
  {
    key: "executive_summary",
    backendId: "ringkasan_eksekutif",
    label: "Ringkasan Bisnis",
    description:
      "Gambaran menyeluruh kesehatan bisnis: omzet, laba estimasi, laba pasti, dana tertahan, dan prioritas tindakan.",
    priority: "P0",
  },
  {
    key: "profit_analysis",
    backendId: "estimasi_laba",
    label: "Analisis Profit",
    description:
      "Membedah omzet, total HPP, potongan, laba bersih, serta margin setiap SKU.",
    priority: "P0",
  },
  {
    key: "reconciliation",
    backendId: "rekonsiliasi_income",
    label: "Rekonsiliasi Dana",
    description:
      "Mencocokkan estimasi pesanan dengan pencairan dana aktual dan melacak selisih potongan.",
    priority: "P0",
  },
  {
    key: "pricing_strategy",
    backendId: "strategi_harga",
    label: "Strategi Harga",
    description:
      "Menghitung harga impas (BEP), margin aktual, dan rekomendasi penyesuaian harga jual.",
    priority: "P1",
  },
  {
    key: "sales_performance",
    label: "Performa Penjualan",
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

const SECTION_META: Record<
  CanvasSection,
  { title: string; description: string }
> = {
  estimasi: {
    title: "Estimasi & Ringkasan Kinerja",
    description: "Metrik estimasi berdasarkan data penjualan dan HPP terdaftar.",
  },
  sudah_pasti: {
    title: "Sudah Pasti & Rekonsiliasi",
    description: "Realisasi dana cair dan pencocokan antar-pesanan.",
  },
  perlu_ditindak: {
    title: "Perlu Ditindaklanjuti",
    description: "Temuan masalah, prioritas perbaikan, dan usulan keputusan user.",
  },
};

function convertBackendWidgetToNodes(
  widget: ResolvedCanvasWidget,
  options?: {
    onDecide?: ActionDecisionHandler;
    busyActionId?: string | null;
  },
): CanvasWidgetNode[] {
  if (widget.type === "kartu") {
    const props: MetricCardProps = {
      title: widget.judul,
      value: widget.data.nilai,
      unit: widget.data.satuan,
      subtitle: widget.data.label,
      status: widget.data.status?.tone ?? "netral",
      statusLabel: widget.data.status?.label,
      subMetrics: widget.data.subMetrics?.map((s) => ({
        label: s.label,
        value: s.nilai,
        unit: s.satuan,
      })),
    };

    const nodes: CanvasWidgetNode[] = [
      {
        id: widget.id,
        kind: "widget",
        component_type: "metric_card",
        title: widget.judul,
        source: widget.sumber,
        props,
        layout: {
          desktop: { columnSpan: 6, rowSpan: 1 },
          tablet: { columnSpan: 8, rowSpan: 1 },
          mobile: { columnSpan: 1, rowSpan: 1 },
        },
      },
    ];

    // If this is reconciliation KPI, add a ComparisonWidget beside it for Estimasi vs Aktual
    if (
      widget.sumber === "rekonsiliasi.selisih_total" &&
      widget.data.subMetrics &&
      widget.data.subMetrics.length >= 2
    ) {
      const aktual = widget.data.subMetrics.find((m) =>
        m.label.toLowerCase().includes("aktual"),
      );
      const selisih = widget.data.subMetrics.find((m) =>
        m.label.toLowerCase().includes("selisih"),
      );
      if (aktual && selisih) {
        const estimasiVal = aktual.nilai - selisih.nilai;
        const compProps: ComparisonWidgetProps = {
          title: "Estimasi Net vs Aktual Cair",
          subtitle: "Perbandingan dana bersih yang seharusnya cair dan dana aktual",
          leftLabel: "Estimasi Net",
          leftValue: estimasiVal,
          rightLabel: "Aktual Cair",
          rightValue: aktual.nilai,
          unit: "rupiah",
          differenceLabel:
            selisih.nilai < 0
              ? `Potongan aktual lebih besar`
              : `Sesuai proyeksi estimasi`,
          status: selisih.nilai < 0 ? "bahaya" : "positif",
        };
        nodes.push({
          id: `${widget.id}_cmp`,
          kind: "widget",
          component_type: "comparison",
          title: compProps.title,
          source: widget.sumber,
          props: compProps,
          layout: {
            desktop: { columnSpan: 6, rowSpan: 1 },
            tablet: { columnSpan: 8, rowSpan: 1 },
            mobile: { columnSpan: 1, rowSpan: 1 },
          },
        });
      }
    }

    return nodes;
  }

  if (widget.type === "grafik_batang") {
    const props: BarChartWidgetProps = {
      title: widget.judul,
      categories: widget.data.kategori,
      series: widget.data.seri.map((s) => ({
        name: s.nama,
        values: s.nilai,
      })),
      unit: widget.data.satuan,
    };

    return [
      {
        id: widget.id,
        kind: "widget",
        component_type: "bar_chart",
        title: widget.judul,
        source: widget.sumber,
        props,
        layout: {
          desktop: { columnSpan: 6, rowSpan: 1 },
          tablet: { columnSpan: 8, rowSpan: 1 },
          mobile: { columnSpan: 1, rowSpan: 1 },
        },
      },
    ];
  }

  if (widget.type === "tabel") {
    // Convert finding-oriented tables into FindingListWidget alongside or when appropriate
    if (
      widget.sumber === "produk.rugi" ||
      widget.sumber === "rekonsiliasi.temuan" ||
      widget.sumber === "eksekutif.prioritas"
    ) {
      const items: FindingItem[] = widget.data.baris.map((row, idx) => {
        if (widget.sumber === "eksekutif.prioritas") {
          const prio = String(row.prioritas ?? "sedang").toLowerCase();
          return {
            id: `finding_${widget.id}_${idx}`,
            label: String(row.kategori ?? "Prioritas Bisnis"),
            category: String(row.prioritas ?? "PRIORITAS"),
            severity:
              prio.includes("tinggi") || prio === "1"
                ? "tinggi"
                : prio.includes("rendah")
                  ? "rendah"
                  : "sedang",
            detail: String(row.rekomendasi ?? "-"),
            amount:
              typeof row.dampakEstimasi === "number"
                ? row.dampakEstimasi
                : undefined,
            unit: "rupiah",
          };
        }

        if (widget.sumber === "rekonsiliasi.temuan") {
          const klasifikasi = String(row.klasifikasi ?? "perlu_ditinjau");
          return {
            id: `finding_${widget.id}_${idx}`,
            label: `${String(row.orderId ?? "-")} · ${String(row.produk ?? "-")}`,
            category: klasifikasi.replaceAll("_", " "),
            severity:
              klasifikasi === "potongan_lebih_besar"
                ? "tinggi"
                : klasifikasi === "dana_belum_cair"
                  ? "sedang"
                  : "info",
            detail: String(row.dugaanPenyebab ?? "Perlu verifikasi manual"),
            amount: typeof row.selisih === "number" ? row.selisih : undefined,
            unit: "rupiah",
          };
        }

        // produk.rugi
        const statusMargin = String(row.statusMargin ?? "tipis");
        return {
          id: `finding_${widget.id}_${idx}`,
          label: String(row.produk ?? "Produk"),
          category: statusMargin === "rugi" ? "Rugi" : "Margin Tipis",
          severity: statusMargin === "rugi" ? "tinggi" : "sedang",
          detail: `Qty ${String(row.qtyTerjual ?? 0)} unit, margin ${String(row.marginPersen ?? 0)}%`,
          amount:
            typeof row.labaEstimasi === "number" ? row.labaEstimasi : undefined,
          unit: "rupiah",
        };
      });

      const findingProps: FindingListWidgetProps = {
        title: widget.judul,
        subtitle: `${items.length} temuan terdeteksi`,
        items,
      };

      return [
        {
          id: widget.id,
          kind: "widget",
          component_type: "finding_list",
          title: widget.judul,
          source: widget.sumber,
          props: findingProps,
          layout: {
            desktop: { columnSpan: 6, rowSpan: 1 },
            tablet: { columnSpan: 8, rowSpan: 1 },
            mobile: { columnSpan: 1, rowSpan: 1 },
          },
        },
      ];
    }

    const tableProps: DataTableProps = {
      title: widget.judul,
      columns: widget.data.kolom,
      rows: widget.data.baris,
      maxRows: 8,
    };

    return [
      {
        id: widget.id,
        kind: "widget",
        component_type: "table",
        title: widget.judul,
        source: widget.sumber,
        props: tableProps,
        layout: {
          desktop: { columnSpan: 12, rowSpan: 1 },
          tablet: { columnSpan: 8, rowSpan: 1 },
          mobile: { columnSpan: 1, rowSpan: 1 },
        },
      },
    ];
  }

  // widget.type === "usulan"
  return [
    {
      id: widget.id,
      kind: "widget",
      component_type: "action_proposal",
      title: widget.judul,
      source: widget.sumber,
      props: {
        title: widget.judul,
        items: widget.data.items,
        onDecide: options?.onDecide,
        busyActionId: options?.busyActionId ?? null,
      },
      layout: {
        desktop: { columnSpan: 6, rowSpan: 1 },
        tablet: { columnSpan: 8, rowSpan: 1 },
        mobile: { columnSpan: 1, rowSpan: 1 },
      },
    },
  ];
}

export function resolveSnapshotToCanvasTree(
  snapshot: WorkspaceSnapshotData,
  options?: {
    onDecide?: ActionDecisionHandler;
    busyActionId?: string | null;
  },
): CanvasTree {
  const templateKey = backendTemplateToKey(snapshot.activeTemplateId);
  const templateMeta =
    TEMPLATE_CATALOG.find((t) => t.key === templateKey) ?? TEMPLATE_CATALOG[0];

  const sectionOrder: CanvasSection[] = [
    "estimasi",
    "sudah_pasti",
    "perlu_ditindak",
  ];

  const sections: CanvasSectionNode[] = [];

  for (const secKey of sectionOrder) {
    const rawWidgets = snapshot.canvas.filter((w) => w.section === secKey);
    if (rawWidgets.length === 0) continue;

    const childWidgets: CanvasWidgetNode[] = rawWidgets.flatMap((w) =>
      convertBackendWidgetToNodes(w, options),
    );

    const meta = SECTION_META[secKey];
    const kpiWidgets = childWidgets.filter(
      (w) =>
        w.component_type === "metric_card" ||
        w.component_type === "comparison",
    );
    const otherWidgets = childWidgets.filter(
      (w) =>
        w.component_type !== "metric_card" &&
        w.component_type !== "comparison",
    );

    const sectionChildren: Array<CanvasGroupNode | CanvasWidgetNode> = [];
    if (kpiWidgets.length > 0 && otherWidgets.length > 0) {
      sectionChildren.push({
        id: `grp_${secKey}_kpi`,
        kind: "group",
        title: "Ringkasan Angka Kunci",
        children: kpiWidgets,
      });
      sectionChildren.push(...otherWidgets);
    } else {
      sectionChildren.push(...childWidgets);
    }

    sections.push({
      id: `sec_${secKey}`,
      kind: "section",
      sectionKey: secKey,
      title: meta.title,
      description: meta.description,
      collapsible: true,
      defaultCollapsed: false,
      children: sectionChildren,
    });
  }

  // Provenance / SourceDetail section
  const sourceProps: SourceDetailWidgetProps = {
    title: "Sumber Data & Verifikasi Sistem",
    subtitle: `Workspace ${snapshot.workspaceId} · Kanal ${snapshot.feeRule.kanal}`,
    files: snapshot.files.map((f) => ({
      name: f.nama,
      jenis: f.jenis,
      rowCount: f.rowCount,
      status: f.status,
    })),
    datasetVersion: snapshot.activeTemplateId,
    formulaSummary: `Potongan referensi ${snapshot.feeRule.persenPotongan}% + biaya tetap Rp${snapshot.feeRule.biayaTetap.toLocaleString("id-ID")}`,
    selfCheck: snapshot.selfCheck,
  };

  sections.push({
    id: "sec_provenance",
    kind: "section",
    title: "Provenance & Self-Check",
    description:
      "Jejak dataset, definisi perhitungan deterministik, dan status verifikasi.",
    collapsible: true,
    defaultCollapsed: false,
    children: [
      {
        id: "w_source_detail",
        kind: "widget",
        component_type: "source_detail",
        title: sourceProps.title,
        props: sourceProps,
        layout: {
          desktop: { columnSpan: 12, rowSpan: 1 },
          tablet: { columnSpan: 8, rowSpan: 1 },
          mobile: { columnSpan: 1, rowSpan: 1 },
        },
      },
    ],
  });

  return {
    id: `canvas_${snapshot.workspaceId}_${templateKey}`,
    title: templateMeta.label,
    templateKey,
    sections,
  };
}

export function getSalesPerformanceSyntheticTree(): CanvasTree {
  return {
    id: "canvas_synthetic_sales_performance",
    title: "Performa Penjualan",
    templateKey: "sales_performance",
    sections: [
      {
        id: "sec_sales_kpi",
        kind: "section",
        sectionKey: "estimasi",
        title: "Ringkasan Penjualan",
        description: "Data pratinjau performa penjualan lintas produk.",
        collapsible: true,
        children: [
          {
            id: "grp_sales_metrics",
            kind: "group",
            title: "Metrik Utama Penjualan",
            children: [
              {
                id: "w_sp_total",
                kind: "widget",
                component_type: "metric_card",
                props: {
                  title: "Total Penjualan",
                  value: 14850000,
                  unit: "rupiah",
                  subtitle: "Akumulasi periode demo",
                  status: "positif",
                  statusLabel: "Tumbuh +12,4%",
                },
                layout: {
                  desktop: { columnSpan: 6, rowSpan: 1 },
                  tablet: { columnSpan: 4, rowSpan: 1 },
                  mobile: { columnSpan: 1, rowSpan: 1 },
                },
              },
              {
                id: "w_sp_aov",
                kind: "widget",
                component_type: "metric_card",
                props: {
                  title: "Average Order Value",
                  value: 165000,
                  unit: "rupiah",
                  subtitle: "90 total pesanan",
                  status: "netral",
                  statusLabel: "Stabil",
                },
                layout: {
                  desktop: { columnSpan: 6, rowSpan: 1 },
                  tablet: { columnSpan: 4, rowSpan: 1 },
                  mobile: { columnSpan: 1, rowSpan: 1 },
                },
              },
            ],
          },
          {
            id: "w_sp_trend",
            kind: "widget",
            component_type: "line_chart",
            props: {
              title: "Tren Penjualan Harian",
              subtitle: "7 hari terakhir (data sintetis)",
              labels: ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"],
              series: [
                {
                  name: "Omzet Harian",
                  values: [
                    1750000, 1920000, 1680000, 2240000, 2410000, 2650000,
                    2200000,
                  ],
                },
              ],
              unit: "rupiah",
            },
            layout: {
              desktop: { columnSpan: 6, rowSpan: 1 },
              tablet: { columnSpan: 8, rowSpan: 1 },
              mobile: { columnSpan: 1, rowSpan: 1 },
            },
          },
          {
            id: "w_sp_top_products",
            kind: "widget",
            component_type: "bar_chart",
            props: {
              title: "Produk Terlaris",
              subtitle: "Berdasarkan omzet kotor",
              categories: ["Kemeja Linen", "Sepatu Kanvas", "Topi Polos", "Tas Selempang"],
              series: [
                {
                  name: "Omzet",
                  values: [5400000, 4200000, 2950000, 2300000],
                },
              ],
              unit: "rupiah",
            },
            layout: {
              desktop: { columnSpan: 6, rowSpan: 1 },
              tablet: { columnSpan: 8, rowSpan: 1 },
              mobile: { columnSpan: 1, rowSpan: 1 },
            },
          },
        ],
      },
      {
        id: "sec_sales_detail",
        kind: "section",
        sectionKey: "perlu_ditindak",
        title: "Detail & Pola Penjualan",
        collapsible: true,
        children: [
          {
            id: "w_sp_table",
            kind: "widget",
            component_type: "table",
            props: {
              title: "Penjualan per Produk",
              columns: [
                { key: "produk", label: "Produk", format: "text" },
                { key: "qty", label: "Unit Terjual", format: "angka" },
                { key: "omzet", label: "Omzet", format: "rupiah" },
                { key: "kontribusi", label: "Kontribusi", format: "persen" },
              ],
              rows: [
                { produk: "Kemeja Linen", qty: 30, omzet: 5400000, kontribusi: 36.4 },
                { produk: "Sepatu Kanvas", qty: 20, omzet: 4200000, kontribusi: 28.3 },
                { produk: "Topi Polos", qty: 25, omzet: 2950000, kontribusi: 19.9 },
                { produk: "Tas Selempang", qty: 15, omzet: 2300000, kontribusi: 15.4 },
              ],
            },
            layout: {
              desktop: { columnSpan: 8, rowSpan: 1 },
              tablet: { columnSpan: 8, rowSpan: 1 },
              mobile: { columnSpan: 1, rowSpan: 1 },
            },
          },
          {
            id: "w_sp_insight",
            kind: "widget",
            component_type: "insight",
            props: {
              title: "Pola Penjualan Utama",
              summary:
                "Puncak transaksi terjadi pada Jumat dan Sabtu (+28% di atas rata-rata awal pekan). Kemeja Linen dan Sepatu Kanvas menyumbang 64,7% total omzet.",
              tone: "positif",
              evidenceRef: "Dataset Demo Penjualan · 90 Order",
              highlights: [
                "Akhir pekan mencatat volume order tertinggi",
                "Topi Polos laku tinggi namun perlu cek margin di Analisis Profit",
              ],
            },
            layout: {
              desktop: { columnSpan: 4, rowSpan: 1 },
              tablet: { columnSpan: 8, rowSpan: 1 },
              mobile: { columnSpan: 1, rowSpan: 1 },
            },
          },
        ],
      },
    ],
  };
}
