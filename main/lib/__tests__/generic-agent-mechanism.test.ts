import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { HumanMessage, ToolMessage } from "@langchain/core/messages";
import { describe, expect, it } from "vitest";
import { RunBudget } from "@/lib/agent/budget";
import { AgentState } from "@/lib/agent/state";
import { TOOL_ALLOWLIST } from "@/lib/agent/tools";
import { resolveBoundWidget, type BoundDataset } from "@/lib/ai-ui/binding-resolver";
import { sanitizeFields } from "@/lib/observability/log";

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.endsWith(".ts") || entry.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

describe("generic agent mechanism invariants (V-08, V-10, V-13, V-14, V-17, V-18, V-20, V-21, V-22)", () => {
  it("V-08: binds widgets directly to raw and derived datasets without SUMBER_VALID", () => {
    const rawDataset: BoundDataset = {
      id: "ds_raw_1",
      name: "orders_raw",
      kind: "raw",
      version: 1,
      columns: [
        { name: "order_id", type: "string", role: "identifier", stats: { nullCount: 0, distinctCount: 2, sample: ["O-1"] }, confidence: 0.9 },
        { name: "net_amount", type: "number", role: "measure", unit: "IDR", stats: { nullCount: 0, distinctCount: 2, min: 100, max: 200, sample: [100] }, confidence: 0.9 },
      ],
      rows: [
        { order_id: "O-1", net_amount: 100000 },
        { order_id: "O-2", net_amount: 200000 },
      ],
    };

    const map = new Map<string, BoundDataset>([[rawDataset.id, rawDataset]]);
    const tableRes = resolveBoundWidget(
      {
        id: "w_tbl",
        componentType: "table",
        title: "Raw Table",
        datasetId: rawDataset.id,
        datasetVersion: 1,
        mapping: { columns: ["order_id", "net_amount"] },
        props: {},
        inputValue: null,
      },
      map,
    );
    expect(tableRes.status).toBe("ready");
    expect((tableRes.data as { baris: unknown[] }).baris).toHaveLength(2);

    const cardRes = resolveBoundWidget(
      {
        id: "w_card",
        componentType: "metric_card",
        title: "Total",
        datasetId: rawDataset.id,
        datasetVersion: 1,
        mapping: { value: "net_amount", label: "Net Amount" },
        props: {},
        inputValue: null,
      },
      map,
    );
    expect(cardRes.status).toBe("ready");
    expect((cardRes.data as { nilai: number }).nilai).toBe(100000);

    const catalogSrc = readFileSync(path.join(process.cwd(), "lib/ai-ui/catalog.ts"), "utf8");
    const toolsDir = path.join(process.cwd(), "lib/agent/tools");
    const toolsSrc = collectTsFiles(toolsDir)
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    expect(catalogSrc).not.toContain("SUMBER_VALID");
    expect(toolsSrc).not.toContain("SUMBER_VALID");
  });

  it("V-10 / V-14 / V-22: enforces RunBudget limits for LLM calls, tool calls, duplicates, and repeated errors", () => {
    const budget = new RunBudget({
      maxLlmCalls: 2,
      maxToolCalls: 3,
      maxDuplicateToolCalls: 1,
      maxSameErrorRetries: 1,
    });

    budget.consumeLlmCall();
    budget.consumeLlmCall();
    const llmStop = budget.checkBeforeLlm();
    expect(llmStop.allowed).toBe(false);
    if (!llmStop.allowed) expect(llmStop.code).toBe("STEP_LIMIT");

    budget.consumeToolCall("run_query", { source: "a" });
    budget.consumeToolCall("run_query", { source: "a" });
    const dupStop = budget.checkBeforeTool("run_query", { source: "a" });
    expect(dupStop.allowed).toBe(false);
    if (!dupStop.allowed) expect(dupStop.code).toBe("DUPLICATE_TOOL_CALL");

    budget.consumeToolCall("profile_dataset", { dataset_id: "b" });
    const toolCap = budget.checkBeforeTool("list_datasets", {});
    expect(toolCap.allowed).toBe(false);
    if (!toolCap.allowed) expect(toolCap.code).toBe("STEP_LIMIT");

    const e1 = budget.recordToolError("run_query", "COLUMN_NOT_FOUND");
    expect(e1.shouldStop).toBe(false);
    const e2 = budget.recordToolError("run_query", "COLUMN_NOT_FOUND");
    expect(e2.shouldStop).toBe(true);
  });

  it("V-13: caps history at 32 and summarizes large tool results as JSON", () => {
    const reducer = (
      AgentState.spec.messages as unknown as {
        operator: (l: unknown[], r: unknown[]) => unknown[];
      }
    ).operator;
    const hugeContent = JSON.stringify({
      dataset_id: "source",
      rows: Array(2000).fill("test"),
    });
    const history = Array.from({ length: 50 }, (_, i) =>
      i % 2 === 0
        ? new HumanMessage(`msg-${i}`)
        : new ToolMessage({
            tool_call_id: `tc-${i}`,
            name: "run_query",
            content: hugeContent,
          }),
    );
    const reduced = reducer([], history) as Array<{ content: string }>;
    expect(reduced.length).toBe(32);
    for (const msg of reduced) {
      expect(String(msg.content).length).toBeLessThanOrEqual(6000);
      if (msg.content.startsWith("{"))
        expect(JSON.parse(msg.content).dataset_id).toBe("source");
    }
  });

  it("V-17: redacts secrets, PII, and raw row payloads in structured server logs", () => {
    const sanitized = sanitizeFields({
      apiKey: "sk-secret",
      token: "tok-123",
      email: "user@example.com",
      phone: "08123456789",
      rows: [{ secret: 1 }],
      data: { large: true },
      duration_ms: 42,
      tool: "run_query",
    });
    expect(sanitized.apiKey).toBe("[redacted]");
    expect(sanitized.token).toBe("[redacted]");
    expect(sanitized.email).toBe("[redacted]");
    expect(sanitized.phone).toBe("[redacted]");
    expect(sanitized.rows).toBe("[redacted]");
    expect(sanitized.data).toBe("[redacted]");
    expect(sanitized.duration_ms).toBe(42);
    expect(sanitized.tool).toBe("run_query");
  });

  it("V-18: removes tool_started and tool_finished from client SSE contract and stream route", () => {
    const traceSrc = readFileSync(path.join(process.cwd(), "lib/agent/trace.ts"), "utf8");
    const streamSrc = readFileSync(path.join(process.cwd(), "app/api/agent/stream/route.ts"), "utf8");
    const graphSrc = readFileSync(path.join(process.cwd(), "lib/agent/graph.ts"), "utf8");

    expect(traceSrc).not.toContain('"tool_started"');
    expect(traceSrc).not.toContain('"tool_finished"');
    expect(streamSrc).not.toContain('"tool_started"');
    expect(streamSrc).not.toContain('"tool_finished"');
    expect(graphSrc).not.toContain('"tool_started"');
    expect(graphSrc).not.toContain('"tool_finished"');

    expect(traceSrc).toContain('"phase"');
    expect(traceSrc).toContain('"plan_updated"');
    expect(traceSrc).toContain('"message_delta"');
    expect(traceSrc).toContain('"decision_required"');
    expect(traceSrc).toContain('"partial"');
  });

  it("V-20: removes muat_data_demo tool and seed_demo workspace route action", () => {
    expect(TOOL_ALLOWLIST.has("muat_data_demo")).toBe(false);
    const workspaceRoute = readFileSync(
      path.join(process.cwd(), "app/api/workspace/route.ts"),
      "utf8",
    );
    expect(workspaceRoute).not.toContain("seed_demo");
    expect(workspaceRoute).not.toContain("seedDemoAction");
  });

  it("V-21: passes Lampiran A domain-agnostic static audit across new modules", () => {
    const forbidden =
      /\bhpp\b|hppKosong|estimasi_laba|cocokkan_income|rekonsiliasi|strategi_harga|ringkasan_eksekutif|SUMBER_VALID|muat_data_demo/i;
    const dirs = ["lib/data", "lib/observability", "lib/replay", "lib/agent"];
    const offenders: string[] = [];

    for (const dir of dirs) {
      for (const file of collectTsFiles(path.join(process.cwd(), dir))) {
        const content = readFileSync(file, "utf8");
        const match = forbidden.exec(content);
        if (match) {
          offenders.push(`${path.relative(process.cwd(), file)}: ${match[0]}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
