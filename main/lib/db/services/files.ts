import { createHash } from "node:crypto";
import {
  MAX_UPLOAD_BYTES,
  canonicalMimeForExt,
  detectAmbiguousColumns,
  maskSampleValue,
  parseSpreadsheetBuffer,
  profileColumns,
  sanitizeFileName,
  sniffFileBuffer,
  transformIncomeRows,
  transformSalesRows,
  validateMappingSchema,
  type AmbiguousColumnInfo,
  type FileJenis,
  type UploadedFileSummary,
} from "@/lib/analysis";
import { AppApiError, isDbConnectionError } from "@/lib/api-error";
import { getDb } from "@/lib/db/client";
import { isPgUniqueViolation } from "@/lib/db/mappers";
import { cancelAllOpenActions } from "@/lib/db/repositories/actions";
import { deactivateActiveDatasets } from "@/lib/db/repositories/datasets";
import {
  findFileById,
  findFileByIdForUpdate,
  findFileBySha,
  insertFileRow,
  mapFileRowToSummary,
  saveFileMappingAndRows,
} from "@/lib/db/repositories/files";
import { upsertProductsFromSalesRows } from "@/lib/db/repositories/products";
import { lockWorkspace } from "@/lib/db/repositories/workspaces";
import { fileMappings, products, salesRows } from "@/lib/db/schema";
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import {
  createSupabaseFileStorage,
  type FileStorageAdapter,
} from "./fileStorage";

export async function ingestUploadService(params: {
  workspaceId: string;
  userId: string;
  fileName: string;
  buffer: Buffer;
  jenis: FileJenis;
  storage?: FileStorageAdapter;
}): Promise<{
  file: UploadedFileSummary;
  kolomAmbigu: AmbiguousColumnInfo[];
}> {
  if (params.buffer.length === 0) {
    throw new AppApiError("FILE_EMPTY", "File kosong.", 400);
  }
  if (params.buffer.length > MAX_UPLOAD_BYTES) {
    throw new AppApiError(
      "FILE_TOO_LARGE",
      "Ukuran file melebihi batas maksimum 5 MB.",
      413,
    );
  }

  const sanitized = sanitizeFileName(params.fileName);
  if (!sanitized) {
    throw new AppApiError(
      "INVALID_FILE",
      "Format file harus .csv atau .xlsx.",
      400,
    );
  }

  if (!sniffFileBuffer(sanitized.ext, params.buffer)) {
    throw new AppApiError(
      "INVALID_FILE",
      sanitized.ext === "xlsx"
        ? "File .xlsx tidak valid atau rusak."
        : "File bukan CSV teks yang valid.",
      400,
    );
  }

  const sha256 = createHash("sha256").update(params.buffer).digest("hex");
  const db = getDb();
  const duplicate = await findFileBySha(db, params.workspaceId, sha256);
  if (duplicate) {
    throw new AppApiError(
      "FILE_DUPLICATE",
      `File ini sudah pernah diunggah sebagai "${duplicate.name}" (${duplicate.id}).`,
      409,
    );
  }

  let parsed: { headers: string[]; rows: Array<Record<string, string>> };
  try {
    parsed = await parseSpreadsheetBuffer(sanitized.safeName, params.buffer);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal membaca isi file.";
    const code = message.includes("melebihi batas maksimum")
      ? "FILE_TOO_MANY_ROWS"
      : "INVALID_FILE";
    throw new AppApiError(code, message, 400);
  }

  const kolomProfil = profileColumns(parsed.headers, parsed.rows);
  const sampleTersamar = parsed.rows.slice(0, 5).map((row) => {
    const masked: Record<string, string> = {};
    for (const h of parsed.headers) {
      masked[h] = maskSampleValue(h, row[h] ?? "");
    }
    return masked;
  });

  const fileId = crypto.randomUUID();
  const storagePath = `${params.workspaceId}/${fileId}/original.${sanitized.ext}`;
  const mimeType = canonicalMimeForExt(sanitized.ext);
  const storage = params.storage ?? createSupabaseFileStorage();

  await storage.uploadOriginal(storagePath, params.buffer, mimeType);

  try {
    const inserted = await insertFileRow(db, {
      id: fileId,
      workspaceId: params.workspaceId,
      kind: params.jenis,
      name: sanitized.safeName,
      mimeType,
      sizeBytes: params.buffer.length,
      storagePath,
      sha256,
      rowCount: parsed.rows.length,
      headers: parsed.headers,
      columnProfile: kolomProfil,
      maskedSample: sampleTersamar,
      uploadedBy: params.userId,
    });

    const summary = mapFileRowToSummary(inserted);
    return {
      file: summary,
      kolomAmbigu: detectAmbiguousColumns(summary),
    };
  } catch (err) {
    // Compensate orphaned object if DB insert fails or loses a sha256 race.
    await storage.removeObject(storagePath);
    if (isPgUniqueViolation(err)) {
      throw new AppApiError(
        "FILE_DUPLICATE",
        "File identik sudah pernah diunggah di workspace ini.",
        409,
      );
    }
    if (isDbConnectionError(err)) {
      throw new AppApiError(
        "DB_UNAVAILABLE",
        "Database sedang tidak tersedia. Upload dibatalkan.",
        503,
      );
    }
    throw err;
  }
}

