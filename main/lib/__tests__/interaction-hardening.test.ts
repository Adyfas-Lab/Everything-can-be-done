import { describe, expect, it } from "vitest";
import { AppApiError } from "@/lib/api-error";
import { validateComponentConfigProps } from "@/lib/ai-ui/schemas";
import {
  fitCanvas,
  getCamera,
  setCamera,
  subscribeCamera,
  zoomBy,
} from "@/lib/ai-ui/camera-store";
import {
  DEFAULT_MAX_LLM_CALLS,
  DEFAULT_RUN_BUDGET,
  RunBudget,
  getEnvMaxLlmCalls,
} from "@/lib/agent/budget";
import { buildSnapshotPromptContext, type RunSnapshot } from "@/lib/agent/snapshot";
import { inspectCanvasTool } from "@/lib/agent/tools/canvas";
import {
  toStructuredToolError,
  validateWidgetProps,
} from "@/lib/agent/tools/shared";
import { runWithTraceContext } from "@/lib/agent/trace";
import { buildWorkspaceSnapshot } from "@/lib/db/services/workspace";
import { seedDemoWorkspace } from "@/lib/analysis";

function createSnapshot(overrides?: Partial<RunSnapshot>): RunSnapshot {
  return {
    workspaceId: "ws-1",
    threadId: "thread-1",
    datasets: new Map(),
    datasetRowsCache: new Map(),
    recipes: new Map(),
    canvases: new Map([
      ["canvas-1", { id: "canvas-1", name: "Utama", description: null, position: 0 }],
    ]),
    components: new Map([
      [
        "input-1",
        {
          id: "input-1",
          canvasId: "canvas-1",
          componentType: "input_field",
          title: "Nominal",
          datasetId: null,
          datasetVersion: null,
          mapping: {},
          props: { input_type: "number", required: true },
          inputValue: 125000,
          position: 0,
          size: "setengah",
        },
      ],
      [
        "table-1",
        {
          id: "table-1",
          canvasId: "canvas-1",
          componentType: "table",
          title: "Record",
          datasetId: null,
          datasetVersion: null,
          mapping: {},
          props: {},
          inputValue: null,
          position: 1,
          size: "penuh",
        },
      ],
    ]),
    links: new Map([
      [
        "link-1",
        {
          id: "link-1",
          sourceComponentId: "input-1",
          sourcePort: "value",
          targetComponentId: "table-1",
          targetPort: "column:nominal",
          relationKind: "record_field",
          config: { target_column: "nominal" },
        },
      ],
    ]),
    forms: new Map([
      [
        "form-1",
        {
          id: "form-1",
          canvasId: "canvas-1",
          title: "Catat Nominal",
          description: null,
          submitLabel: "Simpan",
          inputs: [{ componentId: "input-1", position: 0 }],
        },
      ],
    ]),
    recentMessages: [],
    approvedTargets: new Set(),
    queryCache: new Map(),
    hydrateCount: 1,
    hydrateMs: 1,
    ...overrides,
  };
}

describe("B1 strict component props validation", () => {
  it("returns structured field, suggestions, and issues for invalid props", () => {
    const enumResult = validateComponentConfigProps("metric_card", {
      unit: "dollar",
    });
    expect(enumResult.ok).toBe(false);
    if (!enumResult.ok) {
      expect(enumResult.field).toBe("unit");
      expect(enumResult.suggestions?.some((s) => s.includes("rupiah"))).toBe(true);
      expect(enumResult.issues.length).toBeGreaterThan(0);
    }

    const unknownKey = validateComponentConfigProps("table", { rows: [] });
    expect(unknownKey.ok).toBe(false);
    if (!unknownKey.ok) {
      expect(unknownKey.field).toBe("rows");
      expect(unknownKey.suggestions?.some((s) => s.includes("hapus field"))).toBe(
        true,
      );
    }
  });

  it("rejects unknown widget types and invalid per-type props via tool helper", () => {
    const unknownType = validateWidgetProps("unknown_widget", {});
    expect(unknownType?.code).toBe("INVALID_TYPE");
    expect(unknownType?.field).toBe("type");

    const badInput = validateWidgetProps("input_field", {
      input_type: "number",
      bogus: true,
    });
    expect(badInput?.code).toBe("VALIDATION_ERROR");
    expect(badInput?.field).toBe("bogus");

    expect(validateWidgetProps("metric_card", { unit: "rupiah" })).toBeNull();
    expect(validateWidgetProps("input_field", { input_type: "number" })).toBeNull();
  });

  it("maps AppApiError codes, fields, suggestions, and details for tool results", () => {
    const formErr = toStructuredToolError(
      new AppApiError("FORM_NOT_FOUND", "Form not found.", 404),
    );
    expect(formErr.code).toBe("FORM_NOT_FOUND");

    const validation = toStructuredToolError(
      new AppApiError("VALIDATION_ERROR", "Props tidak valid.", 400, {
        field: "unit",
        suggestions: ["gunakan salah satu: rupiah, persen, angka"],
        issues: [{ field: "unit", path: "unit", message: "invalid" }],
      }),
    );
    expect(validation).toMatchObject({
      ok: false,
      code: "VALIDATION_ERROR",
      field: "unit",
      suggestions: ["gunakan salah satu: rupiah, persen, angka"],
    });
    expect(validation.details).toBeDefined();

    const unknown = toStructuredToolError(new Error("boom"));
    expect(unknown.code).toBe("INTERNAL_ERROR");
  });
});

