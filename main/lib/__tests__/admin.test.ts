import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  getAdminOverview,
  isLimitValuesEqual,
  parseAdminLimitsFormData,
} from "@/lib/db/services/admin";

function makeFormData(overrides: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const base: Record<string, string> = {
    userId: "11111111-1111-4111-8111-111111111111",
    daily_tokens: "20000",
    monthly_tokens: "200000",
    daily_runs: "50",
    max_output_tokens: "320",
    is_active: "true",
    reason: "Penyesuaian kuota",
    ...overrides,
  };
  for (const [k, v] of Object.entries(base)) {
    fd.set(k, v);
  }
  return fd;
}

describe("admin limits form parsing and isolation", () => {
  it("accepts valid integer strings and trims reason", () => {
    const parsed = parseAdminLimitsFormData(
      makeFormData({
        daily_tokens: " 5000 ",
        reason: "  Uji coba  ",
        is_active: "false",
      }),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.daily_tokens).toBe(5000);
      expect(parsed.data.is_active).toBe(false);
      expect(parsed.data.reason).toBe("Uji coba");
    }
  });

  it("rejects out-of-range, negative, decimal, empty values, long reason, and bad UUID", () => {
    expect(parseAdminLimitsFormData(makeFormData({ max_output_tokens: "8" })).ok).toBe(false);
    expect(parseAdminLimitsFormData(makeFormData({ max_output_tokens: "5000" })).ok).toBe(false);
    expect(parseAdminLimitsFormData(makeFormData({ daily_tokens: "-1" })).ok).toBe(false);
    expect(parseAdminLimitsFormData(makeFormData({ daily_tokens: "100.5" })).ok).toBe(false);
    expect(parseAdminLimitsFormData(makeFormData({ daily_runs: "" })).ok).toBe(false);
    expect(parseAdminLimitsFormData(makeFormData({ reason: "a".repeat(301) })).ok).toBe(false);
    expect(parseAdminLimitsFormData(makeFormData({ userId: "not-a-uuid" })).ok).toBe(false);
  });

  it("detects no-op limit updates accurately", () => {
    const base = {
      daily_tokens: 20000,
      monthly_tokens: 200000,
      daily_runs: 50,
      max_output_tokens: 320,
      is_active: true,
    };
    expect(isLimitValuesEqual(base, { ...base })).toBe(true);
    expect(isLimitValuesEqual(base, { ...base, daily_runs: 10 })).toBe(false);
    expect(isLimitValuesEqual(base, { ...base, is_active: false })).toBe(false);
  });

  it("never references workspace or business tables in admin service", () => {
    const source = readFileSync(
      path.join(process.cwd(), "lib/db/services/admin.ts"),
      "utf8",
    );
    const forbidden = [
      "workspaces",
      "workspace_id",
      "products",
      "sales_rows",
      "income_rows",
      "datasets",
      "canvases",
      "canvas_widgets",
      "canvas_components",
      "canvas_links",
      "threads",
      "pending_actions",
      "approval_decisions",
      "drafts",
      "audit_logs",
      "agent_runs",
      "tool_traces",
      "user_answers",
      "file_mappings",
    ];
    for (const token of forbidden) {
      expect(source).not.toContain(token);
    }
    expect(typeof getAdminOverview).toBe("function");
  });
});
