import Decimal from "decimal.js";
import { log } from "@/lib/observability/log";
import {
  evaluateExpression,
  parseExpression,
  suggestClosestColumns,
  validateExpressionColumns,
} from "./expression";
import { computeDatasetHash, profileRowsWithHeaders } from "./profiler";
import {
  MAX_JOIN_MULTIPLIER,
  MAX_QUERY_MS,
  MAX_RESULT_ROWS,
  QuerySpecSchema,
  type ColumnMeta,
  type ColumnType,
  type DataRow,
  type DataValue,
  type QueryExecutionResult,
  type QuerySpec,
  type StructuredToolError,
} from "./types";

export type DatasetBundle = {
  id: string;
  name: string;
  columns: ColumnMeta[];
  rows: DataRow[];
};

function buildColumnTypeMap(columns: ColumnMeta[]): Map<string, ColumnType> {
  return new Map(columns.map((c) => [c.name, c.type]));
}

function inferValueType(values: DataValue[]): ColumnType {
  for (const val of values) {
    if (val === null || val === undefined) continue;
    if (typeof val === "number") return "number";
    if (typeof val === "boolean") return "boolean";
    return "string";
  }
  return "string";
}

function buildJoinKey(row: DataRow, cols: string[]): string {
  return JSON.stringify(cols.map((c) => row[c] ?? null));
}

function failValidation(err: StructuredToolError): StructuredToolError {
  log.warn("validation.failed", {
    code: err.code,
    field: err.field ?? null,
    suggestions: err.suggestions ?? [],
  });
  return err;
}

