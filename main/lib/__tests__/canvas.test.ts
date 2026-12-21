import { describe, expect, it } from "vitest";
import {
  detectCyclePath,
  resolveWorkspaceCanvas,
  type ResolvedComparisonData,
  type ResolvedInsightData,
  type ResolvedLineChartData,
  type ResolvedMetricCardData,
  type ResolvedSourceDetailData,
} from "@/lib/ai-ui/resolver";
import type { InputFieldData } from "@/lib/ai-ui/schemas";
import {
  computeAnalysisDatasets,
  runVerifikasiHasil,
  seedDemoWorkspace,
  type WorkspaceData,
} from "@/lib/analysis";

function baseDemoWorkspace(): WorkspaceData {
  const ws = seedDemoWorkspace(`canvas_test_${Date.now()}_${Math.random()}`);
  computeAnalysisDatasets(ws, 15);
  return ws;
}

describe("multi-frame canvas resolver and DAG link propagation", () => {
  it("resolves all 4 new deterministic sources accurately", () => {
    const ws = baseDemoWorkspace();
    const now = new Date().toISOString();
    ws.canvases = [
      { id: "f1", nama: "Utama", deskripsi: null, urutan: 0, createdAt: now, updatedAt: now },
    ];
    ws.canvasComponents = [
      {
        id: "c_line",
        canvasId: "f1",
        componentType: "line_chart",
        title: "Tren Omzet Harian",
        sourceKey: "penjualan.tren_harian",
        props: {},
        inputValue: null,
        urutan: 0,
        ukuran: "setengah",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "c_cmp",
        canvasId: "f1",
        componentType: "comparison",
        title: "Estimasi vs Aktual",
        sourceKey: "rekonsiliasi.perbandingan",
        props: {},
        inputValue: null,
        urutan: 1,
        ukuran: "setengah",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "c_ins",
        canvasId: "f1",
        componentType: "insight",
        title: "Narasi Eksekutif",
        sourceKey: "eksekutif.narasi",
        props: {},
        inputValue: null,
        urutan: 2,
        ukuran: "setengah",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "c_src",
        canvasId: "f1",
        componentType: "source_detail",
        title: "Sumber & Verifikasi",
        sourceKey: "provenance.workspace",
        props: {},
        inputValue: null,
        urutan: 3,
        ukuran: "penuh",
        createdAt: now,
        updatedAt: now,
      },
    ];

    const selfCheck = runVerifikasiHasil(ws, "rekonsiliasi");
    const snap = resolveWorkspaceCanvas(ws, selfCheck);
    expect(snap.components).toHaveLength(4);

    const lineData = snap.components[0].data as ResolvedLineChartData;
    expect(snap.components[0].status).toBe("ready");
    expect(lineData.labels).toEqual(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-14"]);
    expect(lineData.series[0].values).toEqual([150000, 65000, 100000, 85000]);

    const cmpData = snap.components[1].data as ResolvedComparisonData;
    expect(snap.components[1].status).toBe("ready");
    expect(cmpData.leftLabel).toBe("Estimasi Net");
    expect(cmpData.rightLabel).toBe("Aktual Cair");
    expect(cmpData.status).toBe("bahaya");

    const insData = snap.components[2].data as ResolvedInsightData;
    expect(snap.components[2].status).toBe("ready");
    expect(insData.summary).toContain("Margin bersih estimasi");
    expect(insData.evidenceRef).toContain("estimasi");

    const srcData = snap.components[3].data as ResolvedSourceDetailData;
    expect(snap.components[3].status).toBe("ready");
    expect(srcData.datasetVersion).toContain("estimasi v1");
    expect(srcData.selfCheck?.lulus).toBe(true);
  });

  it("propagates chained input_field -> mirror -> metric_card and comparison overrides", () => {
    const ws = baseDemoWorkspace();
    const now = new Date().toISOString();
    ws.canvases = [
      { id: "f1", nama: "Simulasi", deskripsi: null, urutan: 0, createdAt: now, updatedAt: now },
      { id: "f2", nama: "Hasil", deskripsi: null, urutan: 1, createdAt: now, updatedAt: now },
    ];
    ws.canvasComponents = [
      {
        id: "in_src",
        canvasId: "f1",
        componentType: "input_field",
        title: "Target Margin",
        sourceKey: null,
        props: { input_type: "number", unit: "persen", min: 0, max: 100 },
        inputValue: 25,
        urutan: 0,
        ukuran: "sepertiga",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "in_mirror",
        canvasId: "f2",
        componentType: "input_field",
        title: "Mirror Margin",
        sourceKey: null,
        props: { input_type: "number", unit: "persen" },
        inputValue: 99,
        urutan: 0,
        ukuran: "sepertiga",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "mc_target",
        canvasId: "f2",
        componentType: "metric_card",
        title: "Kartu Target",
        sourceKey: null,
        props: { unit: "persen" },
        inputValue: null,
        urutan: 1,
        ukuran: "sepertiga",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "in_right",
        canvasId: "f1",
        componentType: "input_field",
        title: "Skenario Kanan",
        sourceKey: null,
        props: { input_type: "number", unit: "persen" },
        inputValue: 35,
        urutan: 1,
        ukuran: "sepertiga",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "cmp_margin",
        canvasId: "f2",
        componentType: "comparison",
        title: "Target vs Skenario",
        sourceKey: null,
        props: { unit: "persen" },
        inputValue: null,
        urutan: 2,
        ukuran: "setengah",
        createdAt: now,
        updatedAt: now,
      },
    ];
    ws.canvasLinks = [
      {
        id: "l1",
        sourceComponentId: "in_src",
        sourcePort: "value",
        targetComponentId: "in_mirror",
        targetPort: "value",
        createdAt: now,
      },
      {
        id: "l2",
        sourceComponentId: "in_mirror",
        sourcePort: "value",
        targetComponentId: "mc_target",
        targetPort: "value",
        createdAt: now,
      },
      {
        id: "l3",
        sourceComponentId: "in_src",
        sourcePort: "value",
        targetComponentId: "cmp_margin",
        targetPort: "left_value",
        createdAt: now,
      },
      {
        id: "l4",
        sourceComponentId: "in_right",
        sourcePort: "value",
        targetComponentId: "cmp_margin",
        targetPort: "right_value",
        createdAt: now,
      },
    ];

    const snap = resolveWorkspaceCanvas(ws, null);
    const mirror = snap.components.find((c) => c.id === "in_mirror")!;
    expect(mirror.read_only).toBe(true);
    expect((mirror.data as InputFieldData).value).toBe(25);
    expect(mirror.linked_from?.component_id).toBe("in_src");

    const card = snap.components.find((c) => c.id === "mc_target")!;
    expect(card.status).toBe("ready");
    const cardData = card.data as ResolvedMetricCardData;
    expect(cardData.nilai).toBe(25);
    expect(cardData.nilaiDariLink).toBe(true);

    const cmp = snap.components.find((c) => c.id === "cmp_margin")!;
    expect(cmp.status).toBe("ready");
    const cmpData = cmp.data as ResolvedComparisonData;
    expect(cmpData.leftValue).toBe(25);
    expect(cmpData.rightValue).toBe(35);
    expect(cmpData.differenceLabel).toBe("Selisih +10%");
    expect(cmpData.status).toBe("positif");

    expect(snap.links[0].source_canvas_id).toBe("f1");
    expect(snap.links[0].target_canvas_id).toBe("f2");
  });

  it("keeps empty state (never 0) when linked input_value is null or dataset is missing", () => {
    const ws = seedDemoWorkspace(`canvas_empty_${Date.now()}`);
    const now = new Date().toISOString();
    ws.canvases = [
      { id: "f1", nama: "Kosong", deskripsi: null, urutan: 0, createdAt: now, updatedAt: now },
    ];
    ws.canvasComponents = [
      {
        id: "in_null",
        canvasId: "f1",
        componentType: "input_field",
        title: "Kosong",
        sourceKey: null,
        props: { input_type: "number", unit: "persen" },
        inputValue: null,
        urutan: 0,
        ukuran: "sepertiga",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "mc_null",
        canvasId: "f1",
        componentType: "metric_card",
        title: "Kartu Kosong",
        sourceKey: null,
        props: { unit: "persen" },
        inputValue: null,
        urutan: 1,
        ukuran: "sepertiga",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "mc_no_ds",
        canvasId: "f1",
        componentType: "metric_card",
        title: "Tanpa Dataset",
        sourceKey: "estimasi.total",
        props: {},
        inputValue: null,
        urutan: 2,
        ukuran: "sepertiga",
        createdAt: now,
        updatedAt: now,
      },
    ];
    ws.canvasLinks = [
      {
        id: "l_null",
        sourceComponentId: "in_null",
        sourcePort: "value",
        targetComponentId: "mc_null",
        targetPort: "value",
        createdAt: now,
      },
    ];

    const snap = resolveWorkspaceCanvas(ws, null);
    const mcNull = snap.components.find((c) => c.id === "mc_null")!;
    expect(mcNull.status).toBe("empty");
    expect((mcNull.data as ResolvedMetricCardData).nilai).toBeNull();

    const mcNoDs = snap.components.find((c) => c.id === "mc_no_ds")!;
    expect(mcNoDs.status).toBe("empty");
  });

  it("detects direct and transitive cycles accurately and marks cyclic nodes as error", () => {
    const links = [
      { sourceComponentId: "a", targetComponentId: "b" },
      { sourceComponentId: "b", targetComponentId: "c" },
    ];
    expect(detectCyclePath(links, "a", "a")).toBe(true);
    expect(detectCyclePath(links, "c", "a")).toBe(true);
    expect(detectCyclePath(links, "c", "d")).toBe(false);

    const ws = seedDemoWorkspace(`canvas_cycle_${Date.now()}`);
    const now = new Date().toISOString();
    ws.canvases = [
      { id: "f1", nama: "Cycle", deskripsi: null, urutan: 0, createdAt: now, updatedAt: now },
    ];
    ws.canvasComponents = [
      {
        id: "a",
        canvasId: "f1",
        componentType: "input_field",
        title: "A",
        sourceKey: null,
        props: { input_type: "number" },
        inputValue: 1,
        urutan: 0,
        ukuran: "sepertiga",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "b",
        canvasId: "f1",
        componentType: "input_field",
        title: "B",
        sourceKey: null,
        props: { input_type: "number" },
        inputValue: 2,
        urutan: 1,
        ukuran: "sepertiga",
        createdAt: now,
        updatedAt: now,
      },
    ];
    ws.canvasLinks = [
      { id: "l1", sourceComponentId: "a", sourcePort: "value", targetComponentId: "b", targetPort: "value", createdAt: now },
      { id: "l2", sourceComponentId: "b", sourcePort: "value", targetComponentId: "a", targetPort: "value", createdAt: now },
    ];

    const snap = resolveWorkspaceCanvas(ws, null);
    expect(snap.components[0].status).toBe("error");
    expect(snap.components[1].status).toBe("error");
  });
});
