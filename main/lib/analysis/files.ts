import { createHash } from "node:crypto";
import { parse as createCsvParser } from "csv-parse";
import ExcelJS from "exceljs";
import { jakartaDay } from "@/lib/time";
export { neutralizeFormulaCell } from "@/lib/data/tabular-import";
import type {
  AmbiguousColumnInfo,
  ColumnProfile,
  FileJenis,
  IncomeRow,
  SalesRow,
  UploadedFileRecord,
  UploadedFileSummary,
} from "./types";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_UPLOAD_UNCOMPRESSED_BYTES = 25 * 1024 * 1024;
export const MAX_UPLOAD_ZIP_ENTRIES = 200;
export const MAX_UPLOAD_ROWS = 5000;
export const MAX_UPLOAD_COLS = 200;
export const MAX_FIELD_LENGTH = 200;
export const MAX_MONEY_AMOUNT = 999_999_999_999.99;

const PII_COLUMN_PATTERN =
  /(pembeli|buyer|customer|pelanggan|nama_penerima|penerima|alamat|address|hp|telp|phone|wa|whatsapp|email|resi|awb|nik)/i;

const PRICE_COLUMN_PATTERN = /(harga|price|nominal_satuan)/i;

export const ALLOWED_MAPPING_FIELDS: Record<FileJenis, { required: string[]; optional: string[] }> = {
  penjualan: {
    required: ["order_id", "produk", "qty", "harga_satuan"],
    optional: ["tanggal", "status"],
  },
  income: {
    required: ["order_id", "jumlah_bersih"],
    optional: ["potongan_total", "tanggal_cair"],
  },
};

export function sanitizeFileName(
  rawName: string,
): { safeName: string; ext: "csv" | "xlsx" } | null {
  const base = rawName.split(/[\\/]/).pop() ?? "";
  let cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[^\x20-\x7e]/g, "_")
    .trim();

  if (cleaned.length > 180) {
    const dotIdx = cleaned.lastIndexOf(".");
    const extPart = dotIdx > 0 ? cleaned.slice(dotIdx) : "";
    cleaned = `${cleaned.slice(0, Math.max(1, 180 - extPart.length))}${extPart}`;
  }

  const lower = cleaned.toLowerCase();
  let ext: "csv" | "xlsx" | null = null;
  if (lower.endsWith(".csv")) ext = "csv";
  else if (lower.endsWith(".xlsx")) ext = "xlsx";
  if (!ext) return null;

  const stem = cleaned.slice(0, -(ext.length + 1)).trim();
  const safeName = stem ? `${stem}.${ext}` : `file.${ext}`;
  return { safeName, ext };
}

export function canonicalMimeForExt(ext: "csv" | "xlsx"): string {
  return ext === "xlsx"
    ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    : "text/csv";
}

function isXlsxZipBuffer(buffer: Buffer): boolean {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  );
}

function looksBinary(buffer: Buffer): boolean {
  const sampleLen = Math.min(buffer.length, 4096);
  for (let i = 0; i < sampleLen; i += 1) {
    if (buffer[i] === 0) return true;
  }
  return false;
}

export function sniffFileBuffer(ext: "csv" | "xlsx", buffer: Buffer): boolean {
  return ext === "xlsx" ? isXlsxZipBuffer(buffer) : !looksBinary(buffer);
}

export function parseIndonesianNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const isNegativeParen = /^\(.*\)$/.test(trimmed);
  let cleaned = trimmed
    .replace(/[()]/g, "")
    .replace(/rp/gi, "")
    .replace(/\s+/g, "");

  if (!cleaned) return null;

  const hasMinus = cleaned.startsWith("-") || isNegativeParen;
  cleaned = cleaned.replace(/^[+-]/, "");

  if (!/^[\d.,]+$/.test(cleaned)) {
    return null;
  }

  // Handle Indonesian formatting ("75.000", "75.000,50") vs US ("75,000.50").
  if (cleaned.includes(".") && cleaned.includes(",")) {
    const lastDot = cleaned.lastIndexOf(".");
    const lastComma = cleaned.lastIndexOf(",");
    if (lastComma > lastDot) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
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

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function normalizeDate(
  raw: string | undefined,
  fallbackDay?: string,
): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return fallbackDay ?? jakartaDay();
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(trimmed);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (!isValidCalendarDate(y, m, d)) return null;
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const dmyMatch = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (!isValidCalendarDate(y, m, d)) return null;
    return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }

  return null;
}

