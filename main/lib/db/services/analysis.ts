import {
  ANALYSIS_TEMPLATES,
  CANVAS_SECTIONS,
  SUMBER_VALID,
  WIDGET_TYPES,
  runCocokkanIncome,
  runHitungEstimasiLaba,
  runRingkasanEksekutif,
  runStrategiHarga,
  type AnalysisTemplateId,
  type CanvasSection,
  type CanvasWidgetSpec,
  type WidgetType,
  type WorkspaceData,
} from "@/lib/analysis";
import { AppApiError } from "@/lib/api-error";
import { getDb } from "@/lib/db/client";
import { createOpenPendingAction } from "@/lib/db/repositories/actions";
import { appendAuditLog } from "@/lib/db/repositories/audit";
import {
  patchCanvasWidget,
  replaceCanvasWidgets,
} from "@/lib/db/repositories/canvas";
import { saveNewDatasetVersion } from "@/lib/db/repositories/datasets";
import { saveProductHppRow } from "@/lib/db/repositories/products";
import {
  loadWorkspaceData,
  lockWorkspace,
  type DbTx,
} from "@/lib/db/repositories/workspaces";

function collectSourceFileIds(
  ws: WorkspaceData,
  kinds: Array<"penjualan" | "income">,
): string[] {
  const ids: string[] = [];
  for (const f of ws.files) {
    if (f.status === "terpetakan" && kinds.includes(f.jenis)) {
      ids.push(f.id);
    }
  }
  return ids;
}

export async function seedDefaultSuggestedActionsInTx(
  tx: DbTx,
  ws: WorkspaceData,
): Promise<void> {
  const rekon = ws.datasets.rekonsiliasi;
  const strategi = ws.datasets.strategiHarga;

  if (rekon && rekon.tarifEfektifPersen !== ws.feeRule.persenPotongan) {
    await createOpenPendingAction(tx, {
      workspaceId: ws.workspaceId,
      kind: "perbarui_tarif_potongan",
      target: ws.feeRule.kanal,
      parameters: { persen_potongan: rekon.tarifEfektifPersen },
      reason: `Tarif potongan aktual rata-rata di income cair adalah ${rekon.tarifEfektifPersen}%, lebih tinggi dari asumsi awal ${ws.feeRule.persenPotongan}%.`,
      evidence: {
        tarif_lama_persen: ws.feeRule.persenPotongan,
        tarif_efektif_persen: rekon.tarifEfektifPersen,
        selisih_total_rp: rekon.total.selisihTotal,
      },
      preview: `Tarif potongan ${ws.feeRule.kanal}: ${ws.feeRule.persenPotongan}% -> ${rekon.tarifEfektifPersen}%`,
    });
  }

  const topiPlan = strategi?.perProduk.find(
    (item) => item.produk === "Topi" && item.statusHarga !== "sehat",
  );
  if (topiPlan) {
    await createOpenPendingAction(tx, {
      workspaceId: ws.workspaceId,
      kind: "usulkan_harga_baru",
      target: topiPlan.produk,
      parameters: { harga_baru: topiPlan.hargaRekomendasi },
      reason: `Pada tarif ${topiPlan.tarifDipakaiPersen}%, harga Rp${topiPlan.hargaSekarang.toLocaleString("id-ID")} memberi margin ${topiPlan.marginPersen}%. Harga rekomendasi Rp${topiPlan.hargaRekomendasi.toLocaleString("id-ID")} menjaga target margin ${strategi?.targetMarginPersen ?? 15}%.`,
      evidence: {
        hpp_rp: topiPlan.hpp,
        harga_lama_rp: topiPlan.hargaSekarang,
        harga_impas_rp: topiPlan.hargaImpas,
        harga_rekomendasi_rp: topiPlan.hargaRekomendasi,
      },
      preview: `Harga jual ${topiPlan.produk}: Rp${topiPlan.hargaSekarang.toLocaleString("id-ID")} -> Rp${topiPlan.hargaRekomendasi.toLocaleString("id-ID")}`,
    });
  }

  const temuanKritis = rekon?.temuan.find(
    (item) => item.klasifikasi === "potongan_lebih_besar",
  );
  if (temuanKritis) {
    await createOpenPendingAction(tx, {
      workspaceId: ws.workspaceId,
      kind: "buat_draf_komplain",
      target: temuanKritis.orderId,
      parameters: {
        selisih_rp: Math.abs(temuanKritis.selisih),
        ringkasan: `Permintaan rincian potongan pesanan ${temuanKritis.orderId} (${temuanKritis.produk}) dengan selisih Rp${Math.abs(temuanKritis.selisih).toLocaleString("id-ID")}.`,
      },
      reason: `Potongan aktual Rp${(temuanKritis.potonganAktual ?? 0).toLocaleString("id-ID")} melebihi estimasi Rp${temuanKritis.estimasiPotongan.toLocaleString("id-ID")}.`,
      evidence: {
        order_id: temuanKritis.orderId,
        estimasi_net_rp: temuanKritis.estimasiNet,
        aktual_net_rp: temuanKritis.aktualNet ?? 0,
        selisih_rp: temuanKritis.selisih,
      },
      preview: `Simpan draf komplain untuk ${temuanKritis.orderId}`,
    });
  }
}

