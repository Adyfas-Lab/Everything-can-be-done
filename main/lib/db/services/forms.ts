import { frameBase as canvases } from "@/lib/db/schema/datasets";
import { writableSources } from "@/lib/data/record-source";
import type { RecordChoice } from "@/lib/agent/record-choice";
import { refreshRecords } from "./refresh";
import { createHash } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import { FileInputRefSchema, type InputFieldValue } from "@/lib/ai-ui/schemas";
import type { ColumnMeta, DataRow } from "@/lib/data/types";
import { getDb } from "@/lib/db/client";
import { appendAuditLog } from "@/lib/db/repositories/audit";
import {
  canvasComponents,
  canvasFormInputs,
  canvasForms,
  canvasLinks,
  datasetRows,
  datasets,
} from "@/lib/db/schema";
import { lockWorkspace, type DbOrTx } from "@/lib/db/repositories/workspaces";
import { log } from "@/lib/observability/log";
import { parseSpreadsheetBuffer } from "@/lib/analysis/files";
import {
  isSupportedTabularFileName,
  validateRowsAgainstRecordSchema,
} from "@/lib/data/tabular-import";
import { findFileById } from "@/lib/db/repositories/files";
import { createSupabaseFileStorage } from "@/lib/db/services/fileStorage";
import { canvasFormSubmissions } from "@/lib/db/schema/datasets";

export const MAX_FORM_FIELDS = 30;
export const MAX_FORM_TARGETS = 10;
export const MAX_RECORDS_PER_DATASET = 5000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type FieldValidationError = {
  input_component_id: string;
  code:
    | "FIELD_REQUIRED"
    | "FIELD_TYPE_MISMATCH"
    | "FIELD_OUT_OF_RANGE"
    | "FIELD_INVALID_OPTION"
    | "FIELD_READONLY_LINKED";
  message: string;
};

function isInputCompatibleWithColumn(
  inputProps: Record<string, unknown>,
  column: ColumnMeta,
): { ok: true } | { ok: false; message: string } {
  const inputType = String(inputProps.input_type ?? "text");
  if (column.type === "number") {
    return inputType === "number"
      ? { ok: true }
      : {
          ok: false,
          message: `Column "${column.name}" requires input_type=number.`,
        };
  }
  if (column.type === "boolean") {
    return inputType === "checkbox"
      ? { ok: true }
      : {
          ok: false,
          message: `Column "${column.name}" requires input_type=checkbox.`,
        };
  }
  if (column.type === "date") {
    return inputType === "date"
      ? { ok: true }
      : {
          ok: false,
          message: `Column "${column.name}" requires input_type=date.`,
        };
  }
  if (inputType === "text" || inputType === "select") {
    return { ok: true };
  }
  return {
    ok: false,
    message: `Input type "${inputType}" is incompatible with string column "${column.name}".`,
  };
}

function threadComponents(db: DbOrTx, workspaceId: string, canvasId: string) {
  const thread = db
    .select({ id: canvases.threadId })
    .from(canvases)
    .where(
      and(eq(canvases.id, canvasId), eq(canvases.workspaceId, workspaceId)),
    );
  const frames = db
    .select({ id: canvases.id })
    .from(canvases)
    .where(
      and(eq(canvases.workspaceId, workspaceId), eq(canvases.threadId, thread)),
    );
  return db
    .select()
    .from(canvasComponents)
    .where(
      and(
        eq(canvasComponents.workspaceId, workspaceId),
        inArray(canvasComponents.canvasId, frames),
      ),
    );
}

