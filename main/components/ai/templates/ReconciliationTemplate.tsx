"use client";

import { ActionProposalWidget } from "@/components/ai/widgets/ActionProposalWidget";
import { ComparisonWidget } from "@/components/ai/widgets/ComparisonWidget";
import { DataTable } from "@/components/ai/widgets/DataTable";
import { FindingListWidget } from "@/components/ai/widgets/FindingListWidget";
import { MetricCard } from "@/components/ai/widgets/MetricCard";
import type { FindingItem } from "@/lib/ai-ui/schemas";
import { TemplateShell, type TemplateComponentProps } from "./TemplateLayout";

export function ReconciliationTemplate({
  snapshot,
  onDecide,
  busyActionId,
}: TemplateComponentProps) {
  const canvasWidgets = snapshot?.canvas ?? [];
  const rekonCard = canvasWidgets.find(
    (w) => w.sumber === "rekonsiliasi.selisih_total",
  );
  const subMetrics =
    rekonCard?.type === "kartu" ? rekonCard.data.subMetrics ?? [] : [];

  const aktualCair =
    subMetrics.find((m) => m.label.toLowerCase().includes("aktual"))?.nilai ??
    8120000;
  const selisih =
    subMetrics.find((m) => m.label.toLowerCase().includes("selisih"))?.nilai ??
    -420000;
  const estimasiNet = aktualCair - selisih;
  const danaBelumCair =
    subMetrics.find((m) => m.label.toLowerCase().includes("tertahan"))?.nilai ??
    620000;

  const orderTable = canvasWidgets.find(
    (w) => w.type === "tabel" && w.sumber === "rekonsiliasi.per_pesanan",
  );
  const temuanTable = canvasWidgets.find(
    (w) => w.type === "tabel" && w.sumber === "rekonsiliasi.temuan",
  );

  const findings: FindingItem[] =
    temuanTable?.type === "tabel"
      ? temuanTable.data.baris.map((row, idx) => ({
          id: `rek-finding-${idx}`,
          label: `${String(row.orderId ?? "-")} · ${String(row.produk ?? "-")}`,
          category: String(row.klasifikasi ?? "").replaceAll("_", " "),
          severity:
            String(row.klasifikasi) === "potongan_lebih_besar"
              ? "tinggi"
              : "sedang",
          detail: String(row.dugaanPenyebab ?? "Selisih pencairan"),
          amount: typeof row.selisih === "number" ? row.selisih : undefined,
          unit: "rupiah",
        }))
      : [];

  return (
    <TemplateShell
      title="Rekonsiliasi & audit selisih dana"
      description="Pencocokan estimasi bersih dengan pencairan aktual marketplace per nomor pesanan."
      selfCheck={snapshot?.selfCheck}
    >
      <div className="col-span-1 md:col-span-8 lg:col-span-8">
        <ComparisonWidget
          title="Estimasi vs aktual"
          leftLabel="Estimasi net"
          leftValue={estimasiNet}
          rightLabel="Aktual cair"
          rightValue={aktualCair}
          unit="rupiah"
          differenceLabel={
            selisih < 0 ? "Potongan lebih besar" : "Sesuai estimasi"
          }
          status={selisih < 0 ? "bahaya" : "positif"}
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-4">
        <MetricCard
          title="Dana belum cair"
          value={danaBelumCair}
          unit="rupiah"
          subtitle="Pesanan belum masuk mutasi"
          status={danaBelumCair > 0 ? "waspada" : "positif"}
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-12">
        <DataTable
          title="Rekonsiliasi per order"
          columns={
            orderTable?.type === "tabel"
              ? orderTable.data.kolom
              : [
                  { key: "orderId", label: "ID pesanan", format: "text" },
                  { key: "produk", label: "Produk", format: "text" },
                  { key: "estimasiNet", label: "Estimasi net", format: "rupiah" },
                  { key: "aktualNet", label: "Aktual cair", format: "rupiah" },
                  { key: "selisih", label: "Selisih", format: "rupiah" },
                ]
          }
          rows={orderTable?.type === "tabel" ? orderTable.data.baris : []}
        />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-6">
        <FindingListWidget title="Penyebab selisih" items={findings} />
      </div>

      <div className="col-span-1 md:col-span-8 lg:col-span-6">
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