export function maskSampleValue(colName: string, raw: string): string {
  const text = raw.trim();
  if (!text) return "";

  if (PII_COLUMN_PATTERN.test(colName)) {
    if (text.includes("@")) {
      const [local, domain] = text.split("@");
      return `${local.slice(0, 2)}***@${domain}`;
    }
    if (text.length <= 3) return "***";
    return `${text.slice(0, 2)}***${text.slice(-1)}`;
  }

  if (text.length > 36) {
    return `${text.slice(0, 33)}...`;
  }
  return text;
}

export function normalizeStatus(raw: string | undefined): SalesRow["status"] {
  const val = (raw ?? "").trim().toLowerCase();
  if (val.includes("batal") || val.includes("cancel")) return "batal";
  if (val.includes("retur") || val.includes("kembali") || val.includes("refund")) {
    return "retur";
  }
  if (val.includes("proses") || val.includes("kirim") || val.includes("pending")) {
    return "diproses";
  }
  return "selesai";
}

function detectCsvDelimiter(text: string): "," | ";" {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const commas = (firstLine.match(/,/g) ?? []).length;
  const semis = (firstLine.match(/;/g) ?? []).length;
  return semis > commas ? ";" : ",";
}

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === "object") {
    if ("result" in val && val.result !== undefined) {
      return cellToString(val.result);
    }
    if ("text" in val && typeof val.text === "string") {
      return val.text.trim();
    }
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText
        .map((seg) => seg.text ?? "")
        .join("")
        .trim();
    }
  }
  return "";
}

function inspectZipLimits(buffer: Buffer): void {
  const minEocdSize = 22;
  const maxCommentSize = 65535;
  if (buffer.length < minEocdSize) {
    throw new Error("File .xlsx tidak valid atau rusak.");
  }

  const searchStart = Math.max(0, buffer.length - minEocdSize - maxCommentSize);
  let eocdOffset = -1;
  for (let i = buffer.length - minEocdSize; i >= searchStart; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Struktur ZIP .xlsx tidak valid.");
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdSize = buffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (
    totalEntries === 0xffff ||
    cdSize === 0xffffffff ||
    cdOffset === 0xffffffff
  ) {
    throw new Error("Arsip .xlsx ZIP64 tidak didukung.");
  }
  if (totalEntries === 0 || totalEntries > MAX_UPLOAD_ZIP_ENTRIES) {
    throw new Error(
      `Jumlah entri arsip .xlsx (${totalEntries}) melebihi batas maksimum ${MAX_UPLOAD_ZIP_ENTRIES}.`,
    );
  }
  if (cdOffset + cdSize > buffer.length) {
    throw new Error("Central directory .xlsx tidak valid.");
  }

  let cursor = cdOffset;
  let totalUncompressed = 0;
  let seenEntries = 0;

  while (cursor < cdOffset + cdSize) {
    if (cursor + 46 > buffer.length) {
      throw new Error("Header entri .xlsx terpotong.");
    }
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error("Signature central directory .xlsx tidak valid.");
    }
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);

    if (uncompressedSize === 0xffffffff) {
      throw new Error("Ukuran entri ZIP64 .xlsx tidak didukung.");
    }

    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_UPLOAD_UNCOMPRESSED_BYTES) {
      throw new Error(
        `Ukuran hasil dekompresi .xlsx melebihi batas maksimum ${MAX_UPLOAD_UNCOMPRESSED_BYTES / (1024 * 1024)} MB.`,
      );
    }

    seenEntries += 1;
    if (seenEntries > MAX_UPLOAD_ZIP_ENTRIES) {
      throw new Error(
        `Jumlah entri arsip .xlsx melebihi batas maksimum ${MAX_UPLOAD_ZIP_ENTRIES}.`,
      );
    }

    cursor += 46 + nameLen + extraLen + commentLen;
  }

  if (seenEntries !== totalEntries) {
    throw new Error("Jumlah entri central directory .xlsx tidak konsisten.");
  }
}

