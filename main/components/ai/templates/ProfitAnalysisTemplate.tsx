"use client";

import { BarChartWidget } from "@/components/ai/widgets/BarChartWidget";
import { DataTable } from "@/components/ai/widgets/DataTable";
import { FindingListWidget } from "@/components/ai/widgets/FindingListWidget";
import { MetricCard } from "@/components/ai/widgets/MetricCard";
import { SourceDetailWidget } from "@/components/ai/widgets/SourceDetailWidget";
import type { FindingItem } from "@/lib/ai-ui/schemas";
import { TemplateShell, type TemplateComponentProps } from "./TemplateLayout";

export function ProfitAnalysisTemplate({ snapshot }: TemplateComponentProps) {
  const canvasWidgets = snapshot?.canvas ?? [];
  const estCard = canvasWidgets.find((w) => w.sumber === "estimasi.total");
  const subMetrics =
    estCard?.type === "kartu" ? estCard.data.subMetrics ?? [] : [];

  const omzet =
    subMetrics.find((m) => m.label.toLowerCase().includes("omzet"))?.nilai ??
    12400000;
  const totalHpp =
    subMetrics.find((m) => m.label.toLowerCase().includes("hpp"))?.nilai ??
    7200000;
  const labaBersih =
    estCard?.type === "kartu" ? estCard.data.nilai : 2650000;
  const marginLabel =
    estCard?.type === "kartu" ? estCard.data.status?.label : "Margin 21.4%";
  const marginNumber =
    Number(String(marginLabel ?? "").replace(/[^0-9.-]/g, "")) || 21.4;

  const chartWidget = canvasWidgets.find(
    (w) => w.type === "grafik_batang" && w.sumber === "estimasi.per_produk",
  );
  const tableWidget = canvasWidgets.find(
    (w) => w.type === "tabel" && w.sumber === "estimasi.per_produk",
  );
  const rugiWidget = canvasWidgets.find(
    (w) => w.type === "tabel" && w.sumber === "produk.rugi",
  );

  const findings: FindingItem[] =
    rugiWidget?.type === "tabel"
      ? rugiWidget.data.baris.map((row, idx) => ({
          id: `rugi-${idx}`,
          label: String(row.produk ?? "Produk"),
          category:
            String(row.statusMargin) === "rugi" ? "Rugi" : "Margin Tipis",
          severity: String(row.statusMargin) === "rugi" ? "tinggi" : "sedang",
          detail: `Terjual ${String(row.qtyTerjual ?? 0)} unit, margin ${String(row.marginPersen ?? 0)}%`,
          amount:
            typeof row.labaEstimasi === "number" ? row.labaEstimasi : undefined,
          unit: "rupiah",
        }))
      : [];

  return (
    <TemplateShell
      title="Analisis profit & margin SKU"
      description="Bedah omzet, total HPP, laba bersih, rincian per produk, produk rugi, dan sumber data."
      selfCheck={snapshot?.selfCheck}
    >
      <div className="col-span-1 md:col-span-4 lg:col-span-3">
        <MetricCard title="Omzet" value={omzet} unit="rupiah" />
      </div>
      <div className="col-span-1 md:col-span-4 lg:col-span-3">
        <MetricCard title="Total HPP" value={totalHpp} unit="rupiah" />
      </div>
      <div className="col-span-1 md:col-span-4 lg:col-span-3">
        <MetricCard
          title="Laba Bersih"
          value={labaBersih}
          unit="rupiah"
          status={labaBersih >= 0 ? "positif" : "bahaya"}
        />
      </div>
      <div className="col-span-1 md:col-span-4 lg:col-span-3">
        <MetricCard
          title="Margin Bersih"
          value={marginNumber}
          unit="persen"
          status={marginNumber >= 15 ? "positif" : "waspada"}
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-6">
        <BarChartWidget
          title="Profit per Produk"
          categories={
            chartWidget?.type === "grafik_batang"
              ? chartWidget.data.kategori
              : ["Kemeja Linen", "Sepatu Kanvas", "Topi Polos"]
          }
          series={
            chartWidget?.type === "grafik_batang"
              ? chartWidget.data.seri.map((s) => ({
                  name: s.nama,
                  values: s.nilai,
                }))
              : [{ name: "Laba Estimasi", values: [1420000, 980000, -145000] }]
          }
          unit="rupiah"
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-6">
        <FindingListWidget title="Produk rugi & margin tipis" items={findings} />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-12">
        <DataTable
          title="Detail profit produk"
          columns={
            tableWidget?.type === "tabel"
              ? tableWidget.data.kolom
              : [
                  { key: "produk", label: "Produk", format: "text" },
                  { key: "omzet", label: "Omzet", format: "rupiah" },
                  { key: "laba", label: "Laba", format: "rupiah" },
                  { key: "margin", label: "Margin", format: "persen" },
                ]
          }
          rows={
            tableWidget?.type === "tabel"
              ? tableWidget.data.baris
              : [
                  {
                    produk: "Kemeja Linen",
                    omzet: 5400000,
                    laba: 1420000,
                    margin: 26.3,
                  },
                  {
                    produk: "Topi Polos",
                    omzet: 1950000,
                    laba: -145000,
                    margin: -7.4,
                  },
                ]
          }
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-12">
        <SourceDetailWidget
          title="Sumber dan Rumus"
          files={
            snapshot?.files.map((f) => ({
              name: f.nama,
              jenis: f.jenis,
              rowCount: f.rowCount,
              status: f.status,
            })) ?? []
          }
          formulaSummary="Laba Estimasi = Omzet - Total HPP - Estimasi Potongan Kanal"
          selfCheck={snapshot?.selfCheck}
        />
      </div>
    </TemplateShell>
  );
}
