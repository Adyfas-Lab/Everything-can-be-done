import { describe, expect, it } from "vitest";
import {
  evaluateExpression,
  parseExpression,
  validateExpressionColumns,
} from "@/lib/data/expression";
import type { ColumnType } from "@/lib/data/types";

describe("AST expression parser and evaluator", () => {
  it("evaluates arithmetic with Decimal precision and null propagation", () => {
    const mul = parseExpression("qty * unit_price - discount");
    expect(mul.ok).toBe(true);
    if (!mul.ok) return;
    expect(evaluateExpression(mul.ast, { qty: 2, unit_price: 75000, discount: 5000 })).toBe(145000);
    expect(evaluateExpression(mul.ast, { qty: 2, unit_price: null, discount: 0 })).toBeNull();

    const decimalAdd = parseExpression("0.1 + 0.2");
    expect(decimalAdd.ok).toBe(true);
    if (!decimalAdd.ok) return;
    expect(evaluateExpression(decimalAdd.ast, {})).toBe(0.3);

    const divZero = parseExpression("amount / qty");
    expect(divZero.ok).toBe(true);
    if (!divZero.ok) return;
    expect(evaluateExpression(divZero.ast, { amount: 100, qty: 0 })).toBeNull();
  });

  it("supports whitelisted string, date, conditional, and coalesce functions", () => {
    const ifExpr = parseExpression('if(status = "paid", coalesce(net, 0), 0)');
    expect(ifExpr.ok).toBe(true);
    if (!ifExpr.ok) return;
    expect(evaluateExpression(ifExpr.ast, { status: "paid", net: 50000 })).toBe(50000);
    expect(evaluateExpression(ifExpr.ast, { status: "paid", net: null })).toBe(0);
    expect(evaluateExpression(ifExpr.ast, { status: "cancel", net: 50000 })).toBe(0);

    const daysExpr = parseExpression("days_between(start_date, end_date)");
    expect(daysExpr.ok).toBe(true);
    if (!daysExpr.ok) return;
    expect(
      evaluateExpression(daysExpr.ast, { start_date: "2026-10-01", end_date: "2026-10-06" }),
    ).toBe(5);

    const roundExpr = parseExpression("round(val, 2)");
    expect(roundExpr.ok).toBe(true);
    if (!roundExpr.ok) return;
    expect(evaluateExpression(roundExpr.ast, { val: 12.345 })).toBe(12.35);

    const textExpr = parseExpression('contains(lower(label), "abc")');
    expect(textExpr.ok).toBe(true);
    if (!textExpr.ok) return;
    expect(evaluateExpression(textExpr.ast, { label: "Item ABC-1" })).toBe(true);
  });

  it("blocks disallowed functions and returns COLUMN_NOT_FOUND with suggestions", () => {
    const badFn = parseExpression("process.exit(1)");
    expect(badFn.ok).toBe(false);
    if (!badFn.ok) {
      expect(badFn.code).toBe("INVALID_EXPRESSION");
    }

    const expr = parseExpression("amount - missing_cost");
    expect(expr.ok).toBe(true);
    if (!expr.ok) return;
    const cols = new Map<string, ColumnType>([
      ["amount", "number"],
      ["unit_cost", "number"],
      ["status", "string"],
    ]);
    const err = validateExpressionColumns(expr.ast, cols, "orders");
    expect(err).not.toBeNull();
    expect(err?.code).toBe("COLUMN_NOT_FOUND");
    expect(err?.field).toBe("missing_cost");
    expect(err?.suggestions?.length).toBeGreaterThan(0);
  });

  it("supports backtick-quoted column identifiers with spaces", () => {
    const expr = parseExpression("`unit price` * `item qty`");
    expect(expr.ok).toBe(true);
    if (!expr.ok) return;
    expect(evaluateExpression(expr.ast, { "unit price": 20000, "item qty": 3 })).toBe(60000);
  });
});
