import {
  runCocokkanIncome,
  runHitungEstimasiLaba,
  runRingkasanEksekutif,
  runStrategiHarga,
} from "./engine";
import { seedDefaultSuggestedActions } from "./store";
import type {
  AnalysisTemplateDefinition,
  AnalysisTemplateId,
  CanvasSection,
  GrafikBatangData,
  KartuData,
  ResolvedCanvasWidget,
  TabelData,
  UsulanData,
  WidgetType,
  WorkspaceData,
} from "./types";

export const WIDGET_TYPES = new Set<WidgetType>([
  "kartu",
  "tabel",
  "grafik_batang",
  "usulan",
]);

export const CANVAS_SECTIONS = new Set<CanvasSection>([
  "estimasi",
  "sudah_pasti",
  "perlu_ditindak",
]);

export const SUMBER_VALID = new Set<string>([
  "estimasi.total",
  "estimasi.per_produk",
  "estimasi.per_pesanan",
  "produk.rugi",
  "rekonsiliasi.selisih_total",
  "rekonsiliasi.temuan",
  "rekonsiliasi.per_pesanan",
  "strategi_harga.ringkasan",
  "strategi_harga.per_produk",
  "eksekutif.kpi",
  "eksekutif.prioritas",
  "usulan.daftar",
]);

export const ANALYSIS_TEMPLATES: Record<
  AnalysisTemplateId,
  AnalysisTemplateDefinition
> = {
  ringkasan_eksekutif: {
    id: "ringkasan_eksekutif",
    nama: "Ringkasan Eksekutif",
    deskripsi:
      "Gambaran menyeluruh kesehatan bisnis: estimasi laba, laba pasti, kebocoran potongan, prioritas tindakan, dan approval.",
    fokus: "Keputusan bisnis menyeluruh",
    widgets: [
      {
        id: "w_exec_kpi",
        section: "estimasi",
        type: "kartu",
        judul: "Kesehatan Laba & Omzet",
        sumber: "eksekutif.kpi",
      },
      {
        id: "w_exec_grafik",
        section: "estimasi",
        type: "grafik_batang",
        judul: "Perbandingan Laba per Produk",
        sumber: "estimasi.per_produk",
      },
      {
        id: "w_exec_rekon_kpi",
        section: "sudah_pasti",
        type: "kartu",
        judul: "Realisasi Dana Cair vs Tertahan",
        sumber: "rekonsiliasi.selisih_total",
      },
      {
        id: "w_exec_prioritas",
        section: "perlu_ditindak",
        type: "tabel",
        judul: "Prioritas Tindak Lanjut Bisnis",
        sumber: "eksekutif.prioritas",
      },
      {
        id: "w_exec_usulan",
        section: "perlu_ditindak",
        type: "usulan",
        judul: "Usulan Tindakan (Butuh Persetujuan)",
        sumber: "usulan.daftar",
      },
    ],
  },
  estimasi_laba: {
    id: "estimasi_laba",
    nama: "Estimasi Laba & Margin SKU",
    deskripsi:
      "Membedah omzet, HPP, estimasi potongan platform, serta margin bersih setiap produk dan pesanan.",
    fokus: "Profitabilitas penjualan",
    widgets: [
      {
        id: "w_est_total",
        section: "estimasi",
        type: "kartu",
        judul: "Total Estimasi Laba",
        sumber: "estimasi.total",
      },
      {
        id: "w_est_grafik",
        section: "estimasi",
        type: "grafik_batang",
        judul: "Laba Estimasi per Produk",
        sumber: "estimasi.per_produk",
      },
      {
        id: "w_est_produk",
        section: "estimasi",
        type: "tabel",
        judul: "Rincian Margin per Produk",
        sumber: "estimasi.per_produk",
      },
      {
        id: "w_est_rugi",
        section: "perlu_ditindak",
        type: "tabel",
        judul: "Produk Margin Tipis atau Rugi",
        sumber: "produk.rugi",
      },
    ],
  },
  rekonsiliasi_income: {
    id: "rekonsiliasi_income",
    nama: "Rekonsiliasi & Audit Selisih",
    deskripsi:
      "Mencocokkan estimasi pesanan dengan pencairan dana aktual untuk menemukan kebocoran potongan dan dana tertahan.",
    fokus: "Audit uang cair per pesanan",
    widgets: [
      {
        id: "w_rek_total",
        section: "sudah_pasti",
        type: "kartu",
        judul: "Laba Pasti & Selisih Pencairan",
        sumber: "rekonsiliasi.selisih_total",
      },
      {
        id: "w_rek_pesanan",
        section: "sudah_pasti",
        type: "tabel",
        judul: "Status Rekonsiliasi per Pesanan",
        sumber: "rekonsiliasi.per_pesanan",
      },
      {
        id: "w_rek_temuan",
        section: "perlu_ditindak",
        type: "tabel",
        judul: "Temuan Selisih & Bukti",
        sumber: "rekonsiliasi.temuan",
      },
      {
        id: "w_rek_usulan",
        section: "perlu_ditindak",
        type: "usulan",
        judul: "Usulan Koreksi Tarif & Komplain",
        sumber: "usulan.daftar",
      },
    ],
  },
  strategi_harga: {
    id: "strategi_harga",
    nama: "Strategi Harga & Break-Even",
    deskripsi:
      "Menghitung titik impas (BEP), margin aktual setelah potongan efektif, dan rekomendasi harga jual baru.",
    fokus: "Penetapan harga & target margin",
    widgets: [
      {
        id: "w_str_ringkasan",
        section: "estimasi",
        type: "kartu",
        judul: "Kesehatan Harga Produk",
        sumber: "strategi_harga.ringkasan",
      },
      {
        id: "w_str_grafik",
        section: "estimasi",
        type: "grafik_batang",
        judul: "Harga Jual Sekarang vs Rekomendasi",
        sumber: "strategi_harga.per_produk",
      },
      {
        id: "w_str_tabel",
        section: "perlu_ditindak",
        type: "tabel",
        judul: "Matriks Titik Impas & Harga Baru",
        sumber: "strategi_harga.per_produk",
      },
      {
        id: "w_str_usulan",
        section: "perlu_ditindak",
        type: "usulan",
        judul: "Usulan Penyesuaian Harga",
        sumber: "usulan.daftar",
      },
    ],
  },
};