export async function recomputeAllInTx(
  tx: DbTx,
  workspaceId: string,
  actorId: string,
  targetMarginPersen = 15,
): Promise<WorkspaceData> {
  const ws = await loadWorkspaceData(tx, workspaceId, { inTransaction: true });
  if (ws.salesRows.length === 0) {
    return ws;
  }

  const salesSources = collectSourceFileIds(ws, ["penjualan"]);
  const bothSources = collectSourceFileIds(ws, ["penjualan", "income"]);
  const baseParams = {
    fee_percent: ws.feeRule.persenPotongan,
    fixed_fee: ws.feeRule.biayaTetap,
    target_margin_persen: targetMarginPersen,
  };

  const est = runHitungEstimasiLaba(ws);
  if (est.ok) {
    const saved = await saveNewDatasetVersion(tx, {
      workspaceId,
      kind: "estimasi",
      parameters: baseParams,
      payload: est.dataset as unknown as Record<string, unknown>,
      sourceFileIds: salesSources,
      createdBy: actorId,
    });
    ws.datasets.estimasi = {
      ...est.dataset,
      versi: saved.version,
      createdAt: saved.createdAt.toISOString(),
    };
  }

  if (ws.datasets.estimasi && ws.incomeRows.length > 0) {
    const rekon = runCocokkanIncome(ws);
    if (rekon.ok) {
      const saved = await saveNewDatasetVersion(tx, {
        workspaceId,
        kind: "rekonsiliasi",
        parameters: baseParams,
        payload: rekon.dataset as unknown as Record<string, unknown>,
        sourceFileIds: bothSources,
        createdBy: actorId,
      });
      ws.datasets.rekonsiliasi = {
        ...rekon.dataset,
        versi: saved.version,
        createdAt: saved.createdAt.toISOString(),
      };
    }
  }

  if (ws.products.size > 0) {
    const strat = runStrategiHarga(ws, targetMarginPersen);
    if (strat.ok) {
      const saved = await saveNewDatasetVersion(tx, {
        workspaceId,
        kind: "strategi_harga",
        parameters: baseParams,
        payload: strat.dataset as unknown as Record<string, unknown>,
        sourceFileIds: salesSources,
        createdBy: actorId,
      });
      ws.datasets.strategiHarga = {
        ...strat.dataset,
        versi: saved.version,
        createdAt: saved.createdAt.toISOString(),
      };
    }
  }

  if (ws.datasets.estimasi) {
    const exec = runRingkasanEksekutif(ws);
    if (exec.ok) {
      const saved = await saveNewDatasetVersion(tx, {
        workspaceId,
        kind: "ringkasan_eksekutif",
        parameters: baseParams,
        payload: exec.dataset as unknown as Record<string, unknown>,
        sourceFileIds: bothSources,
        createdBy: actorId,
      });
      ws.datasets.ringkasanEksekutif = {
        ...exec.dataset,
        versi: saved.version,
        createdAt: saved.createdAt.toISOString(),
      };
    }
  }

  return ws;
}

export async function runEstimasiService(params: {
  workspaceId: string;
  actorId: string;
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const ws = await loadWorkspaceData(tx, params.workspaceId, {
      inTransaction: true,
    });
    const res = runHitungEstimasiLaba(ws);
    if (!res.ok) {
      return { ok: false as const, error: res.error };
    }
    const saved = await saveNewDatasetVersion(tx, {
      workspaceId: params.workspaceId,
      kind: "estimasi",
      parameters: {
        fee_percent: ws.feeRule.persenPotongan,
        fixed_fee: ws.feeRule.biayaTetap,
      },
      payload: res.dataset as unknown as Record<string, unknown>,
      sourceFileIds: collectSourceFileIds(ws, ["penjualan"]),
      createdBy: params.actorId,
    });
    return {
      ok: true as const,
      dataset: {
        ...res.dataset,
        versi: saved.version,
        createdAt: saved.createdAt.toISOString(),
      },
    };
  });
}

