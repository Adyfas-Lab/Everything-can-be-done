import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseSpreadsheetBuffer } from "@/lib/analysis/files";
import { profileTabularData } from "@/lib/data/profiler";
import { executeQuerySpec } from "@/lib/data/query-engine";

async function loadFixtureBundle(fileName: string, id: string) {
  const fullPath = path.join(process.cwd(), "fixtures", fileName);
  const buffer = await readFile(fullPath);
  const parsed = await parseSpreadsheetBuffer(fileName, buffer);
  const profiled = profileTabularData(parsed.headers, parsed.rows);
  return {
    id,
    name: fileName,
    columns: profiled.columns,
    rows: profiled.rows,
  };
}

describe("generic QuerySpec engine across diverse business fixtures (V-02, V-03)", () => {
  it("computes exact totals for F-RETAIL without cost column and with joined unit cost", async () => {
    const retail = await loadFixtureBundle("retail_income.csv", "ds_retail");

    const allTotal = executeQuerySpec(
      {
        source: "ds_retail",
        metrics: [
          { name: "row_count", fn: "count" },
          { name: "total_net", fn: "sum", column: "jumlah_bersih" },
          { name: "total_qty", fn: "sum", column: "qty" },
        ],
      },
      { ds_retail: retail },
    );
    expect(allTotal.ok).toBe(true);
    if (!allTotal.ok) return;
    expect(allTotal.rows[0]).toEqual({
      row_count: 12,
      total_net: 1280000,
      total_qty: 20,
    });

    const paidByProduct = executeQuerySpec(
      {
        source: "ds_retail",
        where: 'status_bayar = "lunas"',
        groupBy: ["produk"],
        metrics: [
          { name: "total_net", fn: "sum", column: "jumlah_bersih" },
          { name: "total_qty", fn: "sum", column: "qty" },
        ],
        sort: [{ column: "produk", dir: "asc" }],
      },
      { ds_retail: retail },
    );
    expect(paidByProduct.ok).toBe(true);
    if (!paidByProduct.ok) return;
    expect(paidByProduct.rows).toEqual([
      { produk: "A", total_net: 525000, total_qty: 7 },
      { produk: "B", total_net: 400000, total_qty: 5 },
      { produk: "C", total_net: 160000, total_qty: 4 },
    ]);

    const unitCosts = profileTabularData(
      ["produk", "unit_cost"],
      [
        { produk: "A", unit_cost: 50000 },
        { produk: "B", unit_cost: 30000 },
        { produk: "C", unit_cost: 20000 },
      ],
    );
    const profit = executeQuerySpec(
      {
        source: "ds_retail",
        joins: [{ with: "ds_costs", how: "left", on: [{ left: "produk", right: "produk" }] }],
        where: 'status_bayar = "lunas"',
        derive: [{ name: "profit", expr: "jumlah_bersih - qty * unit_cost", unit: "IDR" }],
        groupBy: ["produk"],
        metrics: [{ name: "total_profit", fn: "sum", column: "profit" }],
        sort: [{ column: "produk", dir: "asc" }],
      },
      {
        ds_retail: retail,
        ds_costs: {
          id: "ds_costs",
          name: "unit_costs",
          columns: unitCosts.columns,
          rows: unitCosts.rows,
        },
      },
    );
    expect(profit.ok).toBe(true);
    if (!profit.ok) return;
    expect(profit.rows).toEqual([
      { produk: "A", total_profit: 175000 },
      { produk: "B", total_profit: 250000 },
      { produk: "C", total_profit: 80000 },
    ]);
    const grandTotal = profit.rows.reduce((sum, r) => sum + Number(r.total_profit), 0);
    expect(grandTotal).toBe(505000);
  });

  it("computes exact totals for F-SERVICE using identical generic QuerySpec engine", async () => {
    const service = await loadFixtureBundle("service_invoices.csv", "ds_service");
    const result = executeQuerySpec(
      {
        source: "ds_service",
        where: 'status_kerja = "selesai"',
        derive: [{ name: "revenue", expr: "jam * tarif_per_jam", unit: "IDR" }],
        groupBy: ["klien"],
        metrics: [
          { name: "total_hours", fn: "sum", column: "jam" },
          { name: "total_revenue", fn: "sum", column: "revenue" },
        ],
        sort: [{ column: "klien", dir: "asc" }],
      },
      { ds_service: service },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows).toEqual([
      { klien: "Klien A", total_hours: 10, total_revenue: 2000000 },
      { klien: "Klien B", total_hours: 10, total_revenue: 1500000 },
    ]);
    expect(result.rows.reduce((s, r) => s + Number(r.total_revenue), 0)).toBe(3500000);
  });

  it("computes exact totals for F-CLINIC XLSX using identical generic QuerySpec engine", async () => {
    const clinic = await loadFixtureBundle("clinic_invoices.xlsx", "ds_clinic");
    const result = executeQuerySpec(
      {
        source: "ds_clinic",
        where: 'status_bayar = "Lunas"',
        derive: [{ name: "net_revenue", expr: "tarif - diskon", unit: "IDR" }],
        groupBy: ["tindakan"],
        metrics: [
          { name: "rows", fn: "count" },
          { name: "total_net", fn: "sum", column: "net_revenue" },
        ],
        sort: [{ column: "tindakan", dir: "asc" }],
      },
      { ds_clinic: clinic },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows).toEqual([
      { tindakan: "Konsultasi", rows: 3, total_net: 420000 },
      { tindakan: "Scaling", rows: 2, total_net: 750000 },
      { tindakan: "Tambal", rows: 1, total_net: 250000 },
    ]);
    expect(result.rows.reduce((s, r) => s + Number(r.total_net), 0)).toBe(1420000);
  });

  it("returns structured errors for missing columns, invalid sum types, and warns on duplicate join keys", async () => {
    const retail = await loadFixtureBundle("retail_income.csv", "ds_retail");

    const missingCol = executeQuerySpec(
      {
        source: "ds_retail",
        derive: [{ name: "margin", expr: "jumlah_bersih - missing_unit_cost" }],
      },
      { ds_retail: retail },
    );
    expect(missingCol.ok).toBe(false);
    if (!missingCol.ok) {
      expect(missingCol.code).toBe("COLUMN_NOT_FOUND");
      expect(missingCol.field).toBe("missing_unit_cost");
    }

    const badSum = executeQuerySpec(
      {
        source: "ds_retail",
        metrics: [{ name: "bad", fn: "sum", column: "produk" }],
      },
      { ds_retail: retail },
    );
    expect(badSum.ok).toBe(false);
    if (!badSum.ok) {
      expect(badSum.code).toBe("INVALID_TYPE");
      expect(badSum.field).toBe("produk");
    }

    const dupRight = profileTabularData(
      ["produk", "tag"],
      [
        { produk: "A", tag: "t1" },
        { produk: "A", tag: "t2" },
      ],
    );
    const dupJoin = executeQuerySpec(
      {
        source: "ds_retail",
        joins: [{ with: "ds_tags", how: "left", on: [{ left: "produk", right: "produk" }] }],
      },
      {
        ds_retail: retail,
        ds_tags: { id: "ds_tags", name: "tags", columns: dupRight.columns, rows: dupRight.rows },
      },
    );
    expect(dupJoin.ok).toBe(true);
    if (dupJoin.ok) {
      expect(dupJoin.invariants.warnings.length).toBeGreaterThan(0);
      expect(dupJoin.invariants.warnings[0]).toContain("duplicate key");
    }
  });
});
