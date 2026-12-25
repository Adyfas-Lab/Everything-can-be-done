import { describe, expect, it } from "vitest";
import { TOOL_ALLOWLIST } from "@/lib/agent/tools";
import {
  applyWhitelistedTransforms,
  isSupportedTabularFileName,
  neutralizeFormulaCell,
  validateRowsAgainstRecordSchema,
} from "@/lib/data/tabular-import";
import type { ColumnMeta } from "@/lib/data/types";

describe("tabular import helpers and security guards", () => {
  it("accepts only csv and xlsx file extensions", () => {
    expect(isSupportedTabularFileName("sales.csv")).toBe("csv");
    expect(isSupportedTabularFileName("REPORT.XLSX")).toBe("xlsx");
    expect(isSupportedTabularFileName("legacy.xls")).toBeNull();
    expect(isSupportedTabularFileName("doc.pdf")).toBeNull();
    expect(isSupportedTabularFileName("photo.png")).toBeNull();
  });

  it("neutralizes spreadsheet formula injection prefixes", () => {
    expect(neutralizeFormulaCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(neutralizeFormulaCell("+1+1")).toBe("'+1+1");
    expect(neutralizeFormulaCell("@cmd")).toBe("'@cmd");
    expect(neutralizeFormulaCell("Normal text")).toBe("Normal text");
  });

  it("applies whitelisted deterministic transforms", () => {
    const res = applyWhitelistedTransforms(
      ["Produk", "Qty"],
      [
        { Produk: "  Kaos  ", Qty: "1,200" },
        { Produk: "   ", Qty: "  " },
      ],
      [
        { op: "drop_empty_rows" },
        { op: "trim" },
        { op: "rename", from: "Produk", to: "produk" },
        { op: "parse_number", column: "Qty" },
      ],
    );

    expect(res.headers).toEqual(["produk", "Qty"]);
    expect(res.rows).toEqual([{ produk: "Kaos", Qty: 1200 }]);
  });

  it("validates record import rows all-or-nothing with row-level errors", () => {
    const schemaColumns: ColumnMeta[] = [
      {
        name: "tanggal",
        type: "date",
        role: "time",
        stats: { nullCount: 0, distinctCount: 0, sample: [] },
        confidence: 1,
      },
      {
        name: "nominal",
        type: "number",
        role: "measure",
        stats: { nullCount: 0, distinctCount: 0, sample: [] },
        confidence: 1,
      },
    ];

    const res = validateRowsAgainstRecordSchema({
      rawRows: [
        { tgl: "2026-12-01", amt: "50000" },
        { tgl: "bukan-tanggal", amt: "abc" },
      ],
      mapping: [
        { source: "tgl", target: "tanggal" },
        { source: "amt", target: "nominal" },
      ],
      schemaColumns,
    });

    expect(res.validRows).toHaveLength(1);
    expect(res.errors).toHaveLength(2);
    expect(res.errors[0].row).toBe(3);
    expect(TOOL_ALLOWLIST.has("import_records")).toBe(false);
    expect(TOOL_ALLOWLIST.has("import_tabular_file")).toBe(true);
  });
});
