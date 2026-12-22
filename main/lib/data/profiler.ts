import { createHash } from "node:crypto";
import type {
  ColumnMeta,
  ColumnRole,
  ColumnType,
  DataRow,
  DataValue,
} from "./types";

const PII_NAME_PATTERN =
  /(email|e-mail|phone|telp|telepon|whatsapp|address|alamat|nik|ktp|npwp|password|token|secret|buyer|customer_name|recipient|penerima|pembeli|resi|awb)/i;

const ID_NAME_PATTERN = /(^id$|_id$|^kode|_code$|^no_|number$|sku$|^ref)/i;
const DATE_NAME_PATTERN = /(date|tanggal|tgl|waktu|time|timestamp|created_at|updated_at)/i;
const STATUS_NAME_PATTERN = /(status|state|stage|kondisi|ket)/i;
const COST_NAME_PATTERN = /(cost|biaya|modal|expense|diskon|discount|fee|potongan|tax|pajak)/i;
const CURRENCY_NAME_PATTERN =
  /(amount|total|price|harga|tarif|ongkos|revenue|income|net|gross|saldo|omzet|bayar|cair|jumlah|nilai|fee|biaya|diskon|discount|cost|modal|rate)/i;

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?$/;
const DMY_DATE_PATTERN = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function tryParseDateString(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (ISO_DATE_PATTERN.test(trimmed)) {
    const datePart = trimmed.slice(0, 10);
    const [y, m, d] = datePart.split("-").map(Number);
    return isValidCalendarDate(y, m, d) ? datePart : null;
  }
  const dmy = DMY_DATE_PATTERN.exec(trimmed);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (!isValidCalendarDate(year, month, day)) return null;
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return null;
}

export function tryParseNumericString(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const isNegParen = /^\(.*\)$/.test(trimmed);
  let cleaned = trimmed
    .replace(/[()]/g, "")
    .replace(/^(rp|idr|usd|\$)\s*/i, "")
    .replace(/\s+/g, "");
  if (!cleaned) return null;

  const hasMinus = cleaned.startsWith("-") || isNegParen;
  cleaned = cleaned.replace(/^[+-]/, "");
  if (!/^[\d.,]+$/.test(cleaned)) return null;

  if (cleaned.includes(".") && cleaned.includes(",")) {
    const lastDot = cleaned.lastIndexOf(".");
    const lastComma = cleaned.lastIndexOf(",");
    cleaned =
      lastComma > lastDot
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, "");
  } else if (/^\d{1,3}(,\d{3})+$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, "");
  } else if (cleaned.includes(",") && !cleaned.includes(".")) {
    const parts = cleaned.split(",");
    cleaned =
      parts.length === 2 && parts[1].length <= 2
        ? `${parts[0]}.${parts[1]}`
        : cleaned.replace(/,/g, "");
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return null;
  return hasMinus ? -parsed : parsed;
}

export function coerceCellValue(raw: unknown): DataValue {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === "boolean") return raw;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const str = String(raw).trim();
  if (!str) return null;
  const lower = str.toLowerCase();
  if (lower === "true") return true;
  if (lower === "false") return false;
  if (lower === "null" || lower === "n/a" || lower === "-") return null;

  const dateVal = tryParseDateString(str);
  if (dateVal) return dateVal;

  const numVal = tryParseNumericString(str);
  if (numVal !== null) return numVal;

  return str;
}

function maskSample(columnName: string, value: DataValue): DataValue {
  if (value === null || typeof value !== "string") return value;
  if (!PII_NAME_PATTERN.test(columnName)) return value;
  if (value.length <= 2) return "**";
  return `${value.slice(0, 2)}***`;
}

function inferColumnType(nonNullValues: DataValue[], columnName: string): {
  type: ColumnType;
  confidence: number;
} {
  if (nonNullValues.length === 0) {
    return { type: "string", confidence: 0.2 };
  }

  let numCount = 0;
  let boolCount = 0;
  let dateCount = 0;

  for (const val of nonNullValues) {
    if (typeof val === "number") numCount += 1;
    else if (typeof val === "boolean") boolCount += 1;
    else if (typeof val === "string" && tryParseDateString(val)) dateCount += 1;
  }

  const total = nonNullValues.length;
  if (dateCount / total >= 0.85) {
    return { type: "date", confidence: Number((dateCount / total).toFixed(2)) };
  }
  if (boolCount / total >= 0.9) {
    return { type: "boolean", confidence: Number((boolCount / total).toFixed(2)) };
  }
  // Keep code-like identifiers (e.g. numeric postal codes or invoice IDs) as strings if named clearly.
  if (numCount / total >= 0.9) {
    if (ID_NAME_PATTERN.test(columnName) && nonNullValues.every((v) => String(v).length >= 5)) {
      return { type: "string", confidence: 0.7 };
    }
    return { type: "number", confidence: Number((numCount / total).toFixed(2)) };
  }

  return { type: "string", confidence: 0.9 };
}