async function parseCsvBounded(
  buffer: Buffer,
  delimiter: "," | ";",
): Promise<string[][]> {
  const rows: string[][] = [];
  const parser = createCsvParser({
    columns: false,
    relax_column_count: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
    delimiter,
  });

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      parser.destroy();
      reject(err);
    };

    parser.on("data", (record: string[]) => {
      if (record.length > MAX_UPLOAD_COLS) {
        fail(
          new Error(
            `Jumlah kolom (${record.length}) melebihi batas maksimum ${MAX_UPLOAD_COLS}.`,
          ),
        );
        return;
      }
      if (rows.length >= MAX_UPLOAD_ROWS + 1) {
        fail(
          new Error(
            `Jumlah baris melebihi batas maksimum ${MAX_UPLOAD_ROWS} baris.`,
          ),
        );
        return;
      }
      rows.push(record);
    });

    parser.on("error", fail);
    parser.on("end", () => {
      if (settled) return;
      settled = true;
      resolve();
    });

    const chunkSize = 64 * 1024;
    let offset = 0;
    const pump = () => {
      while (!settled && offset < buffer.length) {
        const end = Math.min(offset + chunkSize, buffer.length);
        const canContinue = parser.write(buffer.subarray(offset, end));
        offset = end;
        if (!canContinue) {
          parser.once("drain", pump);
          return;
        }
      }
      if (!settled) {
        parser.end();
      }
    };
    pump();
  });

  return rows;
}

export async function parseSpreadsheetBuffer(
  fileName: string,
  buffer: Buffer,
): Promise<{ headers: string[]; rows: Array<Record<string, string>> }> {
  const lower = fileName.toLowerCase();
  let matrix: string[][] = [];

  if (lower.endsWith(".xlsx")) {
    if (!isXlsxZipBuffer(buffer)) {
      throw new Error("File .xlsx tidak valid atau rusak.");
    }
    inspectZipLimits(buffer);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(
      buffer as unknown as Parameters<typeof wb.xlsx.load>[0],
    );
    const sheet = wb.worksheets[0];
    if (!sheet) {
      throw new Error("Workbook XLSX tidak memiliki worksheet.");
    }
    sheet.eachRow({ includeEmpty: false }, (row) => {
      if (row.cellCount > MAX_UPLOAD_COLS) {
        throw new Error(
          `Jumlah kolom (${row.cellCount}) melebihi batas maksimum ${MAX_UPLOAD_COLS}.`,
        );
      }
      const cells: string[] = [];
      for (let col = 1; col <= row.cellCount; col += 1) {
        cells.push(cellToString(row.getCell(col).value));
      }
      if (cells.some((c) => c !== "")) {
        if (matrix.length >= MAX_UPLOAD_ROWS + 1) {
          throw new Error(
            `Jumlah baris melebihi batas maksimum ${MAX_UPLOAD_ROWS} baris.`,
          );
        }
        matrix.push(cells);
      }
    });
  } else if (lower.endsWith(".csv")) {
    if (looksBinary(buffer)) {
      throw new Error("File bukan CSV teks yang valid.");
    }
    const sampleText = buffer.subarray(0, 16384).toString("utf8");
    const delimiter = detectCsvDelimiter(sampleText);
    matrix = await parseCsvBounded(buffer, delimiter);
  } else {
    throw new Error("Format file harus .csv atau .xlsx.");
  }

  if (matrix.length < 2) {
    throw new Error("File harus berisi minimal 1 baris header dan 1 baris data.");
  }

  const rawHeaders = matrix[0].map((h, idx) => h.trim() || `Kolom_${idx + 1}`);
  const seen = new Map<string, number>();
  const headers = rawHeaders.map((h) => {
    const count = seen.get(h) ?? 0;
    seen.set(h, count + 1);
    return count === 0 ? h : `${h}_${count + 1}`;
  });

  if (headers.length < 2) {
    throw new Error("File minimal harus memiliki 2 kolom.");
  }

  const dataLines = matrix.slice(1);
  if (dataLines.length > MAX_UPLOAD_ROWS) {
    throw new Error(
      `Jumlah baris (${dataLines.length}) melebihi batas maksimum ${MAX_UPLOAD_ROWS} baris.`,
    );
  }

  const rows: Array<Record<string, string>> = dataLines.map((cells) => {
    const obj: Record<string, string> = {};
    for (let i = 0; i < headers.length; i += 1) {
      obj[headers[i]] = (cells[i] ?? "").trim();
    }
    return obj;
  });

  return { headers, rows };
}