export async function readFileService(params: {
  workspaceId: string;
  fileId: string;
}): Promise<
  | {
      ok: true;
      file: UploadedFileSummary;
      kolomAmbigu: AmbiguousColumnInfo[];
    }
  | { ok: false; error: string }
> {
  const db = getDb();
  const row = await findFileById(db, params.workspaceId, params.fileId);
  if (!row) {
    return {
      ok: false,
      error: `File "${params.fileId}" tidak ditemukan di workspace.`,
    };
  }
  const [mappingRow] = await db
    .select({ mapping: fileMappings.mapping })
    .from(fileMappings)
    .where(eq(fileMappings.fileId, row.id))
    .limit(1);

  const summary = mapFileRowToSummary(
    row,
    (mappingRow?.mapping as Record<string, string> | undefined) ?? null,
  );
  return {
    ok: true,
    file: summary,
    kolomAmbigu: detectAmbiguousColumns(summary),
  };
}

export async function applyColumnMappingService(params: {
  workspaceId: string;
  userId: string;
  fileId: string;
  mapping: Record<string, string>;
  konfirmasiPengguna?: boolean;
  storage?: FileStorageAdapter;
}): Promise<
  | {
      ok: true;
      file: UploadedFileSummary;
      barisMasuk: number;
      duplikatDihapus: number;
      konflikBaris: number;
      produkHppKosong: string[];
    }
  | {
      ok: false;
      error: string;
      ambiguous?: AmbiguousColumnInfo[];
    }