function inferColumnRole(
  name: string,
  type: ColumnType,
  nonNullCount: number,
  distinctCount: number,
): { role: ColumnRole; unit?: string; confidence: number } {
  if (type === "date" || (type === "string" && DATE_NAME_PATTERN.test(name))) {
    return { role: "time", confidence: 0.9 };
  }

  if (ID_NAME_PATTERN.test(name)) {
    return { role: "identifier", confidence: 0.85 };
  }

  if (type === "number") {
    const isCurrency = CURRENCY_NAME_PATTERN.test(name);
    if (COST_NAME_PATTERN.test(name)) {
      return { role: "cost", unit: isCurrency ? "IDR" : undefined, confidence: 0.75 };
    }
    return { role: "measure", unit: isCurrency ? "IDR" : undefined, confidence: 0.85 };
  }

  if (type === "boolean" || (STATUS_NAME_PATTERN.test(name) && distinctCount <= 12)) {
    return { role: "status", confidence: 0.85 };
  }

  if (nonNullCount > 0 && distinctCount / nonNullCount <= 0.5 && distinctCount <= 30) {
    return { role: "dimension", confidence: 0.75 };
  }

  if (nonNullCount >= 5 && distinctCount === nonNullCount) {
    return { role: "identifier", confidence: 0.65 };
  }

  return { role: "dimension", confidence: 0.6 };
}

export function computeDatasetHash(columns: string[], rows: DataRow[]): string {
  const hash = createHash("sha256");
  hash.update(JSON.stringify(columns));
  for (const row of rows) {
    const ordered: DataValue[] = columns.map((c) => row[c] ?? null);
    hash.update(JSON.stringify(ordered));
  }
  return hash.digest("hex");
}

export function profileRowsWithHeaders(
  headers: string[],
  rows: DataRow[],
): ColumnMeta[] {
  return headers.map((name) => {
    const nonNull: DataValue[] = [];
    let nullCount = 0;
    const distinctSet = new Set<string>();
    const samples: DataValue[] = [];

    for (const row of rows) {
      const value = row[name] ?? null;
      if (value === null || value === "") {
        nullCount += 1;
        continue;
      }
      nonNull.push(value);
      distinctSet.add(String(value));
      if (samples.length < 5) {
        samples.push(maskSample(name, value));
      }
    }

    const typeInfo = inferColumnType(nonNull, name);
    const roleInfo = inferColumnRole(name, typeInfo.type, nonNull.length, distinctSet.size);

    let min: string | number | null = null;
    let max: string | number | null = null;
    if (typeInfo.type === "number") {
      const nums = nonNull.filter((v): v is number => typeof v === "number");
      if (nums.length > 0) {
        min = Math.min(...nums);
        max = Math.max(...nums);
      }
    } else if (typeInfo.type === "date") {
      const strs = nonNull
        .map((v) => String(v))
        .sort((a, b) => a.localeCompare(b));
      if (strs.length > 0) {
        min = strs[0];
        max = strs[strs.length - 1];
      }
    }

    return {
      name,
      type: typeInfo.type,
      role: roleInfo.role,
      ...(roleInfo.unit ? { unit: roleInfo.unit } : {}),
      stats: {
        nullCount,
        distinctCount: distinctSet.size,
        min,
        max,
        sample: samples,
      },
      confidence: Number(((typeInfo.confidence + roleInfo.confidence) / 2).toFixed(2)),
    };
  });
}

export function profileTabularData(
  headers: string[],
  rawRows: Array<Record<string, unknown>>,
): {
  columns: ColumnMeta[];
  rows: DataRow[];
  contentHash: string;
} {
  const cleanHeaders = headers
    .map((h) => h.trim())
    .filter(Boolean);

  const coercedRows: DataRow[] = rawRows.map((raw) => {
    const out: DataRow = {};
    for (const h of cleanHeaders) {
      out[h] = coerceCellValue(raw[h]);
    }
    return out;
  });

  const columns = profileRowsWithHeaders(cleanHeaders, coercedRows);

  // Normalize string-typed numeric columns back to strings so join/comparison types match metadata.
  const stringCols = new Set(columns.filter((c) => c.type === "string").map((c) => c.name));
  if (stringCols.size > 0) {
    for (const row of coercedRows) {
      for (const col of stringCols) {
        const val = row[col];
        if (val !== null && typeof val !== "string") {
          row[col] = String(val);
        }
      }
    }
  }

  return {
    columns,
    rows: coercedRows,
    contentHash: computeDatasetHash(cleanHeaders, coercedRows),
  };
}
