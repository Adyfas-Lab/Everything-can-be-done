import { createHash } from "node:crypto";
import type {
  ActionJenis,
  AuditLogEntry,
  FeeRule,
  IncomeRow,
  PendingAction,
  ProductMaster,
  SalesRow,
  WorkspaceData,
} from "./types";

const globalForStore = globalThis as typeof globalThis & {
  __athenaWorkspaceStore?: Map<string, WorkspaceData>;
};

const workspaceStore =
  globalForStore.__athenaWorkspaceStore ?? new Map<string, WorkspaceData>();
if (process.env.NODE_ENV !== "production") {
  globalForStore.__athenaWorkspaceStore = workspaceStore;
}

function hashSalesRow(row: Omit<SalesRow, "id" | "rowHash" | "isDuplicate" | "excluded">): string {
  return createHash("sha256")
    .update(
      `${row.orderId}|${row.produk}|${row.qty}|${row.hargaSatuan}|${row.tanggal}|${row.status}`,
    )
    .digest("hex")
    .slice(0, 16);
}

function defaultFeeRule(): FeeRule {
  return {
    kanal: "Marketplace Default",
    persenPotongan: 8,
    biayaTetap: 0,
    updatedAt: new Date().toISOString(),
  };
}

export function getOrCreateWorkspace(workspaceId = "default"): WorkspaceData {
  const key = workspaceId.trim() || "default";
  const existing = workspaceStore.get(key);
  if (existing) {
    return existing;
  }

  const created: WorkspaceData = {
    workspaceId: key,
    feeRule: defaultFeeRule(),
    products: new Map<string, ProductMaster>(),
    salesRows: [],
    incomeRows: [],
    files: [],
    datasets: {},
    canvases: [],
    canvasComponents: [],
    canvasLinks: [],
    canvasForms: [],
    pendingActions: [],
    approvalDecisions: new Map(),
    auditLogs: [],
    drafts: [],
  };
  workspaceStore.set(key, created);
  return created;
}

export function seedDemoWorkspace(workspaceId = "default"): WorkspaceData {
  const key = workspaceId.trim() || "default";
  const ws = getOrCreateWorkspace(key);

  ws.feeRule = defaultFeeRule();
  ws.products = new Map<string, ProductMaster>([
    ["Kaos Polos", { nama: "Kaos Polos", hpp: 35000, hargaJual: 75000 }],
    ["Topi", { nama: "Topi", hpp: 45000, hargaJual: 50000 }],
    ["Tote Bag", { nama: "Tote Bag", hpp: 25000, hargaJual: 65000 }],
    ["Tumbler", { nama: "Tumbler", hpp: 42000, hargaJual: 85000 }],
  ]);

  const rawSales: Array<Omit<SalesRow, "id" | "rowHash" | "isDuplicate" | "excluded">> = [
    {
      orderId: "INV-001",
      produk: "Kaos Polos",
      qty: 2,
      hargaSatuan: 75000,
      tanggal: "2026-12-10",
      status: "selesai",
    },
    // Intentional duplicate row to exercise deduplication & self-check conservation.
    {
      orderId: "INV-001",
      produk: "Kaos Polos",
      qty: 2,
      hargaSatuan: 75000,
      tanggal: "2026-12-10",
      status: "selesai",
    },
    {
      orderId: "INV-002",
      produk: "Tote Bag",
      qty: 1,
      hargaSatuan: 65000,
      tanggal: "2026-12-11",
      status: "selesai",
    },
    {
      orderId: "INV-003",
      produk: "Topi",
      qty: 2,
      hargaSatuan: 50000,
      tanggal: "2026-12-12",
      status: "selesai",
    },
    {
      orderId: "INV-004",
      produk: "Tumbler",
      qty: 1,
      hargaSatuan: 85000,
      tanggal: "2026-12-14",
      status: "diproses",
    },
  ];

  const seenHashes = new Set<string>();
  ws.salesRows = rawSales.map((row, idx) => {
    const rowHash = hashSalesRow(row);
    const isDuplicate = seenHashes.has(rowHash);
    seenHashes.add(rowHash);
    return {
      ...row,
      id: `sr_${idx + 1}`,
      rowHash,
      isDuplicate,
      excluded: isDuplicate,
    };
  });

  const rawIncome: IncomeRow[] = [
    {
      id: "ir_1",
      orderId: "INV-001",
      jumlahBersih: 135000,
      potonganTotal: 15000,
      tanggalCair: "2026-12-13",
    },
    {
      id: "ir_2",
      orderId: "INV-002",
      jumlahBersih: 59800,
      potonganTotal: 5200,
      tanggalCair: "2026-12-14",
    },
    {
      id: "ir_3",
      orderId: "INV-003",
      jumlahBersih: 89000,
      potonganTotal: 11000,
      tanggalCair: "2026-12-15",
    },
  ];
  ws.incomeRows = rawIncome;
  ws.files = [];

  ws.datasets = {};
  ws.pendingActions = [];
  ws.approvalDecisions = new Map();
  ws.auditLogs = [];
  ws.drafts = [];

  return ws;
}

