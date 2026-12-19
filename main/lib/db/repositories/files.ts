import { and, desc, eq } from "drizzle-orm";
import { toIso, toNumericString } from "@/lib/db/mappers";
import {
  fileMappings,
  files,
  incomeRows,
  salesRows,
  type FileRow,
} from "@/lib/db/schema";
import type {
  ColumnProfile,
  FileJenis,
  TransformedIncomeRow,
  TransformedSalesRow,
  UploadedFileSummary,
} from "@/lib/analysis";
import type { DbOrTx, DbTx } from "./workspaces";

export function mapFileRowToSummary(
  row: FileRow,
  mapping?: Record<string, string> | null,
): UploadedFileSummary {
  return {
    id: row.id,
    jenis: row.kind as FileJenis,
    nama: row.name,
    mime: row.mimeType,
    ukuran: row.sizeBytes,
    sha256: row.sha256,
    rowCount: row.rowCount,
    headers: (row.headers as string[]) ?? [],
    kolomProfil: (row.columnProfile as ColumnProfile[]) ?? [],
    sampleTersamar: (row.maskedSample as Array<Record<string, string>>) ?? [],
    status: row.status as "terunggah" | "terpetakan",
    ...(mapping ? { mapping } : {}),
    ...(row.status === "terpetakan"
      ? {
          duplikatDihapus: row.duplicateRowsRemoved,
          konflikBaris: row.conflictRows,
        }
      : {}),
    uploadedAt: toIso(row.uploadedAt),
    ...(row.confirmedAt ? { confirmedAt: toIso(row.confirmedAt) } : {}),
  };
}

export async function listFileSummaries(
  db: DbOrTx,
  workspaceId: string,
): Promise<UploadedFileSummary[]> {
  const rows = await db
    .select({ file: files, mapping: fileMappings.mapping })
    .from(files)
    .leftJoin(fileMappings, eq(fileMappings.fileId, files.id))
    .where(eq(files.workspaceId, workspaceId))
    .orderBy(desc(files.uploadedAt));

  return rows.map(({ file, mapping }) =>
    mapFileRowToSummary(file, mapping as Record<string, string> | null),
  );
}

export async function findFileBySha(
  db: DbOrTx,
  workspaceId: string,
  sha256: string,
): Promise<FileRow | null> {
  const [row] = await db
    .select()
    .from(files)
    .where(and(eq(files.workspaceId, workspaceId), eq(files.sha256, sha256)))
    .limit(1);
  return row ?? null;
}

export async function findFileById(
  db: DbOrTx,
  workspaceId: string,
  fileId: string,
): Promise<FileRow | null> {
  const [row] = await db
    .select()
    .from(files)
    .where(and(eq(files.workspaceId, workspaceId), eq(files.id, fileId)))
    .limit(1);
  return row ?? null;
}

export async function findFileByIdForUpdate(
  tx: DbTx,
  workspaceId: string,
  fileId: string,
): Promise<FileRow | null> {
  const [row] = await tx
    .select()
    .from(files)
    .where(and(eq(files.workspaceId, workspaceId), eq(files.id, fileId)))
    .for("update")
    .limit(1);
  return row ?? null;
}

export async function insertFileRow(
  db: DbOrTx,
  input: {
    id: string;
    workspaceId: string;
    kind: FileJenis;
    name: string;
    mimeType: string;
    sizeBytes: number;
    storagePath: string;
    sha256: string;
    rowCount: number;
    headers: string[];
    columnProfile: ColumnProfile[];
    maskedSample: Array<Record<string, string>>;
    uploadedBy: string;
  },
): Promise<FileRow> {
  const now = new Date();
  const [row] = await db
    .insert(files)
    .values({
      id: input.id,
      workspaceId: input.workspaceId,
      kind: input.kind,
      name: input.name,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      storagePath: input.storagePath,
      sha256: input.sha256,
      rowCount: input.rowCount,
      status: "terunggah",
      headers: input.headers,
      columnProfile: input.columnProfile,
      maskedSample: input.maskedSample,
      uploadedBy: input.uploadedBy,
      uploadedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  return row;
}

export async function saveFileMappingAndRows(
  tx: DbTx,
  input: {
    workspaceId: string;
    fileId: string;
    kind: FileJenis;
    mapping: Record<string, string>;
    confirmedBy: string;
    duplicateRowsRemoved: number;
    conflictRows: number;
    salesRows?: TransformedSalesRow[];
    incomeRows?: TransformedIncomeRow[];
  },
): Promise<FileRow> {
  const now = new Date();

  if (input.kind === "penjualan" && input.salesRows) {
    await tx
      .delete(salesRows)
      .where(eq(salesRows.workspaceId, input.workspaceId));

    if (input.salesRows.length > 0) {
      await tx.insert(salesRows).values(
        input.salesRows.map((row) => ({
          workspaceId: input.workspaceId,
          fileId: input.fileId,
          sourceRowIndex: row.sourceRowIndex,
          orderId: row.orderId,
          product: row.produk,
          qty: row.qty,
          unitPrice: toNumericString(row.hargaSatuan),
          saleDate: row.tanggal,
          status: row.status,
          rowHash: row.rowHash,
          isDuplicate: row.isDuplicate,
          excluded: row.excluded,
          createdAt: now,
        })),
      );
    }
  } else if (input.kind === "income" && input.incomeRows) {
    await tx
      .delete(incomeRows)
      .where(eq(incomeRows.workspaceId, input.workspaceId));

    if (input.incomeRows.length > 0) {
      await tx.insert(incomeRows).values(
        input.incomeRows.map((row) => ({
          workspaceId: input.workspaceId,
          fileId: input.fileId,
          sourceRowIndex: row.sourceRowIndex,
          orderId: row.orderId,
          netAmount: toNumericString(row.jumlahBersih),
          totalDeduction:
            row.potonganTotal !== null
              ? toNumericString(row.potonganTotal)
              : null,
          payoutDate: row.tanggalCair,
          isRefund: Boolean(row.isRefund),
          rowHash: row.rowHash,
          createdAt: now,
        })),
      );
    }
  }

  const [updatedFile] = await tx
    .update(files)
    .set({
      status: "terpetakan",
      duplicateRowsRemoved: input.duplicateRowsRemoved,
      conflictRows: input.conflictRows,
      confirmedAt: now,
      updatedAt: now,
    })
    .where(and(eq(files.workspaceId, input.workspaceId), eq(files.id, input.fileId)))
    .returning();

  await tx
    .insert(fileMappings)
    .values({
      fileId: input.fileId,
      workspaceId: input.workspaceId,
      mapping: input.mapping,
      confirmedBy: input.confirmedBy,
      confirmedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: fileMappings.fileId,
      set: {
        mapping: input.mapping,
        confirmedBy: input.confirmedBy,
        confirmedAt: now,
        updatedAt: now,
      },
    });

  return updatedFile;
}