export function profileColumns(
  headers: string[],
  rows: Array<Record<string, string>>,
): ColumnProfile[] {
  return headers.map((header) => {
    const values = rows.map((r) => r[header] ?? "");
    const nonEmpty = values.filter((v) => v !== "");
    const emptyCount = values.length - nonEmpty.length;
    const kosongPersen =
      values.length > 0 ? Math.round((emptyCount / values.length) * 100) : 100;

    let tipe: ColumnProfile["tipe"] = "kosong";
    if (nonEmpty.length > 0) {
      const numericHits = nonEmpty.filter(
        (v) => parseIndonesianNumber(v) !== null,
      ).length;
      const dateHits = nonEmpty.filter((v) =>
        /^\d{4}-\d{2}-\d{2}|^\d{2}[/.-]\d{2}[/.-]\d{4}/.test(v),
      ).length;

      if (numericHits / nonEmpty.length >= 0.7) {
        tipe = "angka";
      } else if (dateHits / nonEmpty.length >= 0.7) {
        tipe = "tanggal";
      } else {
        tipe = "teks";
      }
    }

    const contohTersamar = Array.from(
      new Set(nonEmpty.slice(0, 5).map((v) => maskSampleValue(header, v))),
    ).slice(0, 3);

    return {
      nama: header,
      tipe,
      kosongPersen,
      contohTersamar,
    };
  });
}

export function detectAmbiguousColumns(
  file: Pick<UploadedFileSummary, "jenis" | "headers" | "kolomProfil">,
): AmbiguousColumnInfo[] {
  if (file.jenis !== "penjualan") return [];

  const priceCandidates = file.headers.filter((header) => {
    if (!PRICE_COLUMN_PATTERN.test(header)) return false;
    const prof = file.kolomProfil.find((p) => p.nama === header);
    return !prof || prof.tipe === "angka" || prof.kosongPersen < 100;
  });

  if (priceCandidates.length >= 2) {
    return [
      {
        field: "harga_satuan",
        kandidat: priceCandidates,
        alasan: `Ditemukan ${priceCandidates.length} kolom harga (${priceCandidates.join(", ")}). Tanyakan ke penjual kolom mana yang dipakai pembeli.`,
      },
    ];
  }
  return [];
}

export function toUploadedFileSummary(
  file: UploadedFileSummary | UploadedFileRecord,
): UploadedFileSummary {
  if ("rawRows" in file) {
    const { rawRows: _omitted, ...summary } = file;
    void _omitted;
    return summary;
  }
  return { ...file };
}

export function validateMappingSchema(
  fileMeta: Pick<UploadedFileSummary, "jenis" | "headers" | "kolomProfil">,
  mapping: Record<string, string>,
  konfirmasiPengguna = false,
):
  | { ok: true }
  | { ok: false; error: string; ambiguous?: AmbiguousColumnInfo[] } {
  const spec = ALLOWED_MAPPING_FIELDS[fileMeta.jenis];
  const allowed = new Set([...spec.required, ...spec.optional]);

  for (const field of spec.required) {
    if (!mapping[field] || mapping[field].trim() === "") {
      return {
        ok: false,
        error: `Kolom wajib "${field}" belum dipetakan.`,
      };
    }
  }

  const usedSources = new Set<string>();
  for (const [canonical, sourceCol] of Object.entries(mapping)) {
    if (!sourceCol) continue;
    if (!allowed.has(canonical)) {
      return {
        ok: false,
        error: `Kolom "${canonical}" bukan bagian dari mapping ${fileMeta.jenis}.`,
      };
    }
    if (sourceCol.length > MAX_FIELD_LENGTH) {
      return {
        ok: false,
        error: `Nama kolom sumber untuk "${canonical}" melebihi batas ${MAX_FIELD_LENGTH} karakter.`,
      };
    }
    if (!fileMeta.headers.includes(sourceCol)) {
      return {
        ok: false,
        error: `Kolom sumber "${sourceCol}" untuk "${canonical}" tidak ada di header file.`,
      };
    }
    if (usedSources.has(sourceCol)) {
      return {
        ok: false,
        error: `Kolom sumber "${sourceCol}" tidak boleh dipetakan ke dua kolom baku sekaligus.`,
      };
    }
    usedSources.add(sourceCol);
  }

  const ambiguous = detectAmbiguousColumns(fileMeta);
  if (
    fileMeta.jenis === "penjualan" &&
    ambiguous.length > 0 &&
    !konfirmasiPengguna
  ) {
    return {
      ok: false,
      ambiguous,
      error: `Kolom harga ambigu (${ambiguous[0].kandidat.join(", ")}). Wajib konfirmasi penjual lewat tanya_pengguna sebelum petakan_kolom dengan konfirmasi_pengguna=true.`,
    };
  }

  return { ok: true };
}