export function getWorkspaceGuardContext(workspaceId = "default") {
  const ws = getOrCreateWorkspace(workspaceId);
  const hppKosong: string[] = [];
  for (const row of ws.salesRows) {
    if (row.excluded) continue;
    const prod = ws.products.get(row.produk);
    if (!prod || prod.hpp === null || prod.hpp < 0) {
      if (!hppKosong.includes(row.produk)) {
        hppKosong.push(row.produk);
      }
    }
  }

  return {
    workspaceId: ws.workspaceId,
    hppKosong,
    adaEstimasi: Boolean(ws.datasets.estimasi),
    decisionFor: (actionId: string) => {
      const dec = ws.approvalDecisions.get(actionId);
      return dec ? { status: dec.decision } : null;
    },
  };
}

export function createPendingAction(
  ws: WorkspaceData,
  input: {
    jenis: ActionJenis;
    target: string;
    parameter: Record<string, string | number>;
    alasan: string;
    bukti: Record<string, string | number>;
    preview?: string;
  },
): PendingAction {
  const existing = ws.pendingActions.find(
    (item) =>
      item.status === "diusulkan" &&
      item.jenis === input.jenis &&
      item.target === input.target,
  );
  if (existing) {
    return existing;
  }

  const id = `act_${ws.pendingActions.length + 1}_${crypto.randomUUID().slice(0, 6)}`;
  const preview =
    input.preview ??
    (input.jenis === "perbarui_tarif_potongan"
      ? `Tarif potongan ${input.target}: ${ws.feeRule.persenPotongan}% -> ${input.parameter.persen_potongan ?? input.parameter.persenPotongan}%`
      : input.jenis === "usulkan_harga_baru"
        ? `Harga jual ${input.target}: Rp${ws.products.get(input.target)?.hargaJual.toLocaleString("id-ID") ?? 0} -> Rp${Number(input.parameter.harga_baru ?? input.parameter.hargaJual ?? 0).toLocaleString("id-ID")}`
        : `Simpan draf komplain untuk ${input.target}`);

  const action: PendingAction = {
    id,
    jenis: input.jenis,
    target: input.target,
    parameter: input.parameter,
    alasan: input.alasan,
    bukti: input.bukti,
    preview,
    status: "diusulkan",
    createdAt: new Date().toISOString(),
  };
  ws.pendingActions.unshift(action);
  return action;
}