export function executeQuerySpec(
  rawSpec: QuerySpec,
  datasets: Record<string, DatasetBundle>,
  options?: { maxResultRows?: number; maxQueryMs?: number },
): QueryExecutionResult {
  const startMs = performance.now();
  const maxRows = Math.min(MAX_RESULT_ROWS, options?.maxResultRows ?? MAX_RESULT_ROWS);
  const maxQueryMs = options?.maxQueryMs ?? MAX_QUERY_MS;

  const parsedSpec = QuerySpecSchema.safeParse(rawSpec);
  if (!parsedSpec.success) {
    return failValidation({
      ok: false,
      code: "INVALID_QUERY_SPEC",
      message: parsedSpec.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    });
  }

  const spec = parsedSpec.data;
  const source = datasets[spec.source];
  if (!source) {
    return failValidation({
      ok: false,
      code: "DATASET_NOT_FOUND",
      field: spec.source,
      message: `Dataset "${spec.source}" not found.`,
      suggestions: Object.keys(datasets).slice(0, 5).map((id) => `use dataset ${id}`),
    });
  }

  log.debug("query.start", {
    dataset_id: source.id,
    has_joins: Boolean(spec.joins?.length),
    has_group_by: Boolean(spec.groupBy?.length),
    input_rows: source.rows.length,
  });

  const warnings: string[] = [];
  const colTypes = buildColumnTypeMap(source.columns);
  let workingRows: DataRow[] = source.rows.map((row) => ({ ...row }));
  let currentHeaders: string[] = source.columns.map((c) => c.name);
  const inputRowCount = workingRows.length;

  const checkTimeout = (): StructuredToolError | null => {
    if (performance.now() - startMs > maxQueryMs) {
      return failValidation({
        ok: false,
        code: "QUERY_TIMEOUT",
        message: `Query exceeded maximum execution time (${maxQueryMs} ms).`,
      });
    }
    return null;
  };

  if (spec.joins?.length) {
    for (const join of spec.joins) {
      const right = datasets[join.with];
      if (!right) {
        return failValidation({
          ok: false,
          code: "DATASET_NOT_FOUND",
          field: join.with,
          message: `Join dataset "${join.with}" not found.`,
        });
      }

      const rightTypes = buildColumnTypeMap(right.columns);
      for (const pair of join.on) {
        if (!colTypes.has(pair.left)) {
          return failValidation({
            ok: false,
            code: "COLUMN_NOT_FOUND",
            field: pair.left,
            message: `Join left column "${pair.left}" not found in "${source.name}".`,
            suggestions: suggestClosestColumns(pair.left, Array.from(colTypes.keys())),
          });
        }
        if (!rightTypes.has(pair.right)) {
          return failValidation({
            ok: false,
            code: "COLUMN_NOT_FOUND",
            field: pair.right,
            message: `Join right column "${pair.right}" not found in "${right.name}".`,
            suggestions: suggestClosestColumns(pair.right, Array.from(rightTypes.keys())),
          });
        }
        const leftType = colTypes.get(pair.left)!;
        const rightType = rightTypes.get(pair.right)!;
        if (leftType !== rightType) {
          return failValidation({
            ok: false,
            code: "JOIN_KEY_MISMATCH",
            field: pair.left,
            message: `Join key types do not match: ${pair.left} (${leftType}) vs ${pair.right} (${rightType}).`,
          });
        }
      }

      const rightCols = join.on.map((p) => p.right);
      const leftCols = join.on.map((p) => p.left);
      const rightIndex = new Map<string, DataRow[]>();
      let duplicateKeys = 0;

      for (const rRow of right.rows) {
        const key = buildJoinKey(rRow, rightCols);
        const bucket = rightIndex.get(key);
        if (bucket) {
          bucket.push(rRow);
          duplicateKeys += 1;
        } else {
          rightIndex.set(key, [rRow]);
        }
      }

      if (duplicateKeys > 0) {
        warnings.push(
          `Join with "${right.name}" has ${duplicateKeys} duplicate key row(s); output rows may multiply.`,
        );
      }

      const rightNonKeyCols = right.columns.map((c) => c.name);
      const addedRightCols = new Set<string>();
      const nextRows: DataRow[] = [];
      const rowCap = Math.max(maxRows, inputRowCount * MAX_JOIN_MULTIPLIER);

      for (const lRow of workingRows) {
        const key = buildJoinKey(lRow, leftCols);
        const matches = rightIndex.get(key);
        if (!matches || matches.length === 0) {
          if (join.how === "left") {
            const merged: DataRow = { ...lRow };
            for (const rCol of rightNonKeyCols) {
              if (!Object.prototype.hasOwnProperty.call(merged, rCol)) {
                merged[rCol] = null;
                addedRightCols.add(rCol);
              }
            }
            nextRows.push(merged);
          }
          continue;
        }

        for (const rRow of matches) {
          const merged: DataRow = { ...lRow };
          for (const rCol of rightNonKeyCols) {
            if (!Object.prototype.hasOwnProperty.call(merged, rCol)) {
              merged[rCol] = rRow[rCol] ?? null;
              addedRightCols.add(rCol);
            }
          }
          nextRows.push(merged);
          if (nextRows.length > rowCap) {
            return failValidation({
              ok: false,
              code: "JOIN_CARDINALITY_EXCEEDED",
              message: `Join output exceeded safety cap (${rowCap} rows).`,
            });
          }
        }
      }

      workingRows = nextRows;
      for (const rCol of addedRightCols) {
        currentHeaders.push(rCol);
        colTypes.set(rCol, rightTypes.get(rCol) ?? "string");
      }

      const timeoutErr = checkTimeout();
      if (timeoutErr) return timeoutErr;
    }
  }

  if (spec.where) {
    const parsed = parseExpression(spec.where);
    if (!parsed.ok) return failValidation(parsed);
    const colErr = validateExpressionColumns(parsed.ast, colTypes, source.name);
    if (colErr) return failValidation(colErr);
    workingRows = workingRows.filter((row) => Boolean(evaluateExpression(parsed.ast, row)));
    const timeoutErr = checkTimeout();
    if (timeoutErr) return timeoutErr;
  }

  const derivedUnits = new Map<string, string>();
  if (spec.derive?.length) {
    for (const deriv of spec.derive) {
      const parsed = parseExpression(deriv.expr);
      if (!parsed.ok) return failValidation(parsed);
      const colErr = validateExpressionColumns(parsed.ast, colTypes, source.name);
      if (colErr) return failValidation(colErr);

      const producedValues: DataValue[] = [];
      for (const row of workingRows) {
        const val = evaluateExpression(parsed.ast, row);
        row[deriv.name] = val;
        producedValues.push(val);
      }
      if (!currentHeaders.includes(deriv.name)) {
        currentHeaders.push(deriv.name);
      }
      colTypes.set(deriv.name, inferValueType(producedValues));
      if (deriv.unit) derivedUnits.set(deriv.name, deriv.unit);

      const timeoutErr = checkTimeout();
      if (timeoutErr) return timeoutErr;
    }
  }

  const groupCols = spec.groupBy ?? [];
  const metricSpecs = spec.metrics ?? [];

  for (const gCol of groupCols) {
    if (!colTypes.has(gCol)) {
      return failValidation({
        ok: false,
        code: "COLUMN_NOT_FOUND",
        field: gCol,
        message: `groupBy column "${gCol}" not found in dataset "${source.name}".`,
        suggestions: suggestClosestColumns(gCol, Array.from(colTypes.keys())),
      });
    }
  }

  for (const metric of metricSpecs) {
    if (metric.fn !== "count") {
      if (!metric.column) {
        return failValidation({
          ok: false,
          code: "INVALID_QUERY_SPEC",
          field: metric.name,
          message: `Metric "${metric.name}" (${metric.fn}) requires a column name.`,
        });
      }
      const cType = colTypes.get(metric.column);
      if (!cType) {
        return failValidation({
          ok: false,
          code: "COLUMN_NOT_FOUND",
          field: metric.column,
          message: `Metric column "${metric.column}" not found in dataset "${source.name}".`,
          suggestions: suggestClosestColumns(metric.column, Array.from(colTypes.keys())),
        });
      }
      if (
        (metric.fn === "sum" || metric.fn === "avg") &&
        cType !== "number"
      ) {
        return failValidation({
          ok: false,
          code: "INVALID_TYPE",
          field: metric.column,
          message: `Metric "${metric.fn}" requires a numeric column, but "${metric.column}" is ${cType}.`,
          suggestions: ["use count or count_distinct for non-numeric columns"],
        });
      }
    }
  }

  if (groupCols.length > 0 || metricSpecs.length > 0) {
    const groups = new Map<string, { keyRow: DataRow; rows: DataRow[] }>();
    if (groupCols.length === 0) {
      groups.set("__all__", { keyRow: {}, rows: workingRows });
    } else {
      for (const row of workingRows) {
        const key = buildJoinKey(row, groupCols);
        let group = groups.get(key);
        if (!group) {
          const keyRow: DataRow = {};
          for (const gCol of groupCols) keyRow[gCol] = row[gCol] ?? null;
          group = { keyRow, rows: [] };
          groups.set(key, group);
        }
        group.rows.push(row);
      }
    }

    const aggregated: DataRow[] = [];
    const outHeaders = [...groupCols, ...metricSpecs.map((m) => m.name)];
    const outTypes = new Map<string, ColumnType>();
    for (const gCol of groupCols) outTypes.set(gCol, colTypes.get(gCol) ?? "string");

    for (const group of groups.values()) {
      const outRow: DataRow = { ...group.keyRow };
      for (const metric of metricSpecs) {
        if (metric.fn === "count") {
          outRow[metric.name] = metric.column
            ? group.rows.filter((r) => r[metric.column!] !== null && r[metric.column!] !== undefined).length
            : group.rows.length;
          outTypes.set(metric.name, "number");
          continue;
        }
        if (metric.fn === "count_distinct") {
          const distinct = new Set<string>();
          for (const r of group.rows) {
            const v = r[metric.column!];
            if (v !== null && v !== undefined) distinct.add(String(v));
          }
          outRow[metric.name] = distinct.size;
          outTypes.set(metric.name, "number");
          continue;
        }
        const values = group.rows
          .map((r) => r[metric.column!])
          .filter((v): v is DataValue => v !== null && v !== undefined);

        if (metric.fn === "sum") {
          let sum = new Decimal(0);
          let hasAny = false;
          for (const v of values) {
            if (typeof v === "number" && Number.isFinite(v)) {
              sum = sum.plus(v);
              hasAny = true;
            }
          }
          outRow[metric.name] = hasAny ? sum.toNumber() : 0;
          outTypes.set(metric.name, "number");
          continue;
        }
        if (metric.fn === "avg") {
          const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
          if (nums.length === 0) {
            outRow[metric.name] = null;
          } else {
            const sum = nums.reduce((acc, n) => acc.plus(n), new Decimal(0));
            outRow[metric.name] = sum.dividedBy(nums.length).toNumber();
          }
          outTypes.set(metric.name, "number");
          continue;
        }
        if (metric.fn === "min" || metric.fn === "max") {
          if (values.length === 0) {
            outRow[metric.name] = null;
          } else if (colTypes.get(metric.column!) === "number") {
            const nums = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
            outRow[metric.name] =
              nums.length === 0
                ? null
                : metric.fn === "min"
                  ? Math.min(...nums)
                  : Math.max(...nums);
            outTypes.set(metric.name, "number");
          } else {
            const sorted = values.map((v) => String(v)).sort((a, b) => a.localeCompare(b));
            outRow[metric.name] = metric.fn === "min" ? sorted[0] : sorted[sorted.length - 1];
            outTypes.set(metric.name, colTypes.get(metric.column!) ?? "string");
          }
        }
      }
      aggregated.push(outRow);
    }

    workingRows = aggregated;
    currentHeaders = outHeaders;
    colTypes.clear();
    for (const [k, v] of outTypes) colTypes.set(k, v);
  }

  if (spec.having) {
    const parsed = parseExpression(spec.having);
    if (!parsed.ok) return failValidation(parsed);
    const colErr = validateExpressionColumns(parsed.ast, colTypes, source.name);
    if (colErr) return failValidation(colErr);
    workingRows = workingRows.filter((row) => Boolean(evaluateExpression(parsed.ast, row)));
  }

  if (spec.sort?.length) {
    for (const s of spec.sort) {
      if (!colTypes.has(s.column)) {
        return failValidation({
          ok: false,
          code: "COLUMN_NOT_FOUND",
          field: s.column,
          message: `Sort column "${s.column}" not found in query output.`,
          suggestions: suggestClosestColumns(s.column, currentHeaders),
        });
      }
    }
    workingRows.sort((a, b) => {
      for (const s of spec.sort!) {
        const va = a[s.column] ?? null;
        const vb = b[s.column] ?? null;
        if (va === null && vb === null) continue;
        if (va === null) return 1;
        if (vb === null) return -1;
        const cmp =
          typeof va === "number" && typeof vb === "number"
            ? va - vb
            : String(va).localeCompare(String(vb));
        if (cmp !== 0) return s.dir === "asc" ? cmp : -cmp;
      }
      return 0;
    });
  }

  if (spec.limit !== undefined) {
    workingRows = workingRows.slice(0, spec.limit);
  } else if (workingRows.length > maxRows) {
    return failValidation({
      ok: false,
      code: "RESULT_LIMIT_EXCEEDED",
      message: `Query produced ${workingRows.length} rows, exceeding limit (${maxRows}). Add groupBy or limit.`,
    });
  }

  const columns = profileRowsWithHeaders(currentHeaders, workingRows).map((col) => {
    const unit = derivedUnits.get(col.name);
    return unit ? { ...col, unit } : col;
  });

  const finiteNumericColumns: string[] = [];
  for (const col of columns) {
    if (col.type !== "number") continue;
    const allFinite = workingRows.every((r) => {
      const v = r[col.name];
      return v === null || (typeof v === "number" && Number.isFinite(v));
    });
    if (allFinite) finiteNumericColumns.push(col.name);
  }

  const durationMs = Math.round(performance.now() - startMs);
  log.debug("query.end", {
    dataset_id: source.id,
    input_rows: inputRowCount,
    output_rows: workingRows.length,
    duration_ms: durationMs,
    warnings: warnings.length,
  });

  return {
    ok: true,
    columns,
    rows: workingRows,
    invariants: {
      inputRows: inputRowCount,
      outputRows: workingRows.length,
      finiteNumericColumns,
      warnings,
    },
    contentHash: computeDatasetHash(currentHeaders, workingRows),
    durationMs,
  };
}