export function applyTemplateToWorkspace(
  ws: WorkspaceData,
  templateId: AnalysisTemplateId,
  targetMarginPersen = 15,
): AnalysisTemplateDefinition {
  if (!ws.datasets.estimasi && ws.salesRows.length > 0) {
    runHitungEstimasiLaba(ws);
  }
  if (!ws.datasets.rekonsiliasi && ws.datasets.estimasi && ws.incomeRows.length > 0) {
    runCocokkanIncome(ws);
  }
  if (ws.products.size > 0) {
    runStrategiHarga(ws, targetMarginPersen);
  }
  if (ws.datasets.estimasi) {
    runRingkasanEksekutif(ws);
  }
  seedDefaultSuggestedActions(ws);

  const def = ANALYSIS_TEMPLATES[templateId];
  ws.activeTemplateId = templateId;
  ws.canvasWidgets = def.widgets.map((widget) => ({ ...widget }));
  return def;
}

function resolveKartu(ws: WorkspaceData, sumber: string): KartuData {
  if (sumber === "estimasi.total") {
    const est = ws.datasets.estimasi;
    if (!est) {
      return { nilai: 0, label: "Belum ada data estimasi", satuan: "rupiah" };
    }
    return {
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
        {
          label: "Baris Dianalisis",
          nilai: est.barisDiAnalisis,
          satuan: "angka",
        },
      ],
    };
  }

  if (sumber === "rekonsiliasi.selisih_total") {
    const rekon = ws.datasets.rekonsiliasi;
    if (!rekon) {
      return { nilai: 0, label: "Belum ada data rekonsiliasi", satuan: "rupiah" };
    }
    return {
      nilai: rekon.total.labaPasti,
      label: "Laba Pasti (Pesanan Cair)",
      satuan: "rupiah",
      status: {
        label:
          rekon.total.selisihTotal < 0
            ? `Selisih -Rp${Math.abs(rekon.total.selisihTotal).toLocaleString("id-ID")}`
            : "Sesuai Estimasi",
        tone: rekon.total.selisihTotal < 0 ? "bahaya" : "positif",
      },
      subMetrics: [
        {
          label: "Aktual Cair",
          nilai: rekon.total.aktualNetDiterima,
          satuan: "rupiah",
        },
        {
          label: "Dana Tertahan",
          nilai: rekon.total.danaBelumCair,
          satuan: "rupiah",
        },
        {
          label: "Tarif Efektif",
          nilai: rekon.tarifEfektifPersen,
          satuan: "persen",
        },
        {
          label: "Selisih Bersih",
          nilai: rekon.total.selisihTotal,
          satuan: "rupiah",
        },
      ],
    };
  }

  if (sumber === "strategi_harga.ringkasan") {
    const st = ws.datasets.strategiHarga;
    if (!st) {
      return { nilai: 0, label: "Belum ada analisis harga", satuan: "angka" };
    }
    return {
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
        {
          label: "Tarif Dipakai",
          nilai: st.tarifDipakaiPersen,
          satuan: "persen",
        },
        {
          label: "Target Margin",
          nilai: st.targetMarginPersen,
          satuan: "persen",
        },
        {
          label: "Total SKU",
          nilai: st.ringkasan.totalProduk,
          satuan: "angka",
        },
      ],
    };
  }

  const exec = ws.datasets.ringkasanEksekutif;
  if (!exec) {
    return { nilai: 0, label: "Belum ada ringkasan eksekutif", satuan: "rupiah" };
  }
  return {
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
      {
        label: "Dana Tertahan",
        nilai: exec.kpi.danaTertahan,
        satuan: "rupiah",
      },
      {
        label: "Kebocoran Potongan",
        nilai: exec.kpi.kebocoranPotongan,
        satuan: "rupiah",
      },
    ],
  };
}