export async function runRekonsiliasiService(params: {
  workspaceId: string;
  actorId: string;
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const ws = await loadWorkspaceData(tx, params.workspaceId, {
      inTransaction: true,
    });
    const res = runCocokkanIncome(ws);
    if (!res.ok) {
      return { ok: false as const, error: res.error };
    }
    const saved = await saveNewDatasetVersion(tx, {
      workspaceId: params.workspaceId,
      kind: "rekonsiliasi",
      parameters: {
        fee_percent: ws.feeRule.persenPotongan,
        fixed_fee: ws.feeRule.biayaTetap,
      },
      payload: res.dataset as unknown as Record<string, unknown>,
      sourceFileIds: collectSourceFileIds(ws, ["penjualan", "income"]),
      createdBy: params.actorId,
    });
    return {
      ok: true as const,
      dataset: {
        ...res.dataset,
        versi: saved.version,
        createdAt: saved.createdAt.toISOString(),
      },
    };
  });
}

export async function applyTemplateService(params: {
  workspaceId: string;
  actorId: string;
  templateId: AnalysisTemplateId;
  targetMarginPersen?: number;
}) {
  const targetMargin = params.targetMarginPersen ?? 15;
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const ws = await loadWorkspaceData(tx, params.workspaceId, {
      inTransaction: true,
    });
    const def = ANALYSIS_TEMPLATES[params.templateId];
    const salesSources = collectSourceFileIds(ws, ["penjualan"]);
    const bothSources = collectSourceFileIds(ws, ["penjualan", "income"]);
    const baseParams = {
      fee_percent: ws.feeRule.persenPotongan,
      fixed_fee: ws.feeRule.biayaTetap,
      target_margin_persen: targetMargin,
    };

    if (!ws.datasets.estimasi && ws.salesRows.length > 0) {
      const est = runHitungEstimasiLaba(ws);
      if (est.ok) {
        const saved = await saveNewDatasetVersion(tx, {
          workspaceId: params.workspaceId,
          kind: "estimasi",
          parameters: baseParams,
          payload: est.dataset as unknown as Record<string, unknown>,
          sourceFileIds: salesSources,
          createdBy: params.actorId,
        });
        ws.datasets.estimasi = {
          ...est.dataset,
          versi: saved.version,
          createdAt: saved.createdAt.toISOString(),
        };
      }
    }

    if (
      !ws.datasets.rekonsiliasi &&
      ws.datasets.estimasi &&
      ws.incomeRows.length > 0
    ) {
      const rekon = runCocokkanIncome(ws);
      if (rekon.ok) {
        const saved = await saveNewDatasetVersion(tx, {
          workspaceId: params.workspaceId,
          kind: "rekonsiliasi",
          parameters: baseParams,
          payload: rekon.dataset as unknown as Record<string, unknown>,
          sourceFileIds: bothSources,
          createdBy: params.actorId,
        });
        ws.datasets.rekonsiliasi = {
          ...rekon.dataset,
          versi: saved.version,
          createdAt: saved.createdAt.toISOString(),
        };
      }
    }

    if (ws.products.size > 0) {
      const strat = runStrategiHarga(ws, targetMargin);
      if (strat.ok) {
        const saved = await saveNewDatasetVersion(tx, {
          workspaceId: params.workspaceId,
          kind: "strategi_harga",
          parameters: baseParams,
          payload: strat.dataset as unknown as Record<string, unknown>,
          sourceFileIds: salesSources,
          createdBy: params.actorId,
        });
        ws.datasets.strategiHarga = {
          ...strat.dataset,
          versi: saved.version,
          createdAt: saved.createdAt.toISOString(),
        };
      }
    }

    if (ws.datasets.estimasi) {
      const exec = runRingkasanEksekutif(ws);
      if (exec.ok) {
        const saved = await saveNewDatasetVersion(tx, {
          workspaceId: params.workspaceId,
          kind: "ringkasan_eksekutif",
          parameters: baseParams,
          payload: exec.dataset as unknown as Record<string, unknown>,
          sourceFileIds: bothSources,
          createdBy: params.actorId,
        });
        ws.datasets.ringkasanEksekutif = {
          ...exec.dataset,
          versi: saved.version,
          createdAt: saved.createdAt.toISOString(),
        };
      }
    }

    await seedDefaultSuggestedActionsInTx(tx, ws);
    await replaceCanvasWidgets(tx, params.workspaceId, def.id, def.widgets);

    return def;
  });
}

export async function runAnalisisBisnisService(params: {
  workspaceId: string;
  actorId: string;
  templateId: AnalysisTemplateId;
  targetMarginPersen?: number;
}) {
  const targetMargin = params.targetMarginPersen ?? 15;
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const ws = await recomputeAllInTx(
      tx,
      params.workspaceId,
      params.actorId,
      targetMargin,
    );
    if (!ws.datasets.estimasi) {
      return {
        ok: false as const,
        error:
          "Belum ada data penjualan yang siap dihitung atau HPP produk masih kosong.",
      };
    }

    // Reuse freshly computed datasets so each kind increments version strictly once.
    await seedDefaultSuggestedActionsInTx(tx, ws);
    const def = ANALYSIS_TEMPLATES[params.templateId];
    await replaceCanvasWidgets(tx, params.workspaceId, def.id, def.widgets);

    const hydrated = await loadWorkspaceData(tx, params.workspaceId, {
      inTransaction: true,
    });

    return {
      ok: true as const,
      template: def,
      workspace: hydrated,
    };
  });
}

