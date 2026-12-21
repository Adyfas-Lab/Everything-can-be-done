"use client";

import { BarChartWidget } from "@/components/ai/widgets/BarChartWidget";
import { DataTable } from "@/components/ai/widgets/DataTable";
import { InsightCard } from "@/components/ai/widgets/InsightCard";
import { LineChartWidget } from "@/components/ai/widgets/LineChartWidget";
import { MetricCard } from "@/components/ai/widgets/MetricCard";
import { TemplateShell, type TemplateComponentProps } from "./TemplateLayout";

export function SalesPerformanceTemplate({
  snapshot,
}: TemplateComponentProps) {
  const canvasWidgets = snapshot?.canvas ?? [];
  const estCard = canvasWidgets.find((w) => w.sumber === "estimasi.total");
  const omzet =
    estCard?.type === "kartu"
      ? (estCard.data.subMetrics?.find((m) =>
          m.label.toLowerCase().includes("omzet"),
        )?.nilai ?? 14850000)
      : 14850000;
  const orderCount =
    estCard?.type === "kartu"
      ? (estCard.data.subMetrics?.find((m) =>
          m.label.toLowerCase().includes("baris"),
        )?.nilai ?? 90)
      : 90;
  const aov = orderCount > 0 ? Math.round(omzet / orderCount) : 165000;

  return (
    <TemplateShell
      title="Performa penjualan"
      description="Pantauan total penjualan, nilai rata-rata order, tren waktu, dan produk terlaris."
      selfCheck={snapshot?.selfCheck}
    >
      <div className="col-span-1 md:col-span-4 lg:col-span-6">
        <MetricCard
          title="Total penjualan"
          value={omzet}
          unit="rupiah"
          subtitle="Akumulasi dataset aktif"
          status="positif"
        />
      </div>
      <div className="col-span-1 md:col-span-4 lg:col-span-6">
        <MetricCard
          title="Rata-rata nilai order"
          value={aov}
          unit="rupiah"
          subtitle={`${orderCount} transaksi`}
          status="netral"
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-6">
        <LineChartWidget
          title="Tren penjualan"
          subtitle="Distribusi harian"
          labels={["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]}
          series={[
            {
              name: "Omzet",
              values: [
                1750000, 1920000, 1680000, 2240000, 2410000, 2650000, 2200000,
              ],
            },
          ]}
          unit="rupiah"
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-6">
        <BarChartWidget
          title="Produk terlaris"
          categories={["Kemeja Linen", "Sepatu Kanvas", "Topi Polos"]}
          series={[{ name: "Omzet", values: [5400000, 4200000, 2950000] }]}
          unit="rupiah"
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-8">
        <DataTable
          title="Penjualan per produk"
          columns={[
            { key: "produk", label: "Produk", format: "text" },
            { key: "qty", label: "Qty", format: "angka" },
            { key: "omzet", label: "Omzet", format: "rupiah" },
          ]}
          rows={[
            { produk: "Kemeja Linen", qty: 30, omzet: 5400000 },
            { produk: "Sepatu Kanvas", qty: 20, omzet: 4200000 },
            { produk: "Topi Polos", qty: 25, omzet: 2950000 },
          ]}
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-4">
        <InsightCard
          title="Pola penjualan"
          summary="Akhir pekan mendorong lonjakan transaksi tertinggi, dengan dua SKU utama menyumbang lebih dari 60% omzet."
          tone="positif"
          evidenceRef="Dataset Penjualan Aktif"
        />
      </div>
    </TemplateShell>
  );
}
