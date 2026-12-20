"use client";

import { ActionProposalWidget } from "@/components/ai/widgets/ActionProposalWidget";
import { BarChartWidget } from "@/components/ai/widgets/BarChartWidget";
import { DataTable } from "@/components/ai/widgets/DataTable";
import { InsightCard } from "@/components/ai/widgets/InsightCard";
import { MetricCard } from "@/components/ai/widgets/MetricCard";
import { TemplateShell, type TemplateComponentProps } from "./TemplateLayout";

export function PricingStrategyTemplate({
  snapshot,
  onDecide,
  busyActionId,
}: TemplateComponentProps) {
  const canvasWidgets = snapshot?.canvas ?? [];
  const ringkasan = canvasWidgets.find(
    (w) => w.sumber === "strategi_harga.ringkasan",
  );
  const chart = canvasWidgets.find(
    (w) => w.type === "grafik_batang" && w.sumber === "strategi_harga.per_produk",
  );
  const table = canvasWidgets.find(
    (w) => w.type === "tabel" && w.sumber === "strategi_harga.per_produk",
  );

  const rugiCount =
    ringkasan?.type === "kartu" && ringkasan.data.status?.label
      ? Number(ringkasan.data.status.label.replace(/[^0-9]/g, "")) || 0
      : 1;

  return (
    <TemplateShell
      title="Strategi harga & titik impas"
      description="Evaluasi titik impas, margin efektif, dan usulan harga jual baru."
      selfCheck={snapshot?.selfCheck}
    >
      <div className="col-span-1 md:col-span-4 lg:col-span-4">
        <MetricCard
          title="Produk rugi / perlu revisi"
          value={rugiCount}
          unit="angka"
          subtitle="SKU di bawah target margin"
          status={rugiCount > 0 ? "bahaya" : "positif"}
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-8">
        <BarChartWidget
          title="Harga saat ini vs rekomendasi"
          categories={
            chart?.type === "grafik_batang"
              ? chart.data.kategori
              : ["Topi Polos", "Kemeja Linen"]
          }
          series={
            chart?.type === "grafik_batang"
              ? chart.data.seri.map((s) => ({ name: s.nama, values: s.nilai }))
              : [
                  { name: "Harga Sekarang", values: [75000, 180000] },
                  { name: "Harga Rekomendasi", values: [89000, 185000] },
                ]
          }
          unit="rupiah"
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-12">
        <DataTable
          title="Harga impas dan target margin"
          columns={
            table?.type === "tabel"
              ? table.data.kolom
              : [
                  { key: "produk", label: "Produk", format: "text" },
                  { key: "hargaSekarang", label: "Harga Kini", format: "rupiah" },
                  { key: "hargaImpas", label: "Harga Impas", format: "rupiah" },
                  {
                    key: "hargaRekomendasi",
                    label: "Rekomendasi",
                    format: "rupiah",
                  },
                ]
          }
          rows={table?.type === "tabel" ? table.data.baris : []}
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-6">
        <InsightCard
          title="Penjelasan harga"
          summary="Rekomendasi harga dihitung dari HPP ditambah tarif potongan efektif marketplace dan target margin bersih."
          tone="waspada"
          evidenceRef="Mesin Strategi Harga Deterministik"
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-6">
        <ActionProposalWidget
          title="Usulan harga baru"
          items={snapshot?.pendingActions ?? []}
          onDecide={onDecide}
          busyActionId={busyActionId}
        />
      </div>
    </TemplateShell>
  );
}