export async function configureRecordFlowService(params: {
  workspaceId: string;
  actorId: string;
  canvasId: string;
  formId?: string;
  title?: string;
  description?: string | null;
  submitLabel?: string;
  bindings: Array<{
    sourceId?: string;
    input_widget_id: string;
    target_table_widget_id: string;
    target_column: string;
  }>;
  choices: Record<string, RecordChoice>;
  removeBindingIds?: string[];
}) {
  if (params.bindings.length > MAX_FORM_FIELDS) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      `Form supports at most ${MAX_FORM_FIELDS} bindings.`,
      400,
    );
  }

  const targetKeys = new Set<string>();
  for (const b of params.bindings) {
    const key = `${b.target_table_widget_id}:${b.target_column}`;
    if (targetKeys.has(key)) {
      throw new AppApiError(
        "VALIDATION_ERROR",
        `Duplicate target binding for column "${b.target_column}".`,
        400,
      );
    }
    targetKeys.add(key);
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);

    const compRows = await threadComponents(
      tx,
      params.workspaceId,
      params.canvasId,
    );
    const compMap = new Map(compRows.map((c) => [c.id, c]));

    const [frame] = await tx
      .select()
      .from(canvases)
      .where(
        and(
          eq(canvases.id, params.canvasId),
          eq(canvases.workspaceId, params.workspaceId),
        ),
      );
    if (!frame?.threadId)
      throw new AppApiError("CANVAS_NOT_FOUND", "Kanvas tidak ditemukan.", 404);
    const dsRows = await tx
      .select({
        id: datasets.id,
        name: datasets.name,
        kind: datasets.kind,
        threadId: datasets.threadId,
        version: datasets.version,
        rowCount: datasets.rowCount,
        columns: datasets.columns,
        provenance: datasets.provenance,
      })
      .from(datasets)
      .where(
        and(
          eq(datasets.workspaceId, params.workspaceId),
          eq(datasets.threadId, frame.threadId),
        ),
      );
    const resolved = new Map<string, string>();
    const dsMap = new Map(dsRows.map((d) => [d.id, d]));

    const uniqueTargets = new Set<string>();
    for (const b of params.bindings) {
      const inputComp = compMap.get(b.input_widget_id);
      if (
        !inputComp ||
        inputComp.canvasId !== params.canvasId ||
        inputComp.componentType !== "input_field"
      ) {
        throw new AppApiError(
          "VALIDATION_ERROR",
          `Input widget "${b.input_widget_id}" not found or not an input_field in this canvas.`,
          400,
        );
      }
      const targetComp = compMap.get(b.target_table_widget_id);
      if (!targetComp || !targetComp.datasetId) {
        throw new AppApiError(
          "RECORD_TARGET_INVALID",
          `Target widget "${b.target_table_widget_id}" must be a table bound to a records dataset.`,
          400,
        );
      }
      const sourceId = b.sourceId ?? targetComp.datasetId;
      if (!writableSources(targetComp.datasetId, dsMap).includes(sourceId))
        throw new AppApiError(
          "RECORD_TARGET_INVALID",
          "Sumber tidak terhubung ke analisis ini.",
          409,
        );
      resolved.set(targetComp.id, sourceId);
      const targetDs = dsMap.get(sourceId);
      if (!targetDs || !["raw", "records"].includes(targetDs.kind)) {
        throw new AppApiError(
          "RECORD_TARGET_INVALID",
          `Target dataset for "${targetComp.title}" must have kind='records'.`,
          400,
        );
      }
      const columns = (targetDs.columns as ColumnMeta[]) ?? [];
      const colMeta = columns.find((c) => c.name === b.target_column);
      if (!colMeta) {
        throw new AppApiError(
          "COLUMN_SCHEMA_MISMATCH",
          `Column "${b.target_column}" not found in records dataset "${targetDs.name}".`,
          400,
        );
      }
      const compat = isInputCompatibleWithColumn(
        (inputComp.props as Record<string, unknown>) ?? {},
        colMeta,
      );
      if (!compat.ok) {
        throw new AppApiError("VALIDATION_ERROR", compat.message, 400);
      }
      uniqueTargets.add(targetComp.id);
    }

    if (uniqueTargets.size > MAX_FORM_TARGETS) {
      throw new AppApiError(
        "VALIDATION_ERROR",
        `Form supports at most ${MAX_FORM_TARGETS} target tables.`,
        400,
      );
    }

    const changed: string[] = [];
    for (const id of new Set(
      params.bindings.map((b) => resolved.get(b.target_table_widget_id)!),
    )) {
      const ds = dsMap.get(id)!;
      const choice = params.choices[id];
      if (
        !choice ||
        choice.version !== ds.version ||
        choice.rowCount !== ds.rowCount
      )
        throw new AppApiError(
          "VALIDATION_ERROR",
          "Isi tabel berubah. Minta keputusan baru.",
          409,
        );
      const replace = choice.mode === "replace";

      const oldRows = replace
        ? await tx
            .select({ data: datasetRows.data })
            .from(datasetRows)
            .where(eq(datasetRows.datasetId, id))
            .orderBy(datasetRows.rowIndex)
        : [];
      await appendAuditLog(tx, {
        workspaceId: params.workspaceId,
        actor: "user",
        actorId: params.actorId,
        action: "records." + choice.mode,
        target: id,
        beforeValue: {
          kind: ds.kind,
          version: ds.version,
          rowCount: ds.rowCount,
        },
        ...(replace
          ? {
              undoSnapshot: {
                kind: "records" as const,
                target: id,
                previousValue: { rows: oldRows.map((r) => r.data) },
              },
            }
          : {}),
        afterValue: { kind: "records", rowCount: replace ? 0 : ds.rowCount },
      });
      if (ds.kind === "records" && !replace) continue;
      if (replace)
        await tx.delete(datasetRows).where(eq(datasetRows.datasetId, id));
      await tx
        .update(datasets)
        .set({ kind: "records", rowCount: replace ? 0 : ds.rowCount })
        .where(eq(datasets.id, id));
      changed.push(id);
    }
    const analysis = await refreshRecords(tx, params.workspaceId, changed);
    let formId = params.formId;
    if (formId) {
      const [existingForm] = await tx
        .select()
        .from(canvasForms)
        .where(
          and(
            eq(canvasForms.id, formId),
            eq(canvasForms.workspaceId, params.workspaceId),
            eq(canvasForms.canvasId, params.canvasId),
          ),
        )
        .limit(1);
      if (!existingForm) {
        throw new AppApiError(
          "FORM_NOT_FOUND",
          `Form "${formId}" not found.`,
          404,
        );
      }
      await tx
        .update(canvasForms)
        .set({
          ...(params.title ? { title: params.title.trim() } : {}),
          ...(params.description !== undefined
            ? { description: params.description }
            : {}),
          ...(params.submitLabel
            ? { submitLabel: params.submitLabel.trim() }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(canvasForms.id, formId));
    } else {
      const [insertedForm] = await tx
        .insert(canvasForms)
        .values({
          workspaceId: params.workspaceId,
          canvasId: params.canvasId,
          title: params.title?.trim() || "Form input data",
          description: params.description ?? null,
          submitLabel: params.submitLabel?.trim() || "Simpan",
          createdBy: params.actorId || null,
        })
        .returning();
      formId = insertedForm.id;
    }

    if (params.removeBindingIds?.length) {
      await tx.delete(canvasLinks).where(
        and(
          eq(canvasLinks.workspaceId, params.workspaceId),
          inArray(canvasLinks.id, params.removeBindingIds),
          inArray(
            canvasLinks.sourceComponentId,
            compRows
              .filter((c) => c.canvasId === params.canvasId)
              .map((c) => c.id),
          ),
        ),
      );
    }

    const inputIds = Array.from(
      new Set(params.bindings.map((b) => b.input_widget_id)),
    );
    for (let i = 0; i < inputIds.length; i += 1) {
      await tx
        .insert(canvasFormInputs)
        .values({
          workspaceId: params.workspaceId,
          formId,
          inputComponentId: inputIds[i],
          position: i,
        })
        .onConflictDoUpdate({
          target: canvasFormInputs.inputComponentId,
          set: { formId, position: i },
        });
    }

    const createdBindings: Array<{
      link_id: string;
      input_widget_id: string;
      target_table_widget_id: string;
      target_column: string;
      relation_kind: "record_field" | "dataset_feed";
    }> = [];

    for (const b of params.bindings) {
      const inputComp = compMap.get(b.input_widget_id)!;
      const isFile =
        ((inputComp.props as Record<string, unknown>) ?? {}).input_type ===
        "file";
      const relationKind: "record_field" | "dataset_feed" = isFile
        ? "dataset_feed"
        : "record_field";
      const targetPort = isFile ? "import" : `column:${b.target_column}`;
      const [prior] = await tx
        .select()
        .from(canvasLinks)
        .where(
          and(
            eq(canvasLinks.workspaceId, params.workspaceId),
            eq(canvasLinks.targetComponentId, b.target_table_widget_id),
            eq(canvasLinks.targetPort, targetPort),
          ),
        );
      if (prior && prior.sourceComponentId !== b.input_widget_id)
        throw new AppApiError(
          "VALIDATION_ERROR",
          "Kolom sudah terhubung. Lepas koneksi lama sebelum mengganti bidang.",
          409,
        );
      if (
        prior?.sourceComponentId === b.input_widget_id &&
        prior.relationKind === relationKind &&
        (prior.config as { source_dataset_id?: string }).source_dataset_id ===
          resolved.get(b.target_table_widget_id)
      ) {
        createdBindings.push({
          ...b,
          link_id: prior.id,
          relation_kind: relationKind,
        });
        continue;
      }

      await tx
        .delete(canvasLinks)
        .where(
          and(
            eq(canvasLinks.workspaceId, params.workspaceId),
            eq(canvasLinks.targetComponentId, b.target_table_widget_id),
            eq(canvasLinks.targetPort, targetPort),
          ),
        );

      const [link] = await tx
        .insert(canvasLinks)
        .values({
          workspaceId: params.workspaceId,
          sourceComponentId: b.input_widget_id,
          sourcePort: "value",
          targetComponentId: b.target_table_widget_id,
          targetPort,
          relationKind,
          config: {
            target_column: b.target_column,
            source_dataset_id: resolved.get(b.target_table_widget_id),
          },
          createdBy: params.actorId || null,
        })
        .returning();

      createdBindings.push({
        link_id: link.id,
        input_widget_id: b.input_widget_id,
        target_table_widget_id: b.target_table_widget_id,
        target_column: b.target_column,
        relation_kind: relationKind,
      });
    }

    return { form_id: formId, bindings: createdBindings, analysis };
  });
}