> {
  const db = getDb();
  const fileRow = await findFileById(db, params.workspaceId, params.fileId);
  if (!fileRow) {
    return {
      ok: false,
      error: `File "${params.fileId}" tidak ditemukan di workspace.`,
    };
  }

  const fileSummary = mapFileRowToSummary(fileRow);
  const schemaCheck = validateMappingSchema(
    fileSummary,
    params.mapping,
    Boolean(params.konfirmasiPengguna),
  );
  if (!schemaCheck.ok) {
    return schemaCheck;
  }

  // Re-download and verify integrity before opening any DB write transaction.
  const storage = params.storage ?? createSupabaseFileStorage();
  let buffer: Buffer;
  try {
    buffer = await storage.downloadOriginal(fileRow.storagePath);
  } catch {
    return {
      ok: false,
      error: `File "${params.fileId}" tidak dapat dibaca ulang dari Storage.`,
    };
  }

  const actualSha = createHash("sha256").update(buffer).digest("hex");
  if (buffer.length !== fileRow.sizeBytes || actualSha !== fileRow.sha256) {
    console.error("[STORAGE_INTEGRITY_MISMATCH]", {
      fileId: fileRow.id,
      reason: "size_or_sha_mismatch",
    });
    return {
      ok: false,
      error: `File "${params.fileId}" tidak dapat dibaca ulang dari Storage.`,
    };
  }

  let parsed: { headers: string[]; rows: Array<Record<string, string>> };
  try {
    parsed = await parseSpreadsheetBuffer(fileRow.name, buffer);
  } catch {
    console.error("[STORAGE_INTEGRITY_MISMATCH]", {
      fileId: fileRow.id,
      reason: "reparse_failed",
    });
    return {
      ok: false,
      error: `File "${params.fileId}" tidak dapat dibaca ulang dari Storage.`,
    };
  }

  const storedHeaders = (fileRow.headers as string[]) ?? [];
  const headersMatch =
    parsed.headers.length === storedHeaders.length &&
    parsed.headers.every((h, idx) => h === storedHeaders[idx]);

  if (!headersMatch || parsed.rows.length !== fileRow.rowCount) {
    console.error("[STORAGE_INTEGRITY_MISMATCH]", {
      fileId: fileRow.id,
      reason: "header_or_rowcount_mismatch",
    });
    return {
      ok: false,
      error: `File "${params.fileId}" tidak dapat dibaca ulang dari Storage.`,
    };
  }

  const kind = fileRow.kind as FileJenis;
  const salesResult =
    kind === "penjualan" ? transformSalesRows(parsed.rows, params.mapping) : null;
  if (salesResult && !salesResult.ok) {
    return salesResult;
  }
  const incomeResult =
    kind === "income" ? transformIncomeRows(parsed.rows, params.mapping) : null;
  if (incomeResult && !incomeResult.ok) {
    return incomeResult;
  }

  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.userId);
    const lockedFile = await findFileByIdForUpdate(
      tx,
      params.workspaceId,
      params.fileId,
    );
    if (!lockedFile) {
      return {
        ok: false as const,
        error: `File "${params.fileId}" tidak ditemukan di workspace.`,
      };
    }

    if (kind === "penjualan" && salesResult?.ok) {
      const updatedFile = await saveFileMappingAndRows(tx, {
        workspaceId: params.workspaceId,
        fileId: lockedFile.id,
        kind: "penjualan",
        mapping: params.mapping,
        confirmedBy: params.userId,
        duplicateRowsRemoved: salesResult.duplikatDihapus,
        conflictRows: salesResult.konflikBaris,
        salesRows: salesResult.rows,
      });

      await upsertProductsFromSalesRows(tx, params.workspaceId, salesResult.rows);
      await deactivateActiveDatasets(tx, params.workspaceId, [
        "estimasi",
        "rekonsiliasi",
        "strategi_harga",
        "ringkasan_eksekutif",
      ]);
      await cancelAllOpenActions(tx, params.workspaceId);

      const missingHppRows = await tx
        .selectDistinct({ product: salesRows.product })
        .from(salesRows)
        .leftJoin(
          products,
          and(
            eq(products.workspaceId, salesRows.workspaceId),
            eq(products.name, salesRows.product),
          ),
        )
        .where(
          and(
            eq(salesRows.workspaceId, params.workspaceId),
            eq(salesRows.excluded, false),
            or(
              isNull(products.id),
              isNull(products.hpp),
              sql`${products.hpp} < 0`,
            ),
          ),
        )
        .orderBy(asc(salesRows.product));
      const produkHppKosong = missingHppRows.map((r) => r.product);

      return {
        ok: true as const,
        file: mapFileRowToSummary(updatedFile, params.mapping),
        barisMasuk: salesResult.barisMasuk,
        duplikatDihapus: salesResult.duplikatDihapus,
        konflikBaris: salesResult.konflikBaris,
        produkHppKosong,
      };
    }

    if (kind === "income" && incomeResult?.ok) {
      const updatedFile = await saveFileMappingAndRows(tx, {
        workspaceId: params.workspaceId,
        fileId: lockedFile.id,
        kind: "income",
        mapping: params.mapping,
        confirmedBy: params.userId,
        duplicateRowsRemoved: incomeResult.duplikatDihapus,
        conflictRows: incomeResult.konflikBaris,
        incomeRows: incomeResult.rows,
      });

      await deactivateActiveDatasets(tx, params.workspaceId, [
        "rekonsiliasi",
        "ringkasan_eksekutif",
      ]);

      return {
        ok: true as const,
        file: mapFileRowToSummary(updatedFile, params.mapping),
        barisMasuk: incomeResult.barisMasuk,
        duplikatDihapus: incomeResult.duplikatDihapus,
        konflikBaris: incomeResult.konflikBaris,
        produkHppKosong: [],
      };
    }

    return {
      ok: false as const,
      error: "Jenis file tidak didukung untuk mapping.",
    };
  });
}
