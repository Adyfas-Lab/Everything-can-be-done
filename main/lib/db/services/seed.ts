import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import {
  applyTemplateToWorkspace,
  type WorkspaceData,
} from "@/lib/analysis";
import {
  canvases,
  canvasWidgets,
  datasets,
  feeRules,
  fileMappings,
  files,
  incomeRows,
  pendingActions,
  products,
  salesRows,
} from "@/lib/db/schema";
import type { getDb } from "@/lib/db/client";

type DbTx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function rowHash16(input: string): string {
  return sha256Hex(input).slice(0, 16);
}

export async function isWorkspaceEmpty(
  tx: DbTx,
  workspaceId: string,
): Promise<boolean> {
  const [counts] = await tx
    .select({
      filesCount: sql<string>`(select count(*) from files where workspace_id = ${workspaceId})`,
      salesCount: sql<string>`(select count(*) from sales_rows where workspace_id = ${workspaceId})`,
      incomeCount: sql<string>`(select count(*) from income_rows where workspace_id = ${workspaceId})`,
      actionsCount: sql<string>`(select count(*) from pending_actions where workspace_id = ${workspaceId})`,
      datasetsCount: sql<string>`(select count(*) from datasets where workspace_id = ${workspaceId})`,
    })
    .from(sql`(select 1) as _`);

  return (
    Number(counts?.filesCount ?? 0) === 0 &&
    Number(counts?.salesCount ?? 0) === 0 &&
    Number(counts?.incomeCount ?? 0) === 0 &&
    Number(counts?.actionsCount ?? 0) === 0 &&
    Number(counts?.datasetsCount ?? 0) === 0
  );
}