export type TransformedSalesRow = Omit<SalesRow, "id"> & {
  sourceRowIndex: number;
};

export type TransformedIncomeRow = Omit<IncomeRow, "id"> & {
  sourceRowIndex: number;
  rowHash: string;
};

export function transformSalesRows(
  rawRows: Array<Record<string, string>>,
  mapping: Record<string, string>,
  fallbackDay?: string,
):
  | {
      ok: true;
      rows: TransformedSalesRow[];
      barisMasuk: number;
      duplikatDihapus: number;
      konflikBaris: number;
    }
  | { ok: false; error: string } {
  const seenHashes = new Set<string>();
  const seenKeys = new Map<string, string>();
  const rows: TransformedSalesRow[] = [];
  let duplikatDihapus = 0;
  let konflikBaris = 0;

  for (let i = 0; i < rawRows.length; i += 1) {
    const raw = rawRows[i];
    const orderId = (raw[mapping.order_id] ?? "").trim();
    const produk = (raw[mapping.produk] ?? "").trim();
    const qtyNum = parseIndonesianNumber(raw[mapping.qty] ?? "");
    const hargaNum = parseIndonesianNumber(raw[mapping.harga_satuan] ?? "");

    if (!orderId || !produk || qtyNum === null || hargaNum === null) {
      return {
        ok: false,
        error: `Baris ke-${i + 2} tidak valid (order_id, produk, qty, atau harga_satuan kosong/bukan angka).`,
      };
    }

    if (orderId.length > MAX_FIELD_LENGTH || produk.length > MAX_FIELD_LENGTH) {
      return {
        ok: false,
        error: `Baris ke-${i + 2} tidak valid (order_id atau produk melebihi ${MAX_FIELD_LENGTH} karakter).`,
      };
    }

    const qtyRounded = Math.round(qtyNum);
    const hargaRounded = Math.round(hargaNum);
    if (qtyRounded <= 0) {
      return {
        ok: false,
        error: `Baris ke-${i + 2} tidak valid (qty harus lebih besar dari 0).`,
      };
    }
    if (hargaRounded < 0 || hargaRounded > MAX_MONEY_AMOUNT) {
      return {
        ok: false,
        error: `Baris ke-${i + 2} tidak valid (harga_satuan di luar rentang yang diizinkan).`,
      };
    }

    const tanggal = normalizeDate(
      mapping.tanggal ? raw[mapping.tanggal] : undefined,
      fallbackDay,
    );
    if (!tanggal) {
      return {
        ok: false,
        error: `Baris ke-${i + 2} tidak valid (format tanggal tidak dikenali atau tidak valid).`,
      };
    }

    const status = normalizeStatus(
      mapping.status ? raw[mapping.status] : undefined,
    );

    const rowHash = createHash("sha256")
      .update(`${orderId}|${produk}|${qtyNum}|${hargaNum}|${tanggal}|${status}`)
      .digest("hex")
      .slice(0, 16);

    const isDuplicate = seenHashes.has(rowHash);
    seenHashes.add(rowHash);
    if (isDuplicate) {
      duplikatDihapus += 1;
    } else {
      const key = `${orderId}|${produk}`;
      const existingHash = seenKeys.get(key);
      if (existingHash && existingHash !== rowHash) {
        konflikBaris += 1;
      }
      seenKeys.set(key, rowHash);
    }

    rows.push({
      sourceRowIndex: i + 1,
      orderId,
      produk,
      qty: qtyRounded,
      hargaSatuan: hargaRounded,
      tanggal,
      status,
      rowHash,
      isDuplicate,
      excluded: isDuplicate,
    });
  }

  return {
    ok: true,
    rows,
    barisMasuk: rows.length - duplikatDihapus,
    duplikatDihapus,
    konflikBaris,
  };
}