export function seedDefaultSuggestedActions(ws: WorkspaceData): void {
  if (ws.pendingActions.length > 0) {
    return;
  }

  const rekon = ws.datasets.rekonsiliasi;
  const strategi = ws.datasets.strategiHarga;

  if (rekon && rekon.tarifEfektifPersen !== ws.feeRule.persenPotongan) {
    createPendingAction(ws, {
      jenis: "perbarui_tarif_potongan",
      target: ws.feeRule.kanal,
      parameter: { persen_potongan: rekon.tarifEfektifPersen },
      alasan: `Tarif potongan aktual rata-rata di income cair adalah ${rekon.tarifEfektifPersen}%, lebih tinggi dari asumsi awal ${ws.feeRule.persenPotongan}%.`,
      bukti: {
        tarif_lama_persen: ws.feeRule.persenPotongan,
        tarif_efektif_persen: rekon.tarifEfektifPersen,
        selisih_total_rp: rekon.total.selisihTotal,
      },
    });
  }

  const topiPlan = strategi?.perProduk.find(
    (item) => item.produk === "Topi" && item.statusHarga !== "sehat",
  );
  if (topiPlan) {
    createPendingAction(ws, {
      jenis: "usulkan_harga_baru",
      target: topiPlan.produk,
      parameter: { harga_baru: topiPlan.hargaRekomendasi },
      alasan: `Pada tarif ${topiPlan.tarifDipakaiPersen}%, harga Rp${topiPlan.hargaSekarang.toLocaleString("id-ID")} memberi margin ${topiPlan.marginPersen}%. Harga rekomendasi Rp${topiPlan.hargaRekomendasi.toLocaleString("id-ID")} menjaga target margin ${strategi?.targetMarginPersen ?? 15}%.`,
      bukti: {
        hpp_rp: topiPlan.hpp,
        harga_lama_rp: topiPlan.hargaSekarang,
        harga_impas_rp: topiPlan.hargaImpas,
        harga_rekomendasi_rp: topiPlan.hargaRekomendasi,
      },
    });
  }

  const temuanKritis = rekon?.temuan.find(
    (item) => item.klasifikasi === "potongan_lebih_besar",
  );
  if (temuanKritis) {
    createPendingAction(ws, {
      jenis: "buat_draf_komplain",
      target: temuanKritis.orderId,
      parameter: {
        selisih_rp: Math.abs(temuanKritis.selisih),
        ringkasan: `Permintaan rincian potongan pesanan ${temuanKritis.orderId} (${temuanKritis.produk}) dengan selisih Rp${Math.abs(temuanKritis.selisih).toLocaleString("id-ID")}.`,
      },
      alasan: `Potongan aktual Rp${(temuanKritis.potonganAktual ?? 0).toLocaleString("id-ID")} melebihi estimasi Rp${temuanKritis.estimasiPotongan.toLocaleString("id-ID")}.`,
      bukti: {
        order_id: temuanKritis.orderId,
        estimasi_net_rp: temuanKritis.estimasiNet,
        aktual_net_rp: temuanKritis.aktualNet ?? 0,
        selisih_rp: temuanKritis.selisih,
      },
    });
  }
}