export async function replaceCustomCanvasService(params: {
  workspaceId: string;
  actorId: string;
  widgets: Array<{
    id?: string;
    section: string;
    type: string;
    judul: string;
    sumber: string;
  }>;
}) {
  if (params.widgets.length === 0) {
    return {
      ok: false as const,
      error: "Berikan template_id atau daftar widgets yang valid.",
    };
  }

  const validated: CanvasWidgetSpec[] = [];
  for (let i = 0; i < params.widgets.length; i += 1) {
    const item = params.widgets[i];
    if (!CANVAS_SECTIONS.has(item.section as CanvasSection)) {
      return {
        ok: false as const,
        error: `Section "${item.section}" tidak dikenal.`,
      };
    }
    if (!WIDGET_TYPES.has(item.type as WidgetType)) {
      return {
        ok: false as const,
        error: `Tipe widget "${item.type}" tidak dikenal.`,
      };
    }
    if (!SUMBER_VALID.has(item.sumber)) {
      return {
        ok: false as const,
        error: `Sumber data "${item.sumber}" tidak terdaftar di SUMBER_VALID.`,
      };
    }
    validated.push({
      id: item.id ?? `w_custom_${i + 1}`,
      section: item.section as CanvasSection,
      type: item.type as WidgetType,
      judul: item.judul,
      sumber: item.sumber,
    });
  }

  const db = getDb();
  await db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    await replaceCanvasWidgets(tx, params.workspaceId, null, validated);
  });

  return { ok: true as const, widgets: validated };
}

export async function patchCanvasWidgetService(params: {
  workspaceId: string;
  actorId: string;
  widgetId: string;
  patch: { type?: WidgetType; judul?: string; sumber?: string };
}) {
  if (params.patch.type && !WIDGET_TYPES.has(params.patch.type)) {
    return {
      ok: false as const,
      error: `Tipe widget "${params.patch.type}" tidak valid.`,
    };
  }
  if (params.patch.sumber && !SUMBER_VALID.has(params.patch.sumber)) {
    return {
      ok: false as const,
      error: `Sumber "${params.patch.sumber}" tidak terdaftar.`,
    };
  }

  const db = getDb();
  try {
    const widget = await db.transaction(async (tx) => {
      await lockWorkspace(tx, params.workspaceId, params.actorId);
      return patchCanvasWidget(
        tx,
        params.workspaceId,
        params.widgetId,
        params.patch,
      );
    });
    return { ok: true as const, widget };
  } catch (err) {
    if (err instanceof AppApiError && err.status === 404) {
      return { ok: false as const, error: err.message };
    }
    throw err;
  }
}

export async function saveProductHppService(params: {
  workspaceId: string;
  actorId: string;
  items: Array<{ produk: string; hpp: number }>;
}) {
  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);
    const ws = await loadWorkspaceData(tx, params.workspaceId, {
      inTransaction: true,
    });
    const updated: string[] = [];

    for (const item of params.items) {
      const name = item.produk.trim();
      if (!name || !Number.isFinite(item.hpp) || item.hpp < 0) continue;
      const firstActiveRow = ws.salesRows.find(
        (r) => !r.excluded && r.produk === name,
      );
      const saved = await saveProductHppRow(tx, {
        workspaceId: params.workspaceId,
        name,
        hpp: item.hpp,
        fallbackSalePrice: firstActiveRow?.hargaSatuan ?? item.hpp,
      });
      updated.push(name);

      await appendAuditLog(tx, {
        workspaceId: params.workspaceId,
        actor: "user",
        actorId: params.actorId,
        action: "Simpan HPP produk",
        target: name,
        beforeValue: { hpp: saved.beforeHpp },
        afterValue: { hpp: saved.afterHpp },
      });
    }

    const refreshed = await loadWorkspaceData(tx, params.workspaceId, {
      inTransaction: true,
    });
    const hppMasihKosong: string[] = [];
    for (const row of refreshed.salesRows) {
      if (row.excluded) continue;
      const prod = refreshed.products.get(row.produk);
      if (!prod || prod.hpp === null || prod.hpp < 0) {
        if (!hppMasihKosong.includes(row.produk)) {
          hppMasihKosong.push(row.produk);
        }
      }
    }

    return { updated, hppMasihKosong };
  });
}