export async function seedDemoWorkspaceDb(
  tx: DbTx,
  params: { workspaceId: string; uploadedBy: string },
): Promise<{ skipped: boolean }> {
  const empty = await isWorkspaceEmpty(tx, params.workspaceId);
  if (!empty) {
    throw new AppApiError(
      "WORKSPACE_NOT_EMPTY",
      "Workspace sudah berisi data. Seed demo hanya boleh dijalankan pada workspace kosong.",
      409,
    );
  }

  const now = new Date();
  const nowIso = now.toISOString();

  await tx
    .insert(feeRules)
    .values({
      workspaceId: params.workspaceId,
      channel: "Marketplace Default",
      feePercent: "8.00",
      fixedFee: "0.00",
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: feeRules.workspaceId,
      set: {
        channel: "Marketplace Default",
        feePercent: "8.00",
        fixedFee: "0.00",
        updatedAt: now,
      },
    });

  const demoProducts = [
    { name: "Kaos Polos", hpp: "35000.00", salePrice: "75000.00" },
    { name: "Topi", hpp: "45000.00", salePrice: "50000.00" },
    { name: "Tote Bag", hpp: "25000.00", salePrice: "65000.00" },
    { name: "Tumbler", hpp: "42000.00", salePrice: "85000.00" },
  ];

  for (const prod of demoProducts) {
    await tx
      .insert(products)
      .values({
        workspaceId: params.workspaceId,
        name: prod.name,
        hpp: prod.hpp,
        salePrice: prod.salePrice,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [products.workspaceId, products.name],
        set: {
          hpp: prod.hpp,
          salePrice: prod.salePrice,
          updatedAt: now,
        },
      });
  }

  const salesSha = sha256Hex(`demo-penjualan:${params.workspaceId}`);
  const incomeSha = sha256Hex(`demo-income:${params.workspaceId}`);

  const [salesFile] = await tx
    .insert(files)
    .values({
      workspaceId: params.workspaceId,
      kind: "penjualan",
      name: "penjualan-demo.csv",
      mimeType: "text/csv",
      sizeBytes: 320,
      storagePath: `${params.workspaceId}/demo/penjualan-demo.csv`,
      sha256: salesSha,
      rowCount: 5,
      status: "terpetakan",
      headers: [
        "No Pesanan",
        "Produk",
        "Qty",
        "Harga Satuan",
        "Tanggal",
        "Status",
      ],
      uploadedBy: params.uploadedBy,
      uploadedAt: now,
      confirmedAt: now,
      updatedAt: now,
    })
    .returning();

  const [incomeFile] = await tx
    .insert(files)
    .values({
      workspaceId: params.workspaceId,
      kind: "income",
      name: "income-demo.csv",
      mimeType: "text/csv",
      sizeBytes: 240,
      storagePath: `${params.workspaceId}/demo/income-demo.csv`,
      sha256: incomeSha,
      rowCount: 3,
      status: "terpetakan",
      headers: ["No Pesanan", "Jumlah Cair", "Potongan Total", "Tanggal Cair"],
      uploadedBy: params.uploadedBy,
      uploadedAt: now,
      confirmedAt: now,
      updatedAt: now,
    })
    .returning();

  await tx.insert(fileMappings).values([
    {
      fileId: salesFile.id,
      workspaceId: params.workspaceId,
      mapping: {
        order_id: "No Pesanan",
        produk: "Produk",
        qty: "Qty",
        harga_satuan: "Harga Satuan",
        tanggal: "Tanggal",
        status: "Status",
      },
      confirmedBy: params.uploadedBy,
      confirmedAt: now,
      updatedAt: now,
    },
    {
      fileId: incomeFile.id,
      workspaceId: params.workspaceId,
      mapping: {
        order_id: "No Pesanan",
        jumlah_bersih: "Jumlah Cair",
        potongan_total: "Potongan Total",
        tanggal_cair: "Tanggal Cair",
      },
      confirmedBy: params.uploadedBy,
      confirmedAt: now,
      updatedAt: now,
    },
  ]);

  const rawSales = [
    {
      orderId: "INV-001",
      produk: "Kaos Polos",
      qty: 2,
      hargaSatuan: 75000,
      tanggal: "2026-12-10",
      status: "selesai" as const,
    },
    // Intentional duplicate row matching in-memory demo conservation test.
    {
      orderId: "INV-001",
      produk: "Kaos Polos",
      qty: 2,
      hargaSatuan: 75000,
      tanggal: "2026-12-10",
      status: "selesai" as const,
    },
    {
      orderId: "INV-002",
      produk: "Tote Bag",
      qty: 1,
      hargaSatuan: 65000,
      tanggal: "2026-12-11",
      status: "selesai" as const,
    },
    {
      orderId: "INV-003",
      produk: "Topi",
      qty: 2,
      hargaSatuan: 50000,
      tanggal: "2026-12-12",
      status: "selesai" as const,
    },
    {
      orderId: "INV-004",
      produk: "Tumbler",
      qty: 1,
      hargaSatuan: 85000,
      tanggal: "2026-12-14",
      status: "diproses" as const,
    },
  ];

  const seenHashes = new Set<string>();
  const salesForEngine = rawSales.map((row, idx) => {
    const hash = rowHash16(
      `${row.orderId}|${row.produk}|${row.qty}|${row.hargaSatuan}|${row.tanggal}|${row.status}`,
    );
    const isDuplicate = seenHashes.has(hash);
    seenHashes.add(hash);
    return {
      ...row,
      id: `sr_${idx + 1}`,
      rowHash: hash,
      isDuplicate,
      excluded: isDuplicate,
    };
  });

  await tx.insert(salesRows).values(
    salesForEngine.map((row, idx) => ({
      workspaceId: params.workspaceId,
      fileId: salesFile.id,
      sourceRowIndex: idx + 1,
      orderId: row.orderId,
      product: row.produk,
      qty: row.qty,
      unitPrice: row.hargaSatuan.toFixed(2),
      saleDate: row.tanggal,
      status: row.status,
      rowHash: row.rowHash,
      isDuplicate: row.isDuplicate,
      excluded: row.excluded,
    })),
  );

  const rawIncome = [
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

  await tx.insert(incomeRows).values(
    rawIncome.map((row, idx) => ({
      workspaceId: params.workspaceId,
      fileId: incomeFile.id,
      sourceRowIndex: idx + 1,
      orderId: row.orderId,
      netAmount: row.jumlahBersih.toFixed(2),
      totalDeduction: row.potonganTotal.toFixed(2),
      payoutDate: row.tanggalCair,
      isRefund: false,
      rowHash: rowHash16(
        `${row.orderId}|${row.jumlahBersih}|${row.potonganTotal}|${row.tanggalCair}`,
      ),
    })),
  );

  // Build deterministic datasets and widgets using an isolated transient workspace object.
  const transientWs: WorkspaceData = {
    workspaceId: params.workspaceId,
    feeRule: {
      kanal: "Marketplace Default",
      persenPotongan: 8,
      biayaTetap: 0,
      updatedAt: nowIso,
    },
    products: new Map(
      demoProducts.map((p) => [
        p.name,
        {
          nama: p.name,
          hpp: Number(p.hpp),
          hargaJual: Number(p.salePrice),
        },
      ]),
    ),
    salesRows: salesForEngine,
    incomeRows: rawIncome,
    files: [],
    datasets: {},
    activeTemplateId: "ringkasan_eksekutif",
    canvasWidgets: [],
    pendingActions: [],
    approvalDecisions: new Map(),
    auditLogs: [],
    drafts: [],
  };

  applyTemplateToWorkspace(transientWs, "ringkasan_eksekutif");

  const datasetInserts = [
    transientWs.datasets.estimasi && {
      kind: "estimasi" as const,
      version: transientWs.datasets.estimasi.versi,
      payload: transientWs.datasets.estimasi,
      sourceFileIds: [salesFile.id],
    },
    transientWs.datasets.rekonsiliasi && {
      kind: "rekonsiliasi" as const,
      version: transientWs.datasets.rekonsiliasi.versi,
      payload: transientWs.datasets.rekonsiliasi,
      sourceFileIds: [salesFile.id, incomeFile.id],
    },
    transientWs.datasets.strategiHarga && {
      kind: "strategi_harga" as const,
      version: transientWs.datasets.strategiHarga.versi,
      payload: transientWs.datasets.strategiHarga,
      sourceFileIds: [salesFile.id],
    },
    transientWs.datasets.ringkasanEksekutif && {
      kind: "ringkasan_eksekutif" as const,
      version: transientWs.datasets.ringkasanEksekutif.versi,
      payload: transientWs.datasets.ringkasanEksekutif,
      sourceFileIds: [salesFile.id, incomeFile.id],
    },
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));

  for (const ds of datasetInserts) {
    await tx.insert(datasets).values({
      workspaceId: params.workspaceId,
      kind: ds.kind,
      version: ds.version,
      sourceFileIds: ds.sourceFileIds,
      parameters: {
        fee_percent: 8,
        fixed_fee: 0,
        target_margin_persen: 15,
      },
      payload: ds.payload,
      isActive: true,
      createdBy: params.uploadedBy,
      createdAt: now,
    });
  }

  await tx
    .insert(canvases)
    .values({
      workspaceId: params.workspaceId,
      name: "Utama",
      templateId: "ringkasan_eksekutif",
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: canvases.workspaceId,
      set: {
        templateId: "ringkasan_eksekutif",
        updatedAt: now,
      },
    });

  const [canvas] = await tx
    .select({ id: canvases.id })
    .from(canvases)
    .where(eq(canvases.workspaceId, params.workspaceId))
    .limit(1);

  if (canvas && transientWs.canvasWidgets.length > 0) {
    await tx.delete(canvasWidgets).where(eq(canvasWidgets.canvasId, canvas.id));
    await tx.insert(canvasWidgets).values(
      transientWs.canvasWidgets.map((w, idx) => ({
        canvasId: canvas.id,
        workspaceId: params.workspaceId,
        widgetKey: w.id,
        section: w.section,
        type: w.type,
        title: w.judul,
        sourceKey: w.sumber,
        options: w.opsi ?? {},
        position: idx,
        updatedAt: now,
      })),
    );
  }

  if (transientWs.pendingActions.length > 0) {
    await tx.insert(pendingActions).values(
      transientWs.pendingActions.map((act) => ({
        workspaceId: params.workspaceId,
        kind: act.jenis,
        target: act.target,
        parameters: act.parameter,
        reason: act.alasan,
        evidence: act.bukti,
        preview: act.preview,
        status: "diusulkan",
        createdAt: now,
        updatedAt: now,
      })),
    );
  }

  return { skipped: false };
}
