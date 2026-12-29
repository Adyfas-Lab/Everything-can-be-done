import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPgPoolConfig } from "@/lib/agent/checkpointer";
import {
  DecisionResumeSchema,
  ResumePayloadSchema,
  normalizeResumePayload,
} from "@/lib/agent/resume";
import {
  AGENT_TOOLS,
  APPROVAL_GATED_TOOLS,
  READ_ONLY_TOOLS,
  TOOL_ALLOWLIST,
  validateToolCall,
} from "@/lib/agent/tools";
import type { RunSnapshot } from "@/lib/agent/snapshot";

const EXPECTED_TOOLS = [
  "list_datasets",
  "profile_dataset",
  "sample_rows",
  "distinct_values",
  "create_dataset",
  "run_query",
  "list_recipes",
  "save_recipe",
  "use_recipe",
  "update_data_dictionary",
  "copy_dataset_snapshot",
  "list_canvases",
  "create_canvas",
  "delete_canvas",
  "create_widget",
  "update_widget",
  "delete_widget",
  "move_widget",
  "link_canvases",
  "unlink_canvases",
  "update_plan",
  "request_decision",
  "build_scorecard",
  "analyze_variance",
  "forecast_trend",
  "inspect_canvas",
  "configure_record_flow",
  "import_tabular_file",
];

function createEmptySnapshot(): RunSnapshot {
  return {
    workspaceId: "ws1",
    threadId: "th1",
    datasets: new Map([
      [
        "d1",
        {
          id: "d1",
          workspaceId: "ws1",
          threadId: "th1",
          name: "orders",
          kind: "raw",
          version: 1,
          columns: [],
          rowCount: 0,
          provenance: {},
          createdByRole: "user",
          createdAt: new Date().toISOString(),
        },
      ],
    ]),
    datasetRowsCache: new Map(),
    recipes: new Map(),
    canvases: new Map([
      ["c1", { id: "c1", name: "Main", description: null, position: 0 }],
    ]),
    components: new Map([
      [
        "w1",
        {
          id: "w1",
          canvasId: "c1",
          componentType: "table",
          title: "Table",
          datasetId: "d1",
          datasetVersion: 1,
          mapping: {},
          props: {},
          inputValue: null,
          position: 0,
          size: "penuh",
        },
      ],
    ]),
    links: new Map(),
    forms: new Map(),
    recentMessages: [],
    approvedTargets: new Set(),
    queryCache: new Map(),
    hydrateCount: 1,
    hydrateMs: 1,
  };
}

describe("generic agent tools and resume contract", () => {
  it("registers the exact 28 generic English tools without legacy domain or demo tools", () => {
    expect(AGENT_TOOLS).toHaveLength(28);
    expect([...TOOL_ALLOWLIST].sort()).toEqual([...EXPECTED_TOOLS].sort());
    expect(TOOL_ALLOWLIST.has("muat_data_demo")).toBe(false);
    expect(TOOL_ALLOWLIST.has("simpan_hpp")).toBe(false);
    expect(TOOL_ALLOWLIST.has("hitung_estimasi_laba")).toBe(false);
    expect(TOOL_ALLOWLIST.has("cocokkan_income")).toBe(false);
    expect(TOOL_ALLOWLIST.has("verifikasi_hasil")).toBe(false);
    expect(READ_ONLY_TOOLS.has("list_datasets")).toBe(true);
    expect(READ_ONLY_TOOLS.has("profile_dataset")).toBe(true);
    expect(APPROVAL_GATED_TOOLS.has("delete_canvas")).toBe(true);
  });

  it("enforces reference existence and approval invariants only (no domain guards)", () => {
    const snap = createEmptySnapshot();

    expect(validateToolCall("profile_dataset", { dataset_id: "d1" }, snap)).toBeNull();
    expect(validateToolCall("profile_dataset", { dataset_id: "missing" }, snap)?.code).toBe(
      "DATASET_NOT_FOUND",
    );
    expect(validateToolCall("create_widget", { canvas_id: "c1" }, snap)).toBeNull();
    expect(validateToolCall("create_widget", { canvas_id: "other" }, snap)?.code).toBe("NOT_FOUND");
    expect(validateToolCall("delete_canvas", { canvas_id: "c1" }, snap)?.code).toBe(
      "APPROVAL_REQUIRED",
    );

    snap.approvedTargets.add("delete_canvas:c1");
    expect(validateToolCall("delete_canvas", { canvas_id: "c1" }, snap)).toBeNull();
    expect(validateToolCall("unknown_tool", {}, snap)?.code).toBe("NOT_FOUND");
  });

  it("normalizes decision, question, and approval resume payloads", () => {
    const d = DecisionResumeSchema.parse({
      kind: "decision",
      decision_id: "dec_123",
      answer: { A: 50000 },
      approved: true,
    });
    expect(normalizeResumePayload(d, [{ decision_id: "dec_123" }])).toEqual({
      answer: { A: 50000 },
      approved: true,
      note: undefined,
    });

    const q = ResumePayloadSchema.parse({
      kind: "question",
      question_id: "dec_q1",
      answer: 45000,
    });
    expect(normalizeResumePayload(q, [{ decision_id: "dec_q1" }])).toEqual({
      answer: 45000,
    });

    const a = ResumePayloadSchema.parse({
      kind: "approval",
      decision: "approve",
      note: "Confirmed",
    });
    expect(normalizeResumePayload(a, [{ kind: "approval" }])).toEqual({
      decision: "approve",
      approved: true,
      note: "Confirmed",
    });
  });

  it("rejects resume when thread has no pending interrupt or mismatched decision_id", () => {
    const d = DecisionResumeSchema.parse({
      kind: "decision",
      decision_id: "dec_1",
      answer: "yes",
    });
    expect(() => normalizeResumePayload(d, [])).toThrowError(
      expect.objectContaining({ code: "THREAD_NOT_INTERRUPTED", status: 409 }),
    );
    expect(() =>
      normalizeResumePayload(d, [{ decision_id: "dec_2" }]),
    ).toThrowError(
      expect.objectContaining({ code: "ACTION_ALREADY_DECIDED", status: 409 }),
    );
  });

  it("removes MemorySaver and uses PostgresSaver checkpointer in graph runtime", () => {
    const graphSource = readFileSync(path.join(process.cwd(), "lib/agent/graph.ts"), "utf8");
    expect(graphSource).not.toContain("MemorySaver");
    expect(graphSource).toContain("getCheckpointer");
  });

  it("configures pg Pool SSL safely for Supabase pooler and local URLs", () => {
    const supa = buildPgPoolConfig(
      "postgresql://postgres.ref:pwd@aws-1-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require",
    );
    expect(supa.connectionString).not.toContain("sslmode=");
    expect(supa.ssl).toEqual({ rejectUnauthorized: false });

    const verified = buildPgPoolConfig(
      "postgresql://postgres:pwd@example.com:5432/postgres?sslmode=verify-full",
    );
    expect(verified.connectionString).not.toContain("sslmode=");
    expect(verified.ssl).toEqual({ rejectUnauthorized: true });

    const disabled = buildPgPoolConfig(
      "postgresql://postgres:pwd@example.com:5432/postgres?sslmode=disable",
    );
    expect(disabled.ssl).toBeUndefined();

    const local = buildPgPoolConfig("postgresql://postgres:pwd@localhost:5432/postgres");
    expect(local.ssl).toBeUndefined();
  });
});
