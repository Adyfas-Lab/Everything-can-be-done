import { createHash } from "node:crypto";
import { parse as parseCsv } from "csv-parse/sync";
import ExcelJS from "exceljs";
import type {
  AmbiguousColumnInfo,
  ColumnProfile,
  FileJenis,
  IncomeRow,
  SalesRow,
  UploadedFileRecord,
  UploadedFileSummary,
  WorkspaceData,
} from "./types";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_UPLOAD_ROWS = 5000;

const PII_COLUMN_PATTERN =
  /(pembeli|buyer|customer|pelanggan|nama_penerima|penerima|alamat|address|hp|telp|phone|wa|whatsapp|email|resi|awb|nik)/i;

const PRICE_COLUMN_PATTERN = /(harga|price|nominal_satuan)/i;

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

function normalizeStatus(raw: string | undefined): SalesRow["status"] {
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

async function parseSpreadsheetBuffer(
  fileName: string,
  buffer: Buffer,
): Promise<{ headers: string[]; rows: Array<Record<string, string>> }> {
  const lower = fileName.toLowerCase();
  let matrix: string[][] = [];

  if (lower.endsWith(".xlsx")) {
    if (!isXlsxZipBuffer(buffer)) {
      throw new Error("File .xlsx tidak valid atau rusak.");
    }
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(
      buffer as unknown as Parameters<typeof wb.xlsx.load>[0],
    );
    const sheet = wb.worksheets[0];
    if (!sheet) {
      throw new Error("Workbook XLSX tidak memiliki worksheet.");
    }
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      for (let col = 1; col <= row.cellCount; col += 1) {
        cells.push(cellToString(row.getCell(col).value));
      }
      if (cells.some((c) => c !== "")) {
        matrix.push(cells);
      }
    });
  } else if (lower.endsWith(".csv")) {
    if (looksBinary(buffer)) {
      throw new Error("File bukan CSV teks yang valid.");
    }
    const text = buffer.toString("utf8");
    const delimiter = detectCsvDelimiter(text);
    matrix = parseCsv(text, {
      columns: false,
      relax_column_count: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
      delimiter,
    }) as string[][];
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

function profileColumns(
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
        /^\d{4}-\d{2}-\d{2}|^\d{2}[/-]\d{2}[/-]\d{4}/.test(v),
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
  file: UploadedFileRecord,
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
  file: UploadedFileRecord,
): UploadedFileSummary {
  const { rawRows: _omitted, ...summary } = file;
  void _omitted;
  return summary;
}

export async function ingestUploadedFile(
  ws: WorkspaceData,
  input: {
    fileName: string;
    mime: string;
    buffer: Buffer;
    jenis: FileJenis;
  },
): Promise<
  | {
      ok: true;
      file: UploadedFileSummary;
      kolomAmbigu: AmbiguousColumnInfo[];
    }
  | { ok: false; error: string; statusCode: 400 | 409 }
> {
  if (input.buffer.length === 0) {
    return { ok: false, error: "File kosong.", statusCode: 400 };
  }
  if (input.buffer.length > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: "Ukuran file melebihi batas maksimum 5 MB.",
      statusCode: 400,
    };
  }

  const sha256 = createHash("sha256").update(input.buffer).digest("hex");
  const duplicate = ws.files.find((f) => f.sha256 === sha256);
  if (duplicate) {
    return {
      ok: false,
      error: `File ini sudah pernah diunggah sebagai "${duplicate.nama}" (${duplicate.id}).`,
      statusCode: 409,
    };
  }

  let parsed: { headers: string[]; rows: Array<Record<string, string>> };
  try {
    parsed = await parseSpreadsheetBuffer(input.fileName, input.buffer);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal membaca isi file.",
      statusCode: 400,
    };
  }

  const kolomProfil = profileColumns(parsed.headers, parsed.rows);
  const sampleTersamar = parsed.rows.slice(0, 5).map((row) => {
    const masked: Record<string, string> = {};
    for (const h of parsed.headers) {
      masked[h] = maskSampleValue(h, row[h] ?? "");
    }
    return masked;
  });

  const record: UploadedFileRecord = {
    id: `file_${ws.files.length + 1}_${sha256.slice(0, 6)}`,
    jenis: input.jenis,
    nama: input.fileName,
    mime: input.mime || "text/csv",
    ukuran: input.buffer.length,
    sha256,
    rowCount: parsed.rows.length,
    headers: parsed.headers,
    kolomProfil,
    sampleTersamar,
    rawRows: parsed.rows,
    status: "terunggah",
    uploadedAt: new Date().toISOString(),
  };

  ws.files.unshift(record);
  return {
    ok: true,
    file: toUploadedFileSummary(record),
    kolomAmbigu: detectAmbiguousColumns(record),
  };
}

