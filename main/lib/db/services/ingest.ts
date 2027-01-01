import { createHash } from "node:crypto";
import {
  MAX_UPLOAD_BYTES,
  canonicalMimeForExt,
  maskSampleValue,
  parseSpreadsheetBuffer,
  profileColumns,
  sanitizeFileName,
  sniffFileBuffer,
} from "@/lib/analysis/files";
import type { UploadedFileSummary } from "@/lib/analysis/types";
import { profileTabularData } from "@/lib/data/profiler";
export { neutralizeFormulaCell } from "@/lib/data/tabular-import";
import type { GenericDatasetMeta } from "@/lib/data/types";
import { AppApiError, isDbConnectionError } from "@/lib/api-error";
import { getDb } from "@/lib/db/client";
import { isPgUniqueViolation } from "@/lib/db/mappers";
import { findFileBySha, mapFileRowToSummary } from "@/lib/db/repositories/files";
import { createGenericDataset } from "@/lib/db/repositories/generic-datasets";
import { files } from "@/lib/db/schema";
import { log } from "@/lib/observability/log";
import {
  createSupabaseFileStorage,
  type FileStorageAdapter,
} from "./fileStorage";

export async function ingestGenericFile(params: {
  workspaceId: string;
  threadId?: string;
  userId: string;
  fileName: string;
  buffer: Buffer;
  kind?: "generic" | "penjualan" | "income";
  storage?: FileStorageAdapter;
  skipStorage?: boolean;
}): Promise<{
  file: UploadedFileSummary;
  dataset: GenericDatasetMeta | null;
}> {
  const startMs = performance.now();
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

  log.info("ingest.start", {
    workspace_id: params.workspaceId,
    thread_id: params.threadId,
    size_bytes: params.buffer.length,
    ext: sanitized.ext,
  });

  const sha256 = createHash("sha256").update(params.buffer).digest("hex");
  const db = getDb();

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

  const profiled = profileTabularData(parsed.headers, parsed.rows);
  const legacyProfile = profileColumns(parsed.headers, parsed.rows);
  const maskedSample = parsed.rows.slice(0, 5).map((row) => {
    const masked: Record<string, string> = {};
    for (const h of parsed.headers) {
      masked[h] = maskSampleValue(h, row[h] ?? "");
    }
    return masked;
  });

  const duplicate = await findFileBySha(db, params.workspaceId, sha256);
  if (duplicate) {
    // Allow re-attaching an already uploaded workspace asset into a new thread as a fresh raw dataset snapshot.
    if (params.threadId) {
      const dataset = await createGenericDataset(db, {
        workspaceId: params.workspaceId,
        threadId: params.threadId,
        name: sanitized.safeName.replace(/\.(csv|xlsx)$/i, ""),
        kind: "raw",
        columns: profiled.columns,
        rows: profiled.rows,
        provenance: { fileIds: [duplicate.id], sourceName: duplicate.name },
        contentHash: profiled.contentHash,
        createdByRole: "user",
        createdByUserId: params.userId,
        sourceFileIds: [duplicate.id],
      });
      log.info("ingest.end", {
        workspace_id: params.workspaceId,
        thread_id: params.threadId,
        file_id: duplicate.id,
        dataset_id: dataset.id,
        row_count: profiled.rows.length,
        deduped_file: true,
        duration_ms: Math.round(performance.now() - startMs),
      });
      return { file: mapFileRowToSummary(duplicate), dataset };
    }

    throw new AppApiError(
      "FILE_DUPLICATE",
      `File ini sudah pernah diunggah sebagai "${duplicate.name}" (${duplicate.id}).`,
      409,
    );
  }

  const fileId = crypto.randomUUID();
  const storagePath = `${params.workspaceId}/${fileId}/original.${sanitized.ext}`;
  const mimeType = canonicalMimeForExt(sanitized.ext);
  const storage = params.skipStorage
    ? null
    : (params.storage ?? createSupabaseFileStorage());

  if (storage) {
    await storage.uploadOriginal(storagePath, params.buffer, mimeType);
  }

  try {
    const result = await db.transaction(async (tx) => {
      const now = new Date();
      const [insertedFile] = await tx
        .insert(files)
        .values({
          id: fileId,
          workspaceId: params.workspaceId,
          threadId: params.threadId ?? null,
          kind: params.kind ?? "generic",
          name: sanitized.safeName,
          mimeType,
          sizeBytes: params.buffer.length,
          storagePath,
          sha256,
          rowCount: parsed.rows.length,
          status: "terunggah",
          headers: parsed.headers,
          columnProfile: legacyProfile,
          maskedSample,
          uploadedBy: params.userId,
          uploadedAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      let dataset: GenericDatasetMeta | null = null;
      if (params.threadId) {
        dataset = await createGenericDataset(tx, {
          workspaceId: params.workspaceId,
          threadId: params.threadId,
          name: sanitized.safeName.replace(/\.(csv|xlsx)$/i, ""),
          kind: "raw",
          columns: profiled.columns,
          rows: profiled.rows,
          provenance: { fileIds: [insertedFile.id], sourceName: sanitized.safeName },
          contentHash: profiled.contentHash,
          createdByRole: "user",
          createdByUserId: params.userId,
          sourceFileIds: [insertedFile.id],
        });
      }

      return { file: mapFileRowToSummary(insertedFile), dataset };
    });

    log.info("ingest.end", {
      workspace_id: params.workspaceId,
      thread_id: params.threadId,
      file_id: result.file.id,
      dataset_id: result.dataset?.id ?? null,
      row_count: profiled.rows.length,
      duration_ms: Math.round(performance.now() - startMs),
    });

    return result;
  } catch (err) {
    if (storage) {
      await storage.removeObject(storagePath).catch(() => {});
    }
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
