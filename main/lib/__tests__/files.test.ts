import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  canonicalMimeForExt,
  detectAmbiguousColumns,
  normalizeDate,
  parseIndonesianNumber,
  parseSpreadsheetBuffer,
  profileColumns,
  sanitizeFileName,
  sniffFileBuffer,
  transformIncomeRows,
  transformSalesRows,
  validateMappingSchema,
} from "@/lib/analysis";

describe("file sanitization and sniff checks", () => {
  it("sanitizes traversal names and enforces allowed extensions", () => {
    expect(sanitizeFileName("../../penjualan.CSV")).toEqual({
      safeName: "penjualan.csv",
      ext: "csv",
    });
    expect(sanitizeFileName("laporan.xlsx")).toEqual({
      safeName: "laporan.xlsx",
      ext: "xlsx",
    });
    expect(sanitizeFileName("malware.exe")).toBeNull();
    expect(sanitizeFileName("notes.txt")).toBeNull();
    expect(canonicalMimeForExt("csv")).toBe("text/csv");
    expect(canonicalMimeForExt("xlsx")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
  });

  it("sniffs xlsx magic bytes and rejects binary csv", () => {
    expect(
      sniffFileBuffer("xlsx", Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00])),
    ).toBe(true);
    expect(sniffFileBuffer("xlsx", Buffer.from("not-a-zip"))).toBe(false);
    expect(sniffFileBuffer("csv", Buffer.from("a,b\n1,2\n"))).toBe(true);
    expect(sniffFileBuffer("csv", Buffer.from([0x61, 0x00, 0x62]))).toBe(false);
  });
});

describe("Indonesian numbers and calendar date validation", () => {
  it("parses Indonesian and US currency formats", () => {
    expect(parseIndonesianNumber("75.000")).toBe(75000);
    expect(parseIndonesianNumber("1.250,50")).toBe(1250.5);
    expect(parseIndonesianNumber("Rp 10.000")).toBe(10000);
    expect(parseIndonesianNumber("(5.000)")).toBe(-5000);
    expect(parseIndonesianNumber("abc")).toBeNull();
  });

  it("validates real calendar dates and rejects impossible dates", () => {
    expect(normalizeDate("2026-12-19")).toBe("2026-12-19");
    expect(normalizeDate("19/12/2026")).toBe("2026-12-19");
    expect(normalizeDate("19-12-2026")).toBe("2026-12-19");
    expect(normalizeDate("19.12.2026")).toBe("2026-12-19");
    expect(normalizeDate("", "2026-12-20")).toBe("2026-12-20");
    expect(normalizeDate("31/02/2026")).toBeNull();
    expect(normalizeDate("99/99/2026")).toBeNull();
  });
});

describe("spreadsheet parsing, ambiguity, and row transformations", () => {
  it("parses semicolon CSV with BOM and detects price ambiguity", async () => {
    const csv =
      "\uFEFFNo Pesanan;Produk;Qty;Harga Awal;Harga Diskon;Tanggal\nINV-1;Kaos;2;75.000;70.000;2026-12-10\n";
    const parsed = await parseSpreadsheetBuffer("test.csv", Buffer.from(csv));
    expect(parsed.headers).toEqual([
      "No Pesanan",
      "Produk",
      "Qty",
      "Harga Awal",
      "Harga Diskon",
      "Tanggal",
    ]);
    expect(parsed.rows).toHaveLength(1);

    const meta = {
      jenis: "penjualan" as const,
      headers: parsed.headers,
      kolomProfil: profileColumns(parsed.headers, parsed.rows),
    };
    const amb = detectAmbiguousColumns(meta);
    expect(amb).toHaveLength(1);
    expect(amb[0].kandidat).toEqual(["Harga Awal", "Harga Diskon"]);

    const mapping = {
      order_id: "No Pesanan",
      produk: "Produk",
      qty: "Qty",
      harga_satuan: "Harga Diskon",
      tanggal: "Tanggal",
    };
    expect(validateMappingSchema(meta, mapping, false).ok).toBe(false);
    expect(validateMappingSchema(meta, mapping, true).ok).toBe(true);
  });

  it("rejects mismatched mapping fields, missing required fields, and duplicate sources", () => {
    const incomeMeta = {
      jenis: "income" as const,
      headers: ["Order", "Net", "Produk"],
      kolomProfil: [],
    };
    expect(
      validateMappingSchema(incomeMeta, {
        order_id: "Order",
        jumlah_bersih: "Net",
        produk: "Produk",
      }).ok,
    ).toBe(false);

    const salesMeta = {
      jenis: "penjualan" as const,
      headers: ["Order", "Produk", "Qty", "Harga"],
      kolomProfil: [],
    };
    expect(
      validateMappingSchema(salesMeta, {
        order_id: "Order",
        produk: "Produk",
        harga_satuan: "Harga",
      }).ok,
    ).toBe(false);
    expect(
      validateMappingSchema(salesMeta, {
        order_id: "Order",
        produk: "Produk",
        qty: "Order",
        harga_satuan: "Harga",
      }).ok,
    ).toBe(false);
  });

  it("transforms sales rows, marks duplicates, and rejects qty <= 0", () => {
    const mapping = {
      order_id: "order_id",
      produk: "produk",
      qty: "qty",
      harga_satuan: "harga",
      tanggal: "tanggal",
    };
    const res = transformSalesRows(
      [
        {
          order_id: "INV-1",
          produk: "Kaos",
          qty: "2",
          harga: "75.000",
          tanggal: "2026-12-10",
        },
        {
          order_id: "INV-1",
          produk: "Kaos",
          qty: "2",
          harga: "75.000",
          tanggal: "2026-12-10",
        },
        {
          order_id: "INV-1",
          produk: "Kaos",
          qty: "3",
          harga: "75.000",
          tanggal: "2026-12-10",
        },
      ],
      mapping,
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.barisMasuk).toBe(2);
      expect(res.duplikatDihapus).toBe(1);
      expect(res.konflikBaris).toBe(1);
      expect(res.rows[1].isDuplicate).toBe(true);
      expect(res.rows[1].excluded).toBe(true);
    }

    const badQty = transformSalesRows(
      [
        {
          order_id: "INV-2",
          produk: "Topi",
          qty: "0",
          harga: "50000",
          tanggal: "2026-12-10",
        },
      ],
      mapping,
    );
    expect(badQty.ok).toBe(false);
  });

  it("handles income duplicate drops vs conflicts and rejects negative deduction", () => {
    const mapping = {
      order_id: "order",
      jumlah_bersih: "net",
      potongan_total: "fee",
      tanggal_cair: "tgl",
    };
    const res = transformIncomeRows(
      [
        { order: "INV-1", net: "100.000", fee: "8.000", tgl: "2026-12-12" },
        { order: "INV-1", net: "100.000", fee: "8.000", tgl: "2026-12-12" },
        { order: "INV-1", net: "95.000", fee: "13.000", tgl: "2026-12-12" },
      ],
      mapping,
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.barisMasuk).toBe(2);
      expect(res.duplikatDihapus).toBe(1);
      expect(res.konflikBaris).toBe(1);
      expect(res.rows[0].rowHash).toBe(
        createHash("sha256")
          .update("INV-1|100000|8000|2026-12-12")
          .digest("hex")
          .slice(0, 16),
      );
    }

    const badFee = transformIncomeRows(
      [{ order: "INV-2", net: "50.000", fee: "-1.000", tgl: "2026-12-12" }],
      mapping,
    );
    expect(badFee.ok).toBe(false);
  });
});