function validateAndNormalizeFieldValue(
  inputId: string,
  props: Record<string, unknown>,
  raw: unknown,
):
  | { ok: true; value: InputFieldValue }
  | { ok: false; error: FieldValidationError } {
  const required = props.required === true;
  const inputType = String(props.input_type ?? "text");

  if (raw === null || raw === undefined || raw === "") {
    if (required) {
      return {
        ok: false,
        error: {
          input_component_id: inputId,
          code: "FIELD_REQUIRED",
          message: "Field ini wajib diisi.",
        },
      };
    }
    return { ok: true, value: null };
  }

  if (inputType === "number") {
    if (typeof raw !== "number" || !Number.isFinite(raw)) {
      return {
        ok: false,
        error: {
          input_component_id: inputId,
          code: "FIELD_TYPE_MISMATCH",
          message: "Harus berupa angka valid.",
        },
      };
    }
    if (typeof props.min === "number" && raw < props.min) {
      return {
        ok: false,
        error: {
          input_component_id: inputId,
          code: "FIELD_OUT_OF_RANGE",
          message: `Minimal ${props.min}.`,
        },
      };
    }
    if (typeof props.max === "number" && raw > props.max) {
      return {
        ok: false,
        error: {
          input_component_id: inputId,
          code: "FIELD_OUT_OF_RANGE",
          message: `Maksimal ${props.max}.`,
        },
      };
    }
    return { ok: true, value: raw };
  }

  if (inputType === "date") {
    if (typeof raw !== "string" || !ISO_DATE_RE.test(raw)) {
      return {
        ok: false,
        error: {
          input_component_id: inputId,
          code: "FIELD_TYPE_MISMATCH",
          message: "Format tanggal wajib YYYY-MM-DD.",
        },
      };
    }
    return { ok: true, value: raw };
  }

  if (inputType === "checkbox") {
    if (typeof raw !== "boolean") {
      return {
        ok: false,
        error: {
          input_component_id: inputId,
          code: "FIELD_TYPE_MISMATCH",
          message: "Harus berupa boolean.",
        },
      };
    }
    return { ok: true, value: raw };
  }

  if (inputType === "select") {
    const options = Array.isArray(props.options)
      ? (props.options as string[])
      : [];
    if (typeof raw !== "string" || !options.includes(raw)) {
      return {
        ok: false,
        error: {
          input_component_id: inputId,
          code: "FIELD_INVALID_OPTION",
          message: "Nilai tidak ada dalam opsi yang diizinkan.",
        },
      };
    }
    return { ok: true, value: raw };
  }

  if (inputType === "file") {
    const parsed = FileInputRefSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          input_component_id: inputId,
          code: "FIELD_TYPE_MISMATCH",
          message: "Referensi file tidak valid.",
        },
      };
    }
    return { ok: true, value: parsed.data };
  }

  if (typeof raw !== "string") {
    return {
      ok: false,
      error: {
        input_component_id: inputId,
        code: "FIELD_TYPE_MISMATCH",
        message: "Harus berupa teks.",
      },
    };
  }
  const maxLen = typeof props.max_length === "number" ? props.max_length : 500;
  const trimmed = raw.trim();
  if (trimmed.length > maxLen) {
    return {
      ok: false,
      error: {
        input_component_id: inputId,
        code: "FIELD_OUT_OF_RANGE",
        message: `Maksimal ${maxLen} karakter.`,
      },
    };
  }
  return { ok: true, value: trimmed };
}

