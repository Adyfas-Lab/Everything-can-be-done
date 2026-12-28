import { describe, it, expect } from "vitest";
import {
  toolKnowledge,
  widgetKnowledge,
  capabilityPrompt,
} from "@/lib/agent/knowledge";
import { AGENT_TOOLS } from "@/lib/agent/tools";
import { COMPONENT_CATALOG } from "@/lib/ai-ui/catalog";
import { availableFollowup } from "@/lib/db/repositories/runs";
import { refreshOrder, calculate } from "@/lib/db/services/refresh";
import { publicText, safeFailure } from "@/lib/tool-presentation";
import { apiErrorToResponse, schemaNotice } from "@/lib/api-error";
import { toStructuredToolError } from "@/lib/agent/tools/shared";

describe("Issue 22", () => {
  it("covers every runtime capability", () => {
    const prompt = capabilityPrompt();
    expect(toolKnowledge.map((t) => t.name)).toEqual(
      AGENT_TOOLS.map((t) => t.name),
    );
    for (const t of toolKnowledge) {
      expect(t.label, t.name).toBeTruthy();
      expect(t.description).toBeTruthy();
      expect(t.example, t.name).toContain("→");
      expect(prompt).toContain(t.name);
      expect(publicText(t.name)).toBe(t.label);
    }
    expect(widgetKnowledge.map((w) => w.type)).toEqual(
      Object.keys(COMPONENT_CATALOG),
    );
    for (const w of widgetKnowledge) {
      expect(w.label).toBeTruthy();
      expect(w.example, w.type).toBeTruthy();
      expect(w.description).toBeTruthy();
      expect(w.binding).toBeTruthy();
      expect(w.defaultLayout.desktop).toBeDefined();
      expect(prompt).toContain(w.type);
    }
  });
  it("filters split output and legacy names", () => {
    expect(publicText(["run_qu", "ery dan analysis_data"].join(""))).toBe(
      "Mengolah data dan Analisis data",
    );
    expect(publicText("Failed query: select * from canvas_form_inputs")).toBe(
      safeFailure,
    );
    expect(publicText("Penjualan meningkat 12%")).toBe(
      "Penjualan meningkat 12%",
    );
  });
  it("never returns driver messages", async () => {
    const cause = Object.assign(new Error("secret relation"), {
      code: "42P01",
    });
    const e = new Error("Failed query: select amount from foo", { cause });
    expect((await apiErrorToResponse(e).json()).error).toBe(schemaNotice);
    expect(toStructuredToolError(e).message).not.toContain("select");
  });
  it("orders a diamond once and quarantines a cycle", () => {
    expect(
      refreshOrder(
        ["a"],
        [
          { id: "d", parents: ["c", "b"] },
          { id: "b", parents: ["a"] },
          { id: "c", parents: ["a"] },
          { id: "e", parents: ["a", "f"] },
          { id: "f", parents: ["e"] },
          { id: "unrelated", parents: [] },
        ],
      ),
    ).toEqual({ order: ["b", "c", "d"], blocked: ["e", "f"] });
  });
  it("replays deterministic analyses", () => {
    const rows = [{ label: "Sales", actual: 12, target: 10 }];
    const bundles = {
      sales: { id: "sales", name: "Sales", rows, columns: [] },
    };
    const data = calculate(
      {
        analysisTool: "build_scorecard",
        parameters: {
          metric_column: "label",
          actual_column: "actual",
          target_column: "target",
          on_track_threshold_pct: 95,
          watch_threshold_pct: 80,
        },
      },
      bundles,
    );
    expect(Number(data[0].variance)).toBe(2);
    expect(() => calculate({}, bundles)).toThrow();
  });
  it("only offers an unresolved partial or failed run", () => {
    const row = { id: "run", status: "partial", metrics: {} };
    expect(availableFollowup(row)?.action).toBe("continue");
    expect(availableFollowup({ ...row, status: "failed" })?.action).toBe(
      "retry",
    );
    for (const status of [
      "completed",
      "running",
      "interrupted",
      "quota_exceeded",
    ])
      expect(availableFollowup({ ...row, status })).toBeNull();
    for (const resolution of ["continue", "retry", "dismiss"])
      expect(availableFollowup({ ...row, metrics: { resolution } })).toBeNull();
  });
});