export function applyColumnMapping(
  ws: WorkspaceData,
  fileId: string,
  mapping: Record<string, string>,
  konfirmasiPengguna = false,
):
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
    } {
  const file = ws.files.find((f) => f.id === fileId);
  if (!file) {
    return { ok: false, error: `File "${fileId}" tidak ditemukan di workspace.` };
  }

  const requiredFields =
    file.jenis === "penjualan"
      ? ["order_id", "produk", "qty", "harga_satuan"]
      : ["order_id", "jumlah_bersih"];

  for (const field of requiredFields) {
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
    if (!file.headers.includes(sourceCol)) {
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

  const ambiguous = detectAmbiguousColumns(file);
  if (
    file.jenis === "penjualan" &&
    ambiguous.length > 0 &&
    !konfirmasiPengguna
  ) {
    return {
      ok: false,
      ambiguous,
      error: `Kolom harga ambigu (${ambiguous[0].kandidat.join(", ")}). Wajib konfirmasi penjual lewat tanya_pengguna sebelum petakan_kolom dengan konfirmasi_pengguna=true.`,
    };
  }

  if (file.jenis === "penjualan") {
    const seenHashes = new Set<string>();
    const seenKeys = new Map<string, string>();
    const nextSales: SalesRow[] = [];
    let duplikatDihapus = 0;
    let konflikBaris = 0;

    for (let i = 0; i < file.rawRows.length; i += 1) {
      const raw = file.rawRows[i];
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

      const tanggal =
        (mapping.tanggal ? raw[mapping.tanggal] : "")?.trim() ||
        new Date().toISOString().slice(0, 10);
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

      const existingProd = ws.products.get(produk);
      if (!existingProd) {
        ws.products.set(produk, {
          nama: produk,
          hpp: null,
          hargaJual: Math.round(hargaNum),
        });
      } else if (!isDuplicate) {
        existingProd.hargaJual = Math.round(hargaNum);
      }

      nextSales.push({
        id: `sr_${i + 1}`,
        orderId,
        produk,
        qty: Math.round(qtyNum),
        hargaSatuan: Math.round(hargaNum),
        tanggal,
        status,
        rowHash,
        isDuplicate,
        excluded: isDuplicate,
      });
    }

    ws.salesRows = nextSales;
    ws.datasets = {};
    ws.pendingActions = [];
    ws.approvalDecisions = new Map();

    file.status = "terpetakan";
    file.mapping = { ...mapping };
    file.duplikatDihapus = duplikatDihapus;
    file.konflikBaris = konflikBaris;
    file.confirmedAt = new Date().toISOString();

    const produkHppKosong: string[] = [];
    for (const row of nextSales) {
      if (row.excluded) continue;
      const prod = ws.products.get(row.produk);
      if (!prod || prod.hpp === null || prod.hpp < 0) {
        if (!produkHppKosong.includes(row.produk)) {
          produkHppKosong.push(row.produk);
        }
      }
    }

    return {
      ok: true,
      file: toUploadedFileSummary(file),
      barisMasuk: nextSales.length - duplikatDihapus,
      duplikatDihapus,
      konflikBaris,
      produkHppKosong,
    };
  }

  // Normalize income rows, collapsing exact duplicate order payouts.
  const seenIncome = new Map<string, IncomeRow>();
  let duplikatDihapus = 0;
  let konflikBaris = 0;

  for (let i = 0; i < file.rawRows.length; i += 1) {
    const raw = file.rawRows[i];
    const orderId = (raw[mapping.order_id] ?? "").trim();
    const jumlahBersih = parseIndonesianNumber(raw[mapping.jumlah_bersih] ?? "");
    const potonganTotal = mapping.potongan_total
      ? parseIndonesianNumber(raw[mapping.potongan_total] ?? "")
      : null;
    const tanggalCair =
      (mapping.tanggal_cair ? raw[mapping.tanggal_cair] : "")?.trim() ||
      new Date().toISOString().slice(0, 10);

    if (!orderId || jumlahBersih === null) {
      return {
        ok: false,
        error: `Baris income ke-${i + 2} tidak valid (order_id atau jumlah_bersih kosong/bukan angka).`,
      };
    }

    const row: IncomeRow = {
      id: `ir_${i + 1}`,
      orderId,
      jumlahBersih: Math.round(jumlahBersih),
      potonganTotal: potonganTotal !== null ? Math.round(potonganTotal) : null,
      tanggalCair,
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

  ws.incomeRows = Array.from(seenIncome.values());
  ws.datasets.rekonsiliasi = undefined;
  ws.datasets.ringkasanEksekutif = undefined;

  file.status = "terpetakan";
  file.mapping = { ...mapping };
  file.duplikatDihapus = duplikatDihapus;
  file.konflikBaris = konflikBaris;
  file.confirmedAt = new Date().toISOString();

  return {
    ok: true,
    file: toUploadedFileSummary(file),
    barisMasuk: ws.incomeRows.length,
    duplikatDihapus,
    konflikBaris,
    produkHppKosong: [],
  };
}
