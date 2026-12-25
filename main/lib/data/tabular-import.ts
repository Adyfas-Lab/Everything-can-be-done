import { z } from "zod";
import type { ColumnMeta, DataRow, DataValue } from "./types";

export const ALLOWED_TABULAR_EXTENSIONS = ["csv", "xlsx"] as const;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export const WhitelistedTransformSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("trim"), columns: z.array(z.string().min(1)).optional() }).strict(),
  z.object({ op: z.literal("rename"), from: z.string().min(1), to: z.string().min(1).max(64) }).strict(),
  z.object({ op: z.literal("parse_number"), column: z.string().min(1) }).strict(),
  z.object({ op: z.literal("parse_date"), column: z.string().min(1) }).strict(),
  z.object({ op: z.literal("drop_empty_rows") }).strict(),
]);

export type WhitelistedTransform = z.infer<typeof WhitelistedTransformSchema>;

export function isSupportedTabularFileName(fileName: string): "csv" | "xlsx" | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(".csv")) return "csv";
  if (lower.endsWith(".xlsx")) return "xlsx";
  return null;
}

// Prefix spreadsheet formula triggers so exported cells are never evaluated.
export function neutralizeFormulaCell(value: string): string {
  if (FORMULA_PREFIX_RE.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function applyWhitelistedTransforms(
  headers: string[],
  rawRows: Array<Record<string, string>>,
  transforms: WhitelistedTransform[] = [],
): { headers: string[]; rows: DataRow[]; warnings: string[] } {
  let currentHeaders = [...headers];
  let rows: DataRow[] = rawRows.map((r) => {
    const copy: DataRow = {};
    for (const h of headers) {
      copy[h] = r[h] ?? "";
    }
    return copy;
  });
  const warnings: string[] = [];

  for (const t of transforms) {
    if (t.op === "trim") {
      const targets = t.columns?.length ? t.columns : currentHeaders;
      rows = rows.map((r) => {
        const next = { ...r };
        for (const col of targets) {
          if (typeof next[col] === "string") {
            next[col] = (next[col] as string).trim();
          }
        }
        return next;
      });
    } else if (t.op === "rename") {
      if (currentHeaders.includes(t.from)) {
        currentHeaders = currentHeaders.map((h) => (h === t.from ? t.to : h));
        rows = rows.map((r) => {
          const next: DataRow = {};
          for (const [k, v] of Object.entries(r)) {
            next[k === t.from ? t.to : k] = v;
          }
          return next;
        });
      } else {
        warnings.push(`rename skipped: column "${t.from}" not found.`);
      }
    } else if (t.op === "parse_number") {
      rows = rows.map((r) => {
        const val = r[t.column];
        if (val === null || val === undefined || val === "") return r;
        if (typeof val === "number") return r;
        const cleaned = String(val).trim().replace(/,/g, "");
        const parsed = Number(cleaned);
        if (Number.isFinite(parsed)) {
          return { ...r, [t.column]: parsed };
        }
        return r;
      });
    } else if (t.op === "parse_date") {
      rows = rows.map((r) => {
        const val = r[t.column];
        if (typeof val !== "string") return r;
        const trimmed = val.trim();
        if (ISO_DATE_RE.test(trimmed)) {
          return { ...r, [t.column]: trimmed };
        }
        return r;
      });
    } else if (t.op === "drop_empty_rows") {
      rows = rows.filter((r) =>
        Object.values(r).some((v) => v !== null && v !== undefined && String(v).trim() !== ""),
      );
    }
  }

  return { headers: currentHeaders, rows, warnings };
}

export type ImportRowError = {
  row: number;
  column: string;
  message: string;
};

export function validateRowsAgainstRecordSchema(params: {
  rawRows: Array<Record<string, string>>;
  mapping: Array<{ source: string; target: string }>;
  schemaColumns: ColumnMeta[];
}): { validRows: DataRow[]; errors: ImportRowError[] } {
  const schemaMap = new Map(params.schemaColumns.map((c) => [c.name, c]));
  const errors: ImportRowError[] = [];
  const validRows: DataRow[] = [];

  for (let i = 0; i < params.rawRows.length; i += 1) {
    const rawRow = params.rawRows[i];
    const rowNum = i + 2;
    const out: DataRow = {};
    let rowHasError = false;

    for (const m of params.mapping) {
      const col = schemaMap.get(m.target);
      if (!col) {
        errors.push({
          row: rowNum,
          column: m.target,
          message: `Kolom target "${m.target}" tidak ada di schema.`,
        });
        rowHasError = true;
        continue;
      }

      const rawVal = (rawRow[m.source] ?? "").trim();
      if (rawVal === "") {
        out[m.target] = null;
        continue;
      }

      let normalized: DataValue = rawVal;
      if (col.type === "number") {
        const parsed = Number(rawVal.replace(/,/g, ""));
        if (!Number.isFinite(parsed)) {
          errors.push({
            row: rowNum,
            column: m.target,
            message: `Nilai "${rawVal}" bukan angka valid.`,
          });
          rowHasError = true;
          continue;
        }
        normalized = parsed;
      } else if (col.type === "boolean") {
        const low = rawVal.toLowerCase();
        if (low === "true" || low === "1" || low === "ya") normalized = true;
        else if (low === "false" || low === "0" || low === "tidak") normalized = false;
        else {
          errors.push({
            row: rowNum,
            column: m.target,
            message: `Nilai "${rawVal}" bukan boolean valid (true/false/ya/tidak).`,
          });
          rowHasError = true;
          continue;
        }
      } else if (col.type === "date") {
        if (!ISO_DATE_RE.test(rawVal)) {
          errors.push({
            row: rowNum,
            column: m.target,
            message: `Tanggal "${rawVal}" wajib berformat YYYY-MM-DD.`,
          });
          rowHasError = true;
          continue;
        }
        normalized = rawVal;
      } else {
        normalized = neutralizeFormulaCell(rawVal.slice(0, 500));
      }

      out[m.target] = normalized;
    }

    if (!rowHasError) {
      validRows.push(out);
    }
  }

  return { validRows, errors };
}