describe("B2 env-configurable LLM budget", () => {
  it("defaults to 8 and clamps env overrides to 6-8", () => {
    expect(DEFAULT_MAX_LLM_CALLS).toBe(8);
    expect(DEFAULT_RUN_BUDGET.maxLlmCalls).toBe(8);
    expect(getEnvMaxLlmCalls({})).toBe(8);
    expect(getEnvMaxLlmCalls({ AGENT_MAX_LLM_CALLS: "12" })).toBe(8);
    expect(getEnvMaxLlmCalls({ AGENT_MAX_LLM_CALLS: "2" })).toBe(6);
    expect(getEnvMaxLlmCalls({ AGENT_MAX_LLM_CALLS: "7" })).toBe(7);
    expect(getEnvMaxLlmCalls({ AGENT_MAX_LLM_CALLS: "abc" })).toBe(8);
  });

  it("honors env override while explicit constructor config always wins", () => {
    const prev = process.env.AGENT_MAX_LLM_CALLS;
    try {
      delete process.env.AGENT_MAX_LLM_CALLS;
      expect(new RunBudget().config.maxLlmCalls).toBe(8);
      process.env.AGENT_MAX_LLM_CALLS = "7";
      expect(new RunBudget().config.maxLlmCalls).toBe(7);
      expect(new RunBudget({ maxLlmCalls: 3 }).config.maxLlmCalls).toBe(3);
    } finally {
      if (prev === undefined) delete process.env.AGENT_MAX_LLM_CALLS;
      else process.env.AGENT_MAX_LLM_CALLS = prev;
    }
  });
});

describe("B3 snapshot forms, prompt, and inspect_canvas", () => {
  it("includes forms and bindings in prompt context without input values", () => {
    const ctx = buildSnapshotPromptContext(createSnapshot());
    expect(ctx).toContain("- Forms:");
    expect(ctx).toContain("form-1");
    expect(ctx).toContain('title="Catat Nominal"');
    expect(ctx).toContain("input-1");
    expect(ctx).toContain("table-1");
    expect(ctx).toContain("record_field");
    expect(ctx).not.toContain("125000");
  });

  it("inspect_canvas serves forms, inputs, bindings, and widget props from snapshot", async () => {
    const snapshot = createSnapshot();
    const raw = await runWithTraceContext(
      { workspaceId: "ws-1", threadId: "thread-1", snapshot },
      async () => inspectCanvasTool.invoke({}),
    );
    const parsed = JSON.parse(String(raw)) as {
      ok: boolean;
      forms: Array<{
        id: string;
        field_widget_ids: string[];
        bindings: Array<{ target_column: string; relation_kind: string }>;
      }>;
      widgets: Array<{ id: string; props: Record<string, unknown> }>;
    };
    expect(parsed.ok).toBe(true);
    expect(parsed.forms).toHaveLength(1);
    expect(parsed.forms[0].id).toBe("form-1");
    expect(parsed.forms[0].field_widget_ids).toEqual(["input-1"]);
    expect(parsed.forms[0].bindings[0]).toMatchObject({
      target_column: "nominal",
      relation_kind: "record_field",
    });
    const inputWidget = parsed.widgets.find((w) => w.id === "input-1");
    expect(inputWidget?.props).toMatchObject({ input_type: "number", required: true });
  });
});

describe("C1 workspace snapshot forms DTO", () => {
  it("hydrates canvasForms into snapshot forms with ordered inputs", () => {
    const ws = seedDemoWorkspace("ws_forms_test");
    const now = "2026-12-27T00:00:00.000Z";
    ws.canvases = [
      {
        id: "f1",
        nama: "Utama",
        deskripsi: null,
        urutan: 0,
        createdAt: now,
        updatedAt: now,
      },
    ];
    ws.canvasComponents = [];
    ws.canvasLinks = [];
    ws.canvasForms = [
      {
        id: "form-dto-1",
        canvasId: "f1",
        title: "Catat Transaksi",
        description: "Isi data",
        submitLabel: "Simpan",
        inputs: [
          { inputComponentId: "in-b", position: 1 },
          { inputComponentId: "in-a", position: 0 },
        ],
        createdAt: now,
        updatedAt: now,
      },
    ];

    const snapshot = buildWorkspaceSnapshot(ws);
    expect(snapshot.forms).toEqual([
      {
        id: "form-dto-1",
        canvas_id: "f1",
        title: "Catat Transaksi",
        description: "Isi data",
        submit_label: "Simpan",
        inputs: [
          { input_component_id: "in-a", position: 0 },
          { input_component_id: "in-b", position: 1 },
        ],
        created_at: now,
        updated_at: now,
      },
    ]);
  });
});

describe("A1 canvas camera store", () => {
  it("updates subscribers, clamps zoom, and resets on fitCanvas", () => {
    fitCanvas();
    let notifications = 0;
    const unsubscribe = subscribeCamera(() => {
      notifications += 1;
    });
    try {
      setCamera({ scale: 1.2, tx: 10, ty: -5 });
      expect(getCamera()).toEqual({ scale: 1.2, tx: 10, ty: -5 });
      expect(notifications).toBe(1);

      zoomBy(1);
      expect(getCamera().scale).toBe(1.6);
      zoomBy(-5);
      expect(getCamera().scale).toBe(0.5);

      const beforeNoop = notifications;
      setCamera({ tx: 10, ty: -5 });
      expect(notifications).toBe(beforeNoop);

      fitCanvas();
      expect(getCamera()).toEqual({ scale: 1, tx: 0, ty: 0 });
    } finally {
      unsubscribe();
      fitCanvas();
    }
  });
});
