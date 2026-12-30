import { it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AgentStatusIndicator } from "@/components/system/AgentStatusIndicator";
import { AIMessageChunk, HumanMessage } from "@langchain/core/messages";
import { Command, MemorySaver } from "@langchain/langgraph";
import { reviewSelection } from "../selection";
import { getAgentGraph, getThreadPendingInterrupts } from "../graph";
import { normalizeResumePayload } from "../resume";
import { runWithTraceContext } from "../trace";
import { TOOLS_BY_NAME } from "../tools";
import type { RunSnapshot } from "../snapshot";

const calls = vi.hoisted(
  () => [] as { name: string; args: Record<string, unknown> }[],
);
vi.mock("../checkpointer", () => ({
  getCheckpointer: () => new MemorySaver(),
}));
vi.mock("@/lib/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/db/repositories/answers", () => ({
  saveAnswerOnce: async () => ({ existed: false }),
}));
vi.mock("@/lib/db/repositories/runs", () => ({
  addRunUsageTokens: async () => {},
}));
vi.mock("@/lib/db/repositories/traces", () => ({
  insertRunningTrace: async () => {},
  finishTrace: async () => {},
}));
vi.mock("../model", () => ({
  SYSTEM_PROMPT: "test",
  hasLlmCredentials: () => true,
  createAgentModel: () => ({
    async *stream() {
      const call = calls.shift();
      yield new AIMessageChunk({
        content: call ? "" : "Selesai",
        tool_calls: call
          ? [{ ...call, id: crypto.randomUUID(), type: "tool_call" }]
          : [],
      });
    },
  }),
}));

const a = crypto.randomUUID(),
  b = crypto.randomUUID(),
  x = crypto.randomUUID(),
  y = crypto.randomUUID(),
  z = crypto.randomUUID();
function fixture(): RunSnapshot {
  return {
    workspaceId: "w",
    threadId: crypto.randomUUID(),
    canvases: new Map([
      [a, { id: a, name: "Menu", position: 0, description: null }],
      [b, { id: b, name: "Analisis", position: 1, description: null }],
    ]),
    components: new Map(
      [x, y, z].map((id) => [
        id,
        {
          id,
          componentType: "table",
          datasetId: null,
          datasetVersion: null,
          mapping: {},
          props: {},
          inputValue: null,
          position: 0,
          size: "penuh",
          canvasId: id === z ? b : a,
          title: id === y ? "Harga" : "Nilai",
        },
      ]),
    ),
    datasets: new Map(),
    recipes: new Map(),
    links: new Map(),
    forms: new Map(),
    recentMessages: [],
    approvedTargets: new Set(),
    datasetRowsCache: new Map(),
    queryCache: new Map(),
    hydrateCount: 1,
    hydrateMs: 0,
  };
}
const update = {
  name: "update_widget",
  args: { widget_id: x, title: "Harga Pokok" },
};
it("checks all targets before writes, including the indirect delete and cross-frame connections", () => {
  const s = fixture();
  const check = (
    selected: string[],
    name: string,
    args: Record<string, unknown>,
  ) => reviewSelection([{ name, args }], s, { selected, created: [] }, "u");
  expect(check([y], "update_widget", update.args)).toHaveProperty("blocked");
  expect(check([a], "delete_widget", { widget_id: x })).toHaveProperty("scope");
  expect(
    check([x], "request_decision", {
      kind: "approval",
      target: "delete_canvas:" + a,
    }),
  ).toHaveProperty("blocked");
  expect(
    check([a], "request_decision", {
      kind: "approval",
      target: "delete_canvas:" + a,
    }),
  ).toBeNull();
  const link = { source_widget_id: x, target_widget_id: z };
  expect(check([x], "link_canvases", link)).toHaveProperty("blocked");
  expect(check([x, b], "link_canvases", link)).toHaveProperty("scope");
  expect(check([], "update_widget", update.args)).toHaveProperty("scope");
  expect(check([x], "create_canvas", { name: "Baru" })).toHaveProperty("scope");
  s.links.set("l", {
    id: "l",
    sourceComponentId: x,
    targetComponentId: y,
    sourcePort: "a",
    targetPort: "b",
    relationKind: "record_field",
  });
  expect(
    check([x, b], "move_widget", { widget_id: x, target_canvas_id: b }),
  ).toHaveProperty("blocked");
  expect(
    check([a, b], "move_widget", { widget_id: x, target_canvas_id: b }),
  ).toHaveProperty("scope");
});
it.each(["approve", "reject", "stale", "conflict", "delete", "cancelDelete"])(
  "enforces graph review on %s",
  async (mode) => {
    const s = fixture();
    const graph = getAgentGraph();
    const config = { configurable: { thread_id: s.threadId } };
    const run = <T>(fn: () => Promise<T>) =>
      runWithTraceContext(
        {
          snapshot: s,
          workspaceId: s.workspaceId,
          userId: "u",
          threadId: s.threadId,
        },
        fn,
      );
    const deleting = mode === "delete" || mode === "cancelDelete";
    const invoke = vi
      .spyOn(
        TOOLS_BY_NAME.get(deleting ? "delete_widget" : "update_widget")!,
        "invoke",
      )
      .mockResolvedValue('{"ok":true}');
    try {
      calls.push(
        deleting ? { name: "delete_widget", args: { widget_id: x } } : update,
      );
      await run(() =>
        graph.invoke(
          {
            messages: [
              new HumanMessage(deleting ? "Hapus komponen" : "Ubah judul"),
            ],
            targetScope: {
              selected: [mode === "conflict" ? y : x],
              created: [],
            },
          },
          config,
        ),
      );
      expect(invoke).not.toHaveBeenCalled();
      const pending = await getThreadPendingInterrupts(s.threadId);
      if (mode === "conflict") {
        expect(pending).toHaveLength(0);
        return;
      }
      expect(pending[0]).toMatchObject({
        kind: "approval",
        reason: expect.stringContaining(
          deleting ? "Hapus komponen" : "Harga Pokok",
        ),
      });
      if (mode === "stale") s.components.get(x)!.title = "Berubah";
      const resume = normalizeResumePayload(
        {
          kind: "approval",
          decision_id: (pending[0] as { decision_id: string }).decision_id,
          decision:
            mode === "reject" || mode === "cancelDelete" ? "tolak" : "setuju",
        },
        pending,
      );
      await run(() => graph.invoke(new Command({ resume }), config));
      expect(invoke).toHaveBeenCalledTimes(
        mode === "approve" || mode === "delete" ? 1 : 0,
      );
      expect(await getThreadPendingInterrupts(s.threadId)).toHaveLength(0);
    } finally {
      invoke.mockRestore();
    }
  },
);
it.each(["thinking", "working"] as const)(
  "renders the sent selection during %s",
  (state) => {
    const markup = renderToStaticMarkup(
      createElement(AgentStatusIndicator, {
        state,
        sentTargets: ["Kanvas · Menu", "Komponen · Nilai · Menu"],
      }),
    );
    expect(markup).toContain("Kanvas · Menu");
    expect(markup).toContain("Komponen · Nilai · Menu");
  },
);