function resolveTabel(ws: WorkspaceData, sumber: string): TabelData {
  if (sumber === "estimasi.per_produk" || sumber === "produk.rugi") {
    const est = ws.datasets.estimasi;
    const rows =
      sumber === "produk.rugi" ? (est?.produkRugi ?? []) : (est?.perProduk ?? []);
    return {
      kolom: [
        { key: "produk", label: "Produk", format: "text" },
        { key: "qtyTerjual", label: "Qty", format: "angka" },
        { key: "omzet", label: "Omzet", format: "rupiah" },
        { key: "hppTotal", label: "HPP", format: "rupiah" },
        { key: "potonganEstimasi", label: "Potongan", format: "rupiah" },
        { key: "labaEstimasi", label: "Laba", format: "rupiah" },
        { key: "marginPersen", label: "Margin", format: "persen" },
        { key: "statusMargin", label: "Status", format: "badge" },
      ],
      baris: rows.map((r) => ({ ...r })),
    };
  }

  if (sumber === "estimasi.per_pesanan") {
    const rows = ws.datasets.estimasi?.perPesanan ?? [];
    return {
      kolom: [
        { key: "orderId", label: "Order ID", format: "text" },
        { key: "produkRingkas", label: "Produk", format: "text" },
        { key: "omzet", label: "Omzet", format: "rupiah" },
        { key: "potonganEstimasi", label: "Potongan", format: "rupiah" },
        { key: "estimasiNet", label: "Estimasi Net", format: "rupiah" },
        { key: "labaEstimasi", label: "Laba", format: "rupiah" },
      ],
      baris: rows.map((r) => ({ ...r })),
    };
  }

  if (sumber === "rekonsiliasi.per_pesanan" || sumber === "rekonsiliasi.temuan") {
    const rekon = ws.datasets.rekonsiliasi;
    const rows =
      sumber === "rekonsiliasi.temuan"
        ? (rekon?.temuan ?? [])
        : (rekon?.perPesanan ?? []);
    return {
      kolom: [
        { key: "orderId", label: "Order ID", format: "text" },
        { key: "produk", label: "Produk", format: "text" },
        { key: "klasifikasi", label: "Klasifikasi", format: "badge" },
        { key: "estimasiNet", label: "Estimasi Net", format: "rupiah" },
        { key: "aktualNet", label: "Aktual Cair", format: "rupiah" },
        { key: "selisih", label: "Selisih", format: "rupiah" },
        { key: "dugaanPenyebab", label: "Keterangan", format: "text" },
      ],
      baris: rows.map((r) => ({
        orderId: r.orderId,
        produk: r.produk,
        klasifikasi: r.klasifikasi,
        estimasiNet: r.estimasiNet,
        aktualNet: r.aktualNet ?? 0,
        selisih: r.selisih,
        dugaanPenyebab: r.dugaanPenyebab,
      })),
    };
  }

  if (sumber === "strategi_harga.per_produk") {
    const rows = ws.datasets.strategiHarga?.perProduk ?? [];
    return {
      kolom: [
        { key: "produk", label: "Produk", format: "text" },
        { key: "hpp", label: "HPP", format: "rupiah" },
        { key: "hargaSekarang", label: "Harga Kini", format: "rupiah" },
        { key: "labaBersihPerUnit", label: "Laba/Unit", format: "rupiah" },
        { key: "marginPersen", label: "Margin", format: "persen" },
        { key: "hargaImpas", label: "Harga Impas", format: "rupiah" },
        { key: "hargaRekomendasi", label: "Rekomendasi", format: "rupiah" },
        { key: "statusHarga", label: "Status", format: "badge" },
      ],
      baris: rows.map((r) => ({ ...r })),
    };
  }

  if (sumber === "eksekutif.prioritas") {
    const rows = ws.datasets.ringkasanEksekutif?.prioritas ?? [];
    return {
      kolom: [
        { key: "prioritas", label: "Prioritas", format: "badge" },
        { key: "kategori", label: "Area", format: "text" },
        { key: "dampakEstimasi", label: "Nilai Dampak", format: "rupiah" },
        { key: "rekomendasi", label: "Tindakan Disarankan", format: "text" },
      ],
      baris: rows.map((r) => ({ ...r })),
    };
  }

  return { kolom: [], baris: [] };
}