export async function submitFormService(params: {
  workspaceId: string;
  actorId: string;
  canvasId: string;
  formId: string;
  idempotencyKey: string;
  values: Record<string, unknown>;
}) {
  const payloadHash = createHash("sha256")
    .update(JSON.stringify(params.values))
    .digest("hex");

  const db = getDb();
  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);

    const [form] = await tx
      .select()
      .from(canvasForms)
      .where(
        and(
          eq(canvasForms.id, params.formId),
          eq(canvasForms.workspaceId, params.workspaceId),
          eq(canvasForms.canvasId, params.canvasId),
        ),
      )
      .limit(1);

    if (!form) {
      throw new AppApiError(
        "FORM_NOT_FOUND",
        `Form "${params.formId}" not found.`,
        404,
      );
    }

    const [existingSub] = await tx
      .select()
      .from(canvasFormSubmissions)
      .where(
        and(
          eq(canvasFormSubmissions.workspaceId, params.workspaceId),
          eq(canvasFormSubmissions.formId, params.formId),
          eq(canvasFormSubmissions.idempotencyKey, params.idempotencyKey),
        ),
      )
      .limit(1);

    if (existingSub) {
      if (existingSub.payloadHash !== payloadHash) {
        throw new AppApiError(
          "IDEMPOTENCY_CONFLICT",
          "Idempotency key sudah digunakan dengan payload berbeda.",
          409,
        );
      }
      return {
        replayed: true,
        result: existingSub.result as Record<string, unknown>,
      };
    }

    const formInputs = await tx
      .select()
      .from(canvasFormInputs)
      .where(
        and(
          eq(canvasFormInputs.workspaceId, params.workspaceId),
          eq(canvasFormInputs.formId, form.id),
        ),
      );
    const inputIds = formInputs.map((fi) => fi.inputComponentId);
    if (inputIds.length === 0) {
      throw new AppApiError(
        "VALIDATION_ERROR",
        "Form has no configured inputs.",
        400,
      );
    }

    const compRows = await threadComponents(
      tx,
      params.workspaceId,
      params.canvasId,
    );
    const compMap = new Map(compRows.map((c) => [c.id, c]));

    const links = await tx
      .select()
      .from(canvasLinks)
      .where(eq(canvasLinks.workspaceId, params.workspaceId));

    const readOnlySet = new Set(
      links
        .filter((l) => (l.relationKind ?? "value") === "value")
        .map((l) => l.targetComponentId),
    );

    const recordLinks = links.filter(
      (l) =>
        l.relationKind === "record_field" &&
        inputIds.includes(l.sourceComponentId),
    );

    const fieldErrors: FieldValidationError[] = [];
    const normalizedValues = new Map<string, InputFieldValue>();

    for (const inputId of inputIds) {
      const comp = compMap.get(inputId);
      if (!comp || comp.canvasId !== params.canvasId)
        throw new AppApiError(
          "VALIDATION_ERROR",
          "Periksa bidang formulir.",
          409,
        );
      if (readOnlySet.has(inputId)) {
        fieldErrors.push({
          input_component_id: inputId,
          code: "FIELD_READONLY_LINKED",
          message: "Input read-only karena menerima link value.",
        });
        continue;
      }
      const checked = validateAndNormalizeFieldValue(
        inputId,
        (comp.props as Record<string, unknown>) ?? {},
        params.values[inputId],
      );
      if (!checked.ok) {
        fieldErrors.push(checked.error);
      } else {
        normalizedValues.set(inputId, checked.value);
      }
    }

    if (fieldErrors.length > 0) {
      throw new AppApiError("VALIDATION_ERROR", "Validasi form gagal.", 400, {
        fieldErrors,
      });
    }

    // Group server-derived target tables strictly from saved canvas_links.
    const rowsByDataset = new Map<string, DataRow>();
    for (const link of recordLinks) {
      const targetComp = compMap.get(link.targetComponentId);
      if (!targetComp?.datasetId)
        throw new AppApiError(
          "RECORD_TARGET_INVALID",
          "Tujuan sudah tidak tersedia.",
          409,
        );
      const colName =
        typeof (link.config as Record<string, unknown>)?.target_column ===
        "string"
          ? ((link.config as Record<string, unknown>).target_column as string)
          : link.targetPort.startsWith("column:")
            ? link.targetPort.slice(7)
            : "";
      if (!colName) continue;
      const val = normalizedValues.get(link.sourceComponentId) ?? null;
      const source =
        (link.config as { source_dataset_id?: string }).source_dataset_id ??
        targetComp.datasetId;
      const row = rowsByDataset.get(source) ?? {};
      if (Object.hasOwn(row, colName))
        throw new AppApiError(
          "VALIDATION_ERROR",
          "Satu kolom menerima dua nilai.",
          409,
        );
      row[colName] =
        typeof val === "object" && val !== null ? val.file_id : val;
      rowsByDataset.set(source, row);
    }

    if (rowsByDataset.size === 0) {
      throw new AppApiError(
        "RECORD_TARGET_INVALID",
        "Form belum terhubung ke tabel record mana pun.",
        400,
      );
    }

    const insertedTargets: Array<{ dataset_id: string; row_index: number }> =
      [];
    const rowsToInsert: Array<typeof datasetRows.$inferInsert> = [];
    for (const [datasetId, rowData] of rowsByDataset.entries()) {
      const [ds] = await tx
        .select()
        .from(datasets)
        .where(
          and(
            eq(datasets.id, datasetId),
            eq(
              datasets.threadId,
              tx
                .select({ id: canvases.threadId })
                .from(canvases)
                .where(eq(canvases.id, params.canvasId)),
            ),
            eq(datasets.workspaceId, params.workspaceId),
          ),
        )
        .limit(1);

      if (!ds || ds.kind !== "records") {
        throw new AppApiError(
          "RECORD_TARGET_INVALID",
          `Target dataset "${datasetId}" is not writable (kind must be 'records').`,
          400,
        );
      }

      const [maxRow] = await tx
        .select({
          maxIdx: sql<number>`coalesce(max(${datasetRows.rowIndex}), -1)`,
          cnt: sql<number>`count(*)::int`,
        })
        .from(datasetRows)
        .where(eq(datasetRows.datasetId, datasetId));

      if ((maxRow?.cnt ?? 0) >= MAX_RECORDS_PER_DATASET) {
        throw new AppApiError(
          "RECORD_LIMIT_EXCEEDED",
          `Dataset "${ds.name}" reached maximum ${MAX_RECORDS_PER_DATASET} rows.`,
          400,
        );
      }

      const nextRowIndex = Number(maxRow?.maxIdx ?? -1) + 1;
      rowsToInsert.push({
        workspaceId: params.workspaceId,
        datasetId,
        rowIndex: nextRowIndex,
        data: rowData,
      });

      insertedTargets.push({ dataset_id: datasetId, row_index: nextRowIndex });
    }

    if (rowsToInsert.length > 0) {
      await tx.insert(datasetRows).values(rowsToInsert);
      await tx
        .update(datasets)
        .set({ rowCount: sql`${datasets.rowCount} + 1` })
        .where(
          and(
            eq(datasets.workspaceId, params.workspaceId),
            inArray(
              datasets.id,
              insertedTargets.map((t) => t.dataset_id),
            ),
          ),
        );
    }

    const summaryResult = {
      analysis: await refreshRecords(
        tx,
        params.workspaceId,
        insertedTargets.map((t) => t.dataset_id),
      ),
      form_id: form.id,
      targets: insertedTargets,
    };

    await tx.insert(canvasFormSubmissions).values({
      workspaceId: params.workspaceId,
      formId: form.id,
      userId: params.actorId,
      idempotencyKey: params.idempotencyKey,
      payloadHash,
      result: summaryResult,
    });

    await appendAuditLog(tx, {
      workspaceId: params.workspaceId,
      actor: "user",
      actorId: params.actorId,
      action: "form.submitted",
      target: form.id,
      afterValue: { targets: insertedTargets },
    });

    log.info("form.submitted", {
      workspace_id: params.workspaceId,
      form_id: form.id,
      target_count: insertedTargets.length,
    });

    return {
      replayed: false,
      result: summaryResult,
    };
  });
}