function readNumericParam(
  params: Record<string, string | number>,
  keys: string[],
): number | null {
  for (const key of keys) {
    const val = params[key];
    if (typeof val === "number" && Number.isFinite(val)) {
      return val;
    }
    if (typeof val === "string" && val.trim() !== "") {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return null;
}

export function decidePendingAction(
  ws: WorkspaceData,
  actionId: string,
  decision: "setuju" | "ubah" | "tolak",
  parameterFinal?: Record<string, string | number>,
  catatan?: string,
): { ok: true; action: PendingAction; audit?: AuditLogEntry } | { ok: false; error: string } {
  const action = ws.pendingActions.find((item) => item.id === actionId);
  if (!action) {
    return { ok: false, error: `Usulan ${actionId} tidak ditemukan.` };
  }
  if (ws.approvalDecisions.has(actionId) || action.status !== "diusulkan") {
    return {
      ok: false,
      error: `Usulan ${actionId} sudah memiliki keputusan final (${action.status}).`,
    };
  }

  const effectiveParams: Record<string, string | number> =
    decision === "ubah" && parameterFinal
      ? { ...action.parameter, ...parameterFinal }
      : { ...action.parameter };

  if (decision === "tolak") {
    ws.approvalDecisions.set(actionId, {
      id: `dec_${crypto.randomUUID().slice(0, 8)}`,
      actionId,
      decision,
      catatan,
      decidedAt: new Date().toISOString(),
    });
    action.status = "ditolak";
    action.catatan = catatan;
    const audit: AuditLogEntry = {
      id: `aud_${ws.auditLogs.length + 1}_${crypto.randomUUID().slice(0, 5)}`,
      actor: "user",
      aksi: `Tolak usulan ${action.jenis}`,
      target: action.target,
      sebelum: { status: "diusulkan" },
      sesudah: { status: "ditolak", catatan: catatan ?? null },
      refActionId: action.id,
      createdAt: new Date().toISOString(),
    };
    ws.auditLogs.unshift(audit);
    return { ok: true, action, audit };
  }

  let beforeSnapshot: Record<string, unknown> = {};
  let afterSnapshot: Record<string, unknown> = {};
  let undoSnapshot: AuditLogEntry["undoSnapshot"];

  if (action.jenis === "perbarui_tarif_potongan") {
    const nextRate = readNumericParam(effectiveParams, [
      "persen_potongan",
      "persenPotongan",
    ]);
    if (nextRate === null || nextRate < 0 || nextRate > 80) {
      return {
        ok: false,
        error: "Tarif potongan harus berupa angka antara 0% sampai 80%.",
      };
    }
    beforeSnapshot = { persenPotongan: ws.feeRule.persenPotongan };
    undoSnapshot = {
      kind: "fee_rule",
      target: ws.feeRule.kanal,
      previousValue: { persenPotongan: ws.feeRule.persenPotongan },
    };
    ws.feeRule = {
      ...ws.feeRule,
      persenPotongan: nextRate,
      updatedAt: new Date().toISOString(),
    };
    afterSnapshot = { persenPotongan: nextRate };
  } else if (action.jenis === "usulkan_harga_baru") {
    const nextPrice = readNumericParam(effectiveParams, [
      "harga_baru",
      "hargaJual",
    ]);
    const prod = ws.products.get(action.target);
    if (!prod) {
      return {
        ok: false,
        error: `Produk "${action.target}" tidak ditemukan di master produk.`,
      };
    }
    if (nextPrice === null || nextPrice <= 0) {
      return { ok: false, error: "Harga baru harus lebih besar dari 0." };
    }
    beforeSnapshot = { hargaJual: prod.hargaJual };
    undoSnapshot = {
      kind: "product_price",
      target: prod.nama,
      previousValue: { hargaJual: prod.hargaJual },
    };
    prod.hargaSebelumnya = prod.hargaJual;
    prod.hargaJual = Math.round(nextPrice);
    afterSnapshot = { hargaJual: prod.hargaJual };
  } else if (action.jenis === "buat_draf_komplain") {
    const draftId = `drf_${ws.drafts.length + 1}`;
    const isi = String(
      effectiveParams.ringkasan ??
        `Draf komplain selisih untuk ${action.target}: ${action.alasan}`,
    );
    ws.drafts.unshift({
      id: draftId,
      target: action.target,
      isi,
      createdAt: new Date().toISOString(),
    });
    beforeSnapshot = { draftCount: ws.drafts.length - 1 };
    afterSnapshot = { draftId, target: action.target, isi };
    undoSnapshot = {
      kind: "draft",
      target: draftId,
      previousValue: { draftId },
    };
  }

  ws.approvalDecisions.set(actionId, {
    id: `dec_${crypto.randomUUID().slice(0, 8)}`,
    actionId,
    decision,
    parameterFinal: effectiveParams,
    catatan,
    decidedAt: new Date().toISOString(),
  });

  action.status = "diterapkan";
  action.parameterFinal = effectiveParams;
  action.appliedAt = new Date().toISOString();
  action.catatan = catatan;

  const audit: AuditLogEntry = {
    id: `aud_${ws.auditLogs.length + 1}_${crypto.randomUUID().slice(0, 5)}`,
    actor: "sistem",
    aksi: `Terapkan ${action.jenis} (${decision})`,
    target: action.target,
    sebelum: beforeSnapshot,
    sesudah: afterSnapshot,
    refActionId: action.id,
    undoSnapshot,
    createdAt: new Date().toISOString(),
  };
  ws.auditLogs.unshift(audit);

  return { ok: true, action, audit };
}

export function undoAuditEntry(
  ws: WorkspaceData,
  auditId: string,
): { ok: true; undoLog: AuditLogEntry } | { ok: false; error: string } {
  const entry = ws.auditLogs.find((item) => item.id === auditId);
  if (!entry) {
    return { ok: false, error: `Audit ${auditId} tidak ditemukan.` };
  }
  if (!entry.undoSnapshot) {
    return { ok: false, error: "Entri audit ini tidak memiliki snapshot undo." };
  }
  if (entry.undoneAt) {
    return { ok: false, error: "Entri audit ini sudah pernah dibatalkan (undo)." };
  }

  let beforeVal: Record<string, unknown> = {};
  let afterVal: Record<string, unknown> = {};

  if (entry.undoSnapshot.kind === "fee_rule") {
    const prevRate = Number(entry.undoSnapshot.previousValue.persenPotongan);
    beforeVal = { persenPotongan: ws.feeRule.persenPotongan };
    ws.feeRule = {
      ...ws.feeRule,
      persenPotongan: prevRate,
      updatedAt: new Date().toISOString(),
    };
    afterVal = { persenPotongan: prevRate };
  } else if (entry.undoSnapshot.kind === "product_price") {
    const prod = ws.products.get(entry.undoSnapshot.target);
    if (!prod) {
      return { ok: false, error: "Produk target undo tidak ditemukan." };
    }
    const prevPrice = Number(entry.undoSnapshot.previousValue.hargaJual);
    beforeVal = { hargaJual: prod.hargaJual };
    prod.hargaJual = prevPrice;
    afterVal = { hargaJual: prevPrice };
  } else if (entry.undoSnapshot.kind === "draft") {
    const draftId = String(entry.undoSnapshot.previousValue.draftId);
    const draft = ws.drafts.find((d) => d.id === draftId);
    beforeVal = { draftId, archived: draft?.archived ?? false };
    if (draft) {
      draft.archived = true;
    }
    afterVal = { draftId, archived: true };
  }

  entry.undoneAt = new Date().toISOString();
  if (entry.refActionId) {
    const related = ws.pendingActions.find((a) => a.id === entry.refActionId);
    if (related && related.status === "diterapkan") {
      related.status = "dibatalkan";
    }
  }

  const undoLog: AuditLogEntry = {
    id: `aud_${ws.auditLogs.length + 1}_${crypto.randomUUID().slice(0, 5)}`,
    actor: "user",
    aksi: `Undo: ${entry.aksi}`,
    target: entry.target,
    sebelum: beforeVal,
    sesudah: afterVal,
    refActionId: entry.refActionId,
    createdAt: new Date().toISOString(),
  };
  ws.auditLogs.unshift(undoLog);

  return { ok: true, undoLog };
}

export function saveProductHpp(
  ws: WorkspaceData,
  items: Array<{ produk: string; hpp: number }>,
): { updated: string[]; hppMasihKosong: string[] } {
  const updated: string[] = [];

  for (const item of items) {
    const nama = item.produk.trim();
    if (!nama || !Number.isFinite(item.hpp) || item.hpp < 0) continue;

    const existing = ws.products.get(nama);
    const prevHpp = existing?.hpp ?? null;
    const roundedHpp = Math.round(item.hpp);

    if (existing) {
      existing.hpp = roundedHpp;
    } else {
      const sampleRow = ws.salesRows.find(
        (r) => !r.excluded && r.produk === nama,
      );
      ws.products.set(nama, {
        nama,
        hpp: roundedHpp,
        hargaJual: sampleRow?.hargaSatuan ?? roundedHpp,
      });
    }

    updated.push(nama);
    ws.auditLogs.unshift({
      id: `aud_${ws.auditLogs.length + 1}_${crypto.randomUUID().slice(0, 5)}`,
      actor: "user",
      aksi: "Simpan HPP produk",
      target: nama,
      sebelum: { hpp: prevHpp },
      sesudah: { hpp: roundedHpp },
      createdAt: new Date().toISOString(),
    });
  }

  const hppMasihKosong: string[] = [];
  for (const row of ws.salesRows) {
    if (row.excluded) continue;
    const prod = ws.products.get(row.produk);
    if (!prod || prod.hpp === null || prod.hpp < 0) {
      if (!hppMasihKosong.includes(row.produk)) {
        hppMasihKosong.push(row.produk);
      }
    }
  }

  return { updated, hppMasihKosong };
}
