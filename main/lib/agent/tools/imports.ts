import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { parseSpreadsheetBuffer } from "@/lib/analysis/files";
import { profileTabularData } from "@/lib/data/profiler";
import {
  applyWhitelistedTransforms,
  isSupportedTabularFileName,
  neutralizeFormulaCell,
  WhitelistedTransformSchema,
} from "@/lib/data/tabular-import";
import type { DataRow, StructuredToolError } from "@/lib/data/types";
import { getDb } from "@/lib/db/client";
import { findFileById } from "@/lib/db/repositories/files";
import { createGenericDataset } from "@/lib/db/repositories/generic-datasets";
import { createSupabaseFileStorage } from "@/lib/db/services/fileStorage";
import { requireContext } from "./shared";

const ColumnSpecSchema = z
  .object({
    source: z.string().min(1),
    name: z.string().min(1).max(64),
    type: z.enum(["number", "string", "date", "boolean"]),
    unit: z.string().max(32).optional(),
  })
  .strict();

export const importTabularFileTool = tool(
  async ({ file_id, mode, format, target_dataset, columns, transforms }) => {
    const { workspaceId, threadId, actorId, snapshot } = requireContext();

    if (target_dataset && (target_dataset as { kind?: string }).kind === "records") {
      return JSON.stringify({
        ok: false,
        code: "VALIDATION_ERROR",
        field: "target_dataset.kind",
        message:
          "import_tabular_file cannot write into kind='records'. Users must import records via the UI import_records action.",
      } satisfies StructuredToolError);
    }

    const fileRow = await findFileById(getDb(), workspaceId, file_id);
    if (!fileRow) {
      return JSON.stringify({
        ok: false,
        code: "NOT_FOUND",
        field: file_id,
        message: `File "${file_id}" not found in this workspace.`,
      } satisfies StructuredToolError);
    }

    const detected = isSupportedTabularFileName(fileRow.name);
    if (!detected) {
      return JSON.stringify({
        ok: false,
        code: "UNSUPPORTED_FILE_TYPE",
        field: fileRow.name,
        message: "Only .csv and .xlsx files are supported.",
      } satisfies StructuredToolError);
    }
    if (format && format !== detected) {
      return JSON.stringify({
        ok: false,
        code: "UNSUPPORTED_FILE_TYPE",
        field: "format",
        message: `Declared format "${format}" does not match detected file type "${detected}".`,
      } satisfies StructuredToolError);
    }

    const storage = createSupabaseFileStorage();
    const buffer = await storage.downloadOriginal(fileRow.storagePath);
    const parsed = await parseSpreadsheetBuffer(fileRow.name, buffer);

    const transformed = applyWhitelistedTransforms(
      parsed.headers,
      parsed.rows,
      transforms ?? [],
    );

    const mappedRows: DataRow[] = transformed.rows.map((r) => {
      const out: DataRow = {};
      for (const col of columns) {
        const val = r[col.source];
        if (val === undefined || val === null || val === "") {
          out[col.name] = null;
        } else if (col.type === "number") {
          const num =
            typeof val === "number" ? val : Number(String(val).replace(/,/g, ""));
          out[col.name] = Number.isFinite(num) ? num : null;
        } else if (col.type === "boolean") {
          out[col.name] =
            typeof val === "boolean"
              ? val
              : String(val).toLowerCase() === "true" || String(val) === "1";
        } else if (col.type === "string") {
          out[col.name] = neutralizeFormulaCell(String(val));
        } else {
          out[col.name] = String(val);
        }
      }
      return out;
    });

    const outHeaders = columns.map((c) => c.name);
    if (mode === "preview") {
      return JSON.stringify({
        ok: true,
        mode: "preview",
        detected_format: detected,
        detected_columns: parsed.headers,
        row_count_estimate: mappedRows.length,
        preview_rows: mappedRows.slice(0, 10),
        warnings: transformed.warnings,
      });
    }

    const safeName =
      target_dataset?.name?.trim().slice(0, 120) ||
      fileRow.name.replace(/\.(csv|xlsx)$/i, "") ||
      "imported_dataset";
    const kind: "raw" | "derived" = target_dataset?.kind ?? "raw";
    const profiled = profileTabularData(outHeaders, mappedRows);

    let maxVersion = 0;
    for (const ds of snapshot.datasets.values()) {
      if (ds.name === safeName && ds.version > maxVersion) maxVersion = ds.version;
    }

    const created = await createGenericDataset(getDb(), {
      workspaceId,
      threadId,
      name: safeName,
      kind,
      columns: profiled.columns,
      rows: profiled.rows,
      sourceFileIds: [fileRow.id],
      provenance: {
        fileIds: [fileRow.id],
        sourceName: fileRow.name,
        analysisTool: "import_tabular_file",
      },
      contentHash: profiled.contentHash,
      createdByRole: "agent",
      createdByUserId: actorId || null,
      knownNextVersion: maxVersion + 1,
    });

    snapshot.datasets.set(created.id, created);
    snapshot.datasetRowsCache.set(created.id, profiled.rows);

    return JSON.stringify({
      ok: true,
      mode: "commit",
      dataset_id: created.id,
      name: created.name,
      kind: created.kind,
      version: created.version,
      row_count: created.rowCount,
      columns: created.columns.map((c) => ({ name: c.name, type: c.type })),
      warnings: transformed.warnings,
    });
  },
  {
    name: "import_tabular_file",
    description:
      "Preview or commit a workspace CSV/XLSX file into a new raw or derived dataset using whitelisted transforms. Never writes to kind='records' datasets.",
    schema: z.object({
      file_id: z.string().uuid(),
      mode: z.enum(["preview", "commit"]),
      format: z.enum(["csv", "xlsx"]).optional(),
      target_dataset: z
        .object({
          name: z.string().min(1).max(120),
          kind: z.enum(["raw", "derived"]),
        })
        .strict()
        .optional(),
      columns: z.array(ColumnSpecSchema).min(1).max(40),
      transforms: z.array(WhitelistedTransformSchema).max(20).optional(),
    }),
  },
);