export async function importRecordsService(params: {
  workspaceId: string;
  actorId: string;
  formId: string;
  datasetId: string;
  fileId: string;
  mode: "preview" | "commit";
  idempotencyKey?: string;
  mapping: Array<{ source: string; target: string }>;
}) {
  const db = getDb();
  const fileRow = await findFileById(db, params.workspaceId, params.fileId);
  if (!fileRow) {
    throw new AppApiError(
      "FILE_NOT_FOUND",
      `File "${params.fileId}" not found.`,
      404,
    );
  }
  if (!isSupportedTabularFileName(fileRow.name)) {
    throw new AppApiError(
      "UNSUPPORTED_FILE_TYPE",
      "Hanya file .csv atau .xlsx yang didukung.",
      400,
    );
  }

  const [dsRow] = await db
    .select()
    .from(datasets)
    .where(
      and(
        eq(datasets.id, params.datasetId),
        eq(datasets.workspaceId, params.workspaceId),
      ),
    )
    .limit(1);
  if (!dsRow || dsRow.kind !== "records") {
    throw new AppApiError(
      "RECORD_TARGET_INVALID",
      "Target dataset import_records harus memiliki kind='records'.",
      400,
    );
  }

  const storage = createSupabaseFileStorage();
  const buffer = await storage.downloadOriginal(fileRow.storagePath);
  const parsed = await parseSpreadsheetBuffer(fileRow.name, buffer);
  const schemaColumns = (dsRow.columns as ColumnMeta[]) ?? [];
  const validated = validateRowsAgainstRecordSchema({
    rawRows: parsed.rows,
    mapping: params.mapping,
    schemaColumns,
  });

  if (params.mode === "preview") {
    return {
      ok: true,
      mode: "preview" as const,
      detected_headers: parsed.headers,
      row_count: parsed.rows.length,
      valid_count: validated.validRows.length,
      preview_rows: validated.validRows.slice(0, 10),
      errors: validated.errors.slice(0, 50),
    };
  }

  if (!params.idempotencyKey) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      "idempotencyKey wajib diisi untuk mode commit.",
      400,
    );
  }

  if (validated.errors.length > 0) {
    throw new AppApiError(
      "VALIDATION_ERROR",
      `Import ditolak (atomic): ditemukan ${validated.errors.length} error baris.`,
      400,
      { errors: validated.errors.slice(0, 50) },
    );
  }

  const payloadHash = createHash("sha256")
    .update(
      JSON.stringify({
        fileId: params.fileId,
        datasetId: params.datasetId,
        mapping: params.mapping,
      }),
    )
    .digest("hex");

  return db.transaction(async (tx) => {
    await lockWorkspace(tx, params.workspaceId, params.actorId);

    const [form] = await tx
      .select({ id: canvasForms.id })
      .from(canvasForms)
      .where(
        and(
          eq(canvasForms.id, params.formId),
          eq(canvasForms.workspaceId, params.workspaceId),
        ),
      )
      .limit(1);

    if (!form) {
      throw new AppApiError(
        "FORM_NOT_FOUND",
        `Form "${params.formId}" not found.`,
        404,
      );
    }

    const [existingSub] = await tx
      .select()
      .from(canvasFormSubmissions)
      .where(
        and(
          eq(canvasFormSubmissions.workspaceId, params.workspaceId),
          eq(canvasFormSubmissions.formId, params.formId),
          eq(canvasFormSubmissions.idempotencyKey, params.idempotencyKey!),
        ),
      )
      .limit(1);

    if (existingSub) {
      if (existingSub.payloadHash !== payloadHash) {
        throw new AppApiError(
          "IDEMPOTENCY_CONFLICT",
          "Idempotency key sudah digunakan dengan payload berbeda.",
          409,
        );
      }
      return {
        replayed: true,
        ...(existingSub.result as Record<string, unknown>),
      };
    }

    const [maxRow] = await tx
      .select({
        maxIdx: sql<number>`coalesce(max(${datasetRows.rowIndex}), -1)`,
        cnt: sql<number>`count(*)::int`,
      })
      .from(datasetRows)
      .where(eq(datasetRows.datasetId, params.datasetId));

    const currentCount = Number(maxRow?.cnt ?? 0);
    if (currentCount + validated.validRows.length > MAX_RECORDS_PER_DATASET) {
      throw new AppApiError(
        "RECORD_LIMIT_EXCEEDED",
        `Import melebihi batas maksimum ${MAX_RECORDS_PER_DATASET} baris.`,
        400,
      );
    }

    const baseIdx = Number(maxRow?.maxIdx ?? -1) + 1;
    const chunkSize = 250;
    for (let i = 0; i < validated.validRows.length; i += chunkSize) {
      const chunk = validated.validRows.slice(i, i + chunkSize);
      await tx.insert(datasetRows).values(
        chunk.map((data, offset) => ({
          workspaceId: params.workspaceId,
          datasetId: params.datasetId,
          rowIndex: baseIdx + i + offset,
          data,
        })),
      );
    }

    await tx
      .update(datasets)
      .set({
        rowCount: sql`${datasets.rowCount} + ${validated.validRows.length}`,
      })
      .where(eq(datasets.id, params.datasetId));

    const summary = {
      ok: true,
      mode: "commit" as const,
      analysis: await refreshRecords(tx, params.workspaceId, [
        params.datasetId,
      ]),
      dataset_id: params.datasetId,
      file_id: params.fileId,
      inserted_count: validated.validRows.length,
    };

    await tx.insert(canvasFormSubmissions).values({
      workspaceId: params.workspaceId,
      formId: params.formId,
      userId: params.actorId,
      idempotencyKey: params.idempotencyKey!,
      payloadHash,
      result: summary,
    });

    await appendAuditLog(tx, {
      workspaceId: params.workspaceId,
      actor: "user",
      actorId: params.actorId,
      action: "records.imported",
      target: params.datasetId,
      afterValue: {
        file_id: params.fileId,
        inserted_count: validated.validRows.length,
      },
    });

    return {
      replayed: false,
      ...summary,
    };
  });
}
