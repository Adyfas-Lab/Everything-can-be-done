"use client";

import { ActionProposalWidget } from "@/components/ai/widgets/ActionProposalWidget";
import { BarChartWidget } from "@/components/ai/widgets/BarChartWidget";
import { FindingListWidget } from "@/components/ai/widgets/FindingListWidget";
import { MetricCard } from "@/components/ai/widgets/MetricCard";
import type { FindingItem } from "@/lib/ai-ui/schemas";
import { TemplateShell, type TemplateComponentProps } from "./TemplateLayout";

export function ExecutiveSummaryTemplate({
  snapshot,
  onDecide,
  busyActionId,
}: TemplateComponentProps) {
  const canvasWidgets = snapshot?.canvas ?? [];
  const execCard = canvasWidgets.find((w) => w.sumber === "eksekutif.kpi");
  const rekonCard = canvasWidgets.find(
    (w) => w.sumber === "rekonsiliasi.selisih_total",
  );
  const chartWidget = canvasWidgets.find(
    (w) => w.type === "grafik_batang" && w.sumber === "estimasi.per_produk",
  );
  const prioritasWidget = canvasWidgets.find(
    (w) => w.sumber === "eksekutif.prioritas",
  );

  const subMetrics =
    execCard?.type === "kartu" ? execCard.data.subMetrics ?? [] : [];
  const omzet =
    subMetrics.find((m) => m.label.toLowerCase().includes("omzet"))?.nilai ??
    12400000;
  const labaEstimasi =
    execCard?.type === "kartu" ? execCard.data.nilai : 2650000;
  const labaPasti =
    rekonCard?.type === "kartu"
      ? rekonCard.data.nilai
      : (subMetrics.find((m) => m.label.toLowerCase().includes("laba pasti"))
          ?.nilai ?? 1980000);
  const danaTertahan =
    subMetrics.find((m) => m.label.toLowerCase().includes("tertahan"))?.nilai ??
    (rekonCard?.type === "kartu"
      ? (rekonCard.data.subMetrics?.find((m) =>
          m.label.toLowerCase().includes("tertahan"),
        )?.nilai ?? 620000)
      : 620000);

  const categories =
    chartWidget?.type === "grafik_batang"
      ? chartWidget.data.kategori
      : ["Kemeja Linen", "Sepatu Kanvas", "Topi Polos"];
  const series =
    chartWidget?.type === "grafik_batang"
      ? chartWidget.data.seri.map((s) => ({ name: s.nama, values: s.nilai }))
      : [{ name: "Laba Estimasi", values: [1420000, 980000, -145000] }];

  const findings: FindingItem[] =
    prioritasWidget?.type === "tabel"
      ? prioritasWidget.data.baris.map((row, idx) => ({
          id: `exec-prio-${idx}`,
          label: String(row.kategori ?? "Prioritas"),
          category: String(row.prioritas ?? "Sedang"),
          severity: String(row.prioritas ?? "").toLowerCase().includes("tinggi")
            ? "tinggi"
            : "sedang",
          detail: String(row.rekomendasi ?? "-"),
          amount:
            typeof row.dampakEstimasi === "number"
              ? row.dampakEstimasi
              : undefined,
          unit: "rupiah",
        }))
      : [
          {
            id: "demo-prio-1",
            label: "Margin produk negatif",
            category: "Tinggi",
            severity: "tinggi",
            detail: "Topi Polos mencatat rugi setelah potongan marketplace.",
            amount: -145000,
            unit: "rupiah",
          },
        ];

  return (
    <TemplateShell
      title="Ringkasan eksekutif bisnis"
      description="Gambaran KPI inti, perbandingan profit per produk, prioritas masalah, dan usulan keputusan."
      selfCheck={snapshot?.selfCheck}
    >
      <div className="col-span-1 md:col-span-4 lg:col-span-3">
        <MetricCard
          title="Omzet"
          value={omzet}
          unit="rupiah"
          subtitle="Total penjualan"
          status="netral"
        />
      </div>
      <div className="col-span-1 md:col-span-4 lg:col-span-3">
        <MetricCard
          title="Laba Estimasi"
          value={labaEstimasi}
          unit="rupiah"
          subtitle="Proyeksi setelah HPP & tarif"
          status={labaEstimasi >= 0 ? "positif" : "bahaya"}
        />
      </div>
      <div className="col-span-1 md:col-span-4 lg:col-span-3">
        <MetricCard
          title="Laba Pasti"
          value={labaPasti}
          unit="rupiah"
          subtitle="Pesanan sudah cair"
          status="positif"
        />
      </div>
      <div className="col-span-1 md:col-span-4 lg:col-span-3">
        <MetricCard
          title="Dana Tertahan"
          value={danaTertahan}
          unit="rupiah"
          subtitle="Menunggu pencairan"
          status={danaTertahan > 0 ? "waspada" : "positif"}
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-6">
        <BarChartWidget
          title="Profit per Produk"
          categories={categories}
          series={series}
          unit="rupiah"
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-6">
        <FindingListWidget title="Prioritas masalah" items={findings} />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-12">
        <ActionProposalWidget
          title="Usulan tindakan"
          items={snapshot?.pendingActions ?? []}
          onDecide={onDecide}
          busyActionId={busyActionId}
        />
      </div>
    </TemplateShell>
  );
}
