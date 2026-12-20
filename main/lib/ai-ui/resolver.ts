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

export function createFallbackDemoSnapshot(
  templateKey: TemplateKey = "executive_summary",
  workspaceId = "default",
): WorkspaceSnapshotData {
  const activeTemplateId: AnalysisTemplateId =
    templateKeyToBackendId(templateKey) ?? "ringkasan_eksekutif";

  const baseTemplates: WorkspaceSnapshotData["templates"] = [
    {
      id: "ringkasan_eksekutif",
      nama: "Ringkasan Eksekutif",
      deskripsi: "Gambaran menyeluruh kesehatan bisnis.",
      fokus: "Keputusan bisnis menyeluruh",
    },
    {
      id: "estimasi_laba",
      nama: "Estimasi Laba & Margin SKU",
      deskripsi: "Membedah omzet, HPP, potongan, dan margin bersih.",
      fokus: "Profitabilitas penjualan",
    },
    {
      id: "rekonsiliasi_income",
      nama: "Rekonsiliasi & Audit Selisih",
      deskripsi: "Mencocokkan estimasi pesanan dengan pencairan aktual.",
      fokus: "Audit uang cair per pesanan",
    },
    {
      id: "strategi_harga",
      nama: "Strategi Harga & Break-Even",
      deskripsi: "Menghitung harga impas dan rekomendasi harga jual.",
      fokus: "Penetapan harga & target margin",
    },
  ];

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
      createdAt: "Mode Demo",
    },
  ];

  const widgetsByTemplate: Record<AnalysisTemplateId, ResolvedCanvasWidget[]> = {
    ringkasan_eksekutif: [
      {
        id: "w_exec_kpi",
        section: "estimasi",
        type: "kartu",
        judul: "Kesehatan Laba & Omzet",
        sumber: "eksekutif.kpi",
        data: {
          nilai: 2650000,
          label: "Estimasi Laba Keseluruhan (Demo)",
          satuan: "rupiah",
          status: { label: "Kondisi WASPADA", tone: "waspada" },
          subMetrics: [
            { label: "Total Omzet", nilai: 12400000, satuan: "rupiah" },
            { label: "Laba Pasti", nilai: 1980000, satuan: "rupiah" },
            { label: "Dana Tertahan", nilai: 620000, satuan: "rupiah" },
            { label: "Kebocoran Potongan", nilai: 420000, satuan: "rupiah" },
          ],
        },
      },
      {
        id: "w_exec_grafik",
        section: "estimasi",
        type: "grafik_batang",
        judul: "Perbandingan Laba per Produk",
        sumber: "estimasi.per_produk",
        data: {
          kategori: ["Kemeja Linen", "Sepatu Kanvas", "Tas Selempang", "Topi Polos"],
          seri: [{ nama: "Laba Estimasi", nilai: [1420000, 980000, 395000, -145000] }],
          satuan: "rupiah",
        },
      },
      {
        id: "w_exec_prioritas",
        section: "perlu_ditindak",
        type: "tabel",
        judul: "Prioritas Tindak Lanjut Bisnis",
        sumber: "eksekutif.prioritas",
        data: {
          kolom: [
            { key: "prioritas", label: "Prioritas", format: "badge" },
            { key: "kategori", label: "Area", format: "text" },
            { key: "dampakEstimasi", label: "Nilai Dampak", format: "rupiah" },
            { key: "rekomendasi", label: "Tindakan Disarankan", format: "text" },
          ],
          baris: [
            {
              prioritas: "Tinggi",
              kategori: "Produk Rugi",
              dampakEstimasi: -145000,
              rekomendasi: "Naikkan harga Topi Polos ke Rp89.000 agar menutup HPP dan potongan.",
            },
            {
              prioritas: "Sedang",
              kategori: "Dana Tertahan",
              dampakEstimasi: 620000,
              rekomendasi: "Pantau pencairan 2 pesanan yang melewati batas waktu normal.",
            },
          ],
        },
      },
      {
        id: "w_exec_usulan",
        section: "perlu_ditindak",
        type: "usulan",
        judul: "Usulan Tindakan",
        sumber: "usulan.daftar",
        data: { items: pendingActions },
      },
    ],
    estimasi_laba: [
      {
        id: "w_est_total",
        section: "estimasi",
        type: "kartu",
        judul: "Total Estimasi Laba",
        sumber: "estimasi.total",
        data: {
          nilai: 2650000,
          label: "Estimasi Laba Bersih (Demo)",
          satuan: "rupiah",
          status: { label: "Margin 21,4%", tone: "positif" },
          subMetrics: [
            { label: "Total Omzet", nilai: 12400000, satuan: "rupiah" },
            { label: "Total HPP", nilai: 7950000, satuan: "rupiah" },
            { label: "Potongan (10%)", nilai: 1800000, satuan: "rupiah" },
            { label: "Baris Dianalisis", nilai: 24, satuan: "angka" },
          ],
        },
      },
      {
        id: "w_est_grafik",
        section: "estimasi",
        type: "grafik_batang",
        judul: "Laba Estimasi per Produk",
        sumber: "estimasi.per_produk",
        data: {
          kategori: ["Kemeja Linen", "Sepatu Kanvas", "Tas Selempang", "Topi Polos"],
          seri: [{ nama: "Laba Estimasi", nilai: [1420000, 980000, 395000, -145000] }],
          satuan: "rupiah",
        },
      },
      {
        id: "w_est_produk",
        section: "estimasi",
        type: "tabel",
        judul: "Rincian Margin per Produk",
        sumber: "estimasi.per_produk",
        data: {
          kolom: [
            { key: "produk", label: "Produk", format: "text" },
            { key: "qtyTerjual", label: "Qty", format: "angka" },
            { key: "omzet", label: "Omzet", format: "rupiah" },
            { key: "labaEstimasi", label: "Laba", format: "rupiah" },
            { key: "marginPersen", label: "Margin", format: "persen" },
            { key: "statusMargin", label: "Status", format: "badge" },
          ],
          baris: [
            { produk: "Kemeja Linen", qtyTerjual: 30, omzet: 5400000, labaEstimasi: 1420000, marginPersen: 26.3, statusMargin: "sehat" },
            { produk: "Sepatu Kanvas", qtyTerjual: 15, omzet: 3450000, labaEstimasi: 980000, marginPersen: 28.4, statusMargin: "sehat" },
            { produk: "Tas Selempang", qtyTerjual: 12, omzet: 1600000, labaEstimasi: 395000, marginPersen: 24.7, statusMargin: "sehat" },
            { produk: "Topi Polos", qtyTerjual: 26, omzet: 1950000, labaEstimasi: -145000, marginPersen: -7.4, statusMargin: "rugi" },
          ],
        },
      },
    ],
    rekonsiliasi_income: [
      {
        id: "w_rek_total",
        section: "sudah_pasti",
        type: "kartu",
        judul: "Laba Pasti & Selisih Pencairan",
        sumber: "rekonsiliasi.selisih_total",
        data: {
          nilai: 1980000,
          label: "Laba Pasti Pesanan Cair (Demo)",
          satuan: "rupiah",
          status: { label: "Selisih -Rp420.000", tone: "bahaya" },
          subMetrics: [
            { label: "Aktual Cair", nilai: 8120000, satuan: "rupiah" },
            { label: "Dana Tertahan", nilai: 620000, satuan: "rupiah" },
            { label: "Tarif Efektif", nilai: 11.5, satuan: "persen" },
            { label: "Selisih Bersih", nilai: -420000, satuan: "rupiah" },
          ],
        },
      },
      {
        id: "w_rek_temuan",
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
            { key: "dugaanPenyebab", label: "Keterangan", format: "text" },
          ],
          baris: [
            {
              orderId: "INV-2026-014",
              produk: "Topi Polos",
              klasifikasi: "potongan_lebih_besar",
              selisih: -240000,
              dugaanPenyebab: "Biaya layanan kampanye melebihi estimasi tarif 10%.",
            },
            {
              orderId: "INV-2026-019",
              produk: "Kemeja Linen",
              klasifikasi: "dana_belum_cair",
              selisih: -180000,
              dugaanPenyebab: "Status pesanan selesai namun dana belum masuk mutasi.",
            },
          ],
        },
      },
    ],
    strategi_harga: [
      {
        id: "w_str_ringkasan",
        section: "estimasi",
        type: "kartu",
        judul: "Kesehatan Harga Produk",
        sumber: "strategi_harga.ringkasan",
        data: {
          nilai: 14000,
          label: "Potensi Tambahan Laba per Unit (Demo)",
          satuan: "rupiah",
          status: { label: "1 Produk Rugi", tone: "bahaya" },
          subMetrics: [
            { label: "Tarif Dipakai", nilai: 11.5, satuan: "persen" },
            { label: "Target Margin", nilai: 15, satuan: "persen" },
          ],
        },
      },
      {
        id: "w_str_grafik",
        section: "estimasi",
        type: "grafik_batang",
        judul: "Harga Jual Sekarang vs Rekomendasi",
        sumber: "strategi_harga.per_produk",
        data: {
          kategori: ["Topi Polos", "Tas Selempang", "Kemeja Linen"],
          seri: [
            { nama: "Harga Sekarang", nilai: [75000, 133000, 180000] },
            { nama: "Harga Rekomendasi", nilai: [89000, 138000, 185000] },
          ],
          satuan: "rupiah",
        },
      },
      {
        id: "w_str_usulan",
        section: "perlu_ditindak",
        type: "usulan",
        judul: "Usulan Penyesuaian Harga",
        sumber: "usulan.daftar",
        data: { items: pendingActions },
      },
    ],
  };

  return {
    workspaceId,
    activeTemplateId,
    templates: baseTemplates,
    feeRule: {
      kanal: "Marketplace Demo",
      persenPotongan: 10,
      biayaTetap: 1500,
      updatedAt: "Mode Demo",
    },
    files: [],
    canvas: widgetsByTemplate[activeTemplateId],
    pendingActions,
    auditLogs: [],
    selfCheck: {
      jenis: "estimasi",
      lulus: true,
      pemeriksaan: [
        {
          kode: "SC_DEMO_01",
          nama: "Konservasi Baris & Total",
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