function resolveGrafikBatang(
  ws: WorkspaceData,
  sumber: string,
): GrafikBatangData {
  if (sumber === "strategi_harga.per_produk") {
    const rows = ws.datasets.strategiHarga?.perProduk ?? [];
    return {
      kategori: rows.map((r) => r.produk),
      seri: [
        { nama: "Harga Sekarang", nilai: rows.map((r) => r.hargaSekarang) },
        {
          nama: "Harga Rekomendasi",
          nilai: rows.map((r) => r.hargaRekomendasi),
        },
      ],
      satuan: "rupiah",
    };
  }

  const rows = ws.datasets.estimasi?.perProduk ?? [];
  return {
    kategori: rows.map((r) => r.produk),
    seri: [{ nama: "Laba Estimasi", nilai: rows.map((r) => r.labaEstimasi) }],
    satuan: "rupiah",
  };
}

function resolveUsulan(ws: WorkspaceData): UsulanData {
  return {
    items: ws.pendingActions.map((item) => ({ ...item })),
  };
}

export function resolveCanvas(ws: WorkspaceData): ResolvedCanvasWidget[] {
  return ws.canvasWidgets.map((spec) => {
    if (spec.type === "kartu") {
      return { ...spec, type: "kartu", data: resolveKartu(ws, spec.sumber) };
    }
    if (spec.type === "tabel") {
      return { ...spec, type: "tabel", data: resolveTabel(ws, spec.sumber) };
    }
    if (spec.type === "grafik_batang") {
      return {
        ...spec,
        type: "grafik_batang",
        data: resolveGrafikBatang(ws, spec.sumber),
      };
    }
    return { ...spec, type: "usulan", data: resolveUsulan(ws) };
  });
}