export function transformIncomeRows(
  rawRows: Array<Record<string, string>>,
  mapping: Record<string, string>,
  fallbackDay?: string,
):
  | {
      ok: true;
      rows: TransformedIncomeRow[];
      barisMasuk: number;
      duplikatDihapus: number;
      konflikBaris: number;
    }
  | { ok: false; error: string } {
  const seenIncome = new Map<string, TransformedIncomeRow>();
  let duplikatDihapus = 0;
  let konflikBaris = 0;

  for (let i = 0; i < rawRows.length; i += 1) {
    const raw = rawRows[i];
    const orderId = (raw[mapping.order_id] ?? "").trim();
    const jumlahBersihRaw = parseIndonesianNumber(raw[mapping.jumlah_bersih] ?? "");

    if (!orderId || jumlahBersihRaw === null) {
      return {
        ok: false,
        error: `Baris income ke-${i + 2} tidak valid (order_id atau jumlah_bersih kosong/bukan angka).`,
      };
    }

    if (orderId.length > MAX_FIELD_LENGTH) {
      return {
        ok: false,
        error: `Baris income ke-${i + 2} tidak valid (order_id melebihi ${MAX_FIELD_LENGTH} karakter).`,
      };
    }

    const jumlahBersih = Math.round(jumlahBersihRaw);
    if (Math.abs(jumlahBersih) > MAX_MONEY_AMOUNT) {
      return {
        ok: false,
        error: `Baris income ke-${i + 2} tidak valid (jumlah_bersih di luar rentang yang diizinkan).`,
      };
    }

    let potonganTotal: number | null = null;
    if (mapping.potongan_total) {
      const cell = (raw[mapping.potongan_total] ?? "").trim();
      if (cell !== "") {
        const parsedPot = parseIndonesianNumber(cell);
        if (parsedPot === null) {
          return {
            ok: false,
            error: `Baris income ke-${i + 2} tidak valid (potongan_total bukan angka).`,
          };
        }
        const roundedPot = Math.round(parsedPot);
        if (roundedPot < 0 || roundedPot > MAX_MONEY_AMOUNT) {
          return {
            ok: false,
            error: `Baris income ke-${i + 2} tidak valid (potongan_total tidak boleh negatif atau melebihi batas).`,
          };
        }
        potonganTotal = roundedPot;
      }
    }

    const tanggalCair = normalizeDate(
      mapping.tanggal_cair ? raw[mapping.tanggal_cair] : undefined,
      fallbackDay,
    );
    if (!tanggalCair) {
      return {
        ok: false,
        error: `Baris income ke-${i + 2} tidak valid (format tanggal_cair tidak dikenali atau tidak valid).`,
      };
    }

    const rowHash = createHash("sha256")
      .update(`${orderId}|${jumlahBersih}|${potonganTotal ?? ""}|${tanggalCair}`)
      .digest("hex")
      .slice(0, 16);

    const row: TransformedIncomeRow = {
      sourceRowIndex: i + 1,
      orderId,
      jumlahBersih,
      potonganTotal,
      tanggalCair,
      isRefund: false,
      rowHash,
    };

    const existing = seenIncome.get(orderId);
    if (existing) {
      if (existing.jumlahBersih === row.jumlahBersih) {
        duplikatDihapus += 1;
      } else {
        konflikBaris += 1;
        seenIncome.set(`${orderId}#${i}`, row);
      }
    } else {
      seenIncome.set(orderId, row);
    }
  }

  const rows = Array.from(seenIncome.values());
  return {
    ok: true,
    rows,
    barisMasuk: rows.length,
    duplikatDihapus,
    konflikBaris,
  };
}
