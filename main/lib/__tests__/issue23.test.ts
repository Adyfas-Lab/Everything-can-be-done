import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SourceDetailWidget } from "@/components/ai/widgets/SourceDetailWidget";
import { calculate } from "@/lib/db/services/refresh";
import { describe, it, expect, vi } from "vitest";
import { AIMessageChunk } from "@langchain/core/messages";
import { writableSources } from "@/lib/data/record-source";
import { normalizeResumePayload } from "@/lib/agent/resume";
import { getSqlClient, getDb } from "@/lib/db/client";
import { transferWidgets } from "@/lib/db/services/transfer";
import { loadRunSnapshot } from "@/lib/agent/snapshot";
import { submitFormService } from "@/lib/db/services/forms";
import { POST } from "@/app/api/agent/stream/route";
import { GET } from "@/app/api/threads/[threadId]/route";

const context = vi.hoisted(() => ({
  id: "",
  workspaceId: "",
  limits: { isActive: true },
  calls: [] as { name: string; args: Record<string, unknown> }[],
}));
vi.mock("@/lib/auth/server", () => ({
  requireUser: async () => context,
  checkSameOrigin: () => {},
}));
vi.mock("@/lib/db/services/account", () => ({
  resolveAccountContext: async () => context,
}));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/lib/agent/model", () => ({
  SYSTEM_PROMPT: "test",
  hasLlmCredentials: () => true,
  getAgentModelName: () => "test",
  createAgentModel: () => ({
    async *stream() {
      const call = context.calls.shift();
      yield new AIMessageChunk({
        content: call ? "" : "Selesai",
        tool_calls: call
          ? [{ ...call, id: crypto.randomUUID(), type: "tool_call" }]
          : [],
      });
    },
  }),
}));
describe("Issue 23", () => {
  it("shows source counts without exposing legacy metadata", () => {
    const id = crypto.randomUUID();
    const html = renderToStaticMarkup(
      createElement(SourceDetailWidget, {
        title: "Sumber data",
        subtitle: "Workspace " + id,
        formulaSummary: JSON.stringify({ derive: [], source: id }),
        files: [
          {
            name: "Margin per Menu",
            rowCount: 2,
            jenis: "derived",
            status: "ready",
          },
        ],
      }),
    );
    expect(html).toContain("Margin per Menu");
    expect(html).toContain("2 baris");
    expect(html).not.toContain(id);
    expect(html).not.toMatch(/derive|ready|demo/);
  });
  it("recomputes menu margins for kept or replaced data", () => {
    const existing = [
      { menu: "Mie Ayam", harga: 15000, biaya: 8000 },
      { menu: "Seblak", harga: 12000, biaya: 7000 },
    ];
    for (const initial of [existing, []]) {
      const rows = [
        ...initial,
        { menu: "Bakso Urat", harga: 10000, biaya: 5000 },
      ];
      const result = calculate(
        {
          query: {
            source: "menu",
            derive: [
              { name: "laba", expr: "harga - biaya" },
              { name: "margin", expr: "(harga - biaya) / harga * 100" },
            ],
          },
        },
        {
          menu: {
            id: "menu",
            name: "Menu",
            columns: ["menu", "harga", "biaya"].map((name) => ({
              name,
              type: name === "menu" ? "string" : "number",
              role: name === "menu" ? "dimension" : "measure",
              confidence: 1,
              stats: { nullCount: 0, distinctCount: 1, sample: [] },
            })),
            rows,
          },
        },
      );
      expect(result.length).toBe(rows.length);
      expect(Number(result.at(-1)?.laba)).toBe(5000);
      expect(Number(result.at(-1)?.margin)).toBe(50);
    }
  });
  it("resolves shared roots once and stops cycles and foreign lineage", () => {
    const dataset = (id: string, parents: string[] = []) => ({
      id,
      kind: parents.length ? "derived" : "records",
      threadId: "t",
      provenance: {
        parents: parents.map((datasetId) => ({ datasetId, threadId: "t" })),
      },
    });
    const data = new Map(
      [
        dataset("a"),
        dataset("b"),
        dataset("c", ["a", "d"]),
        dataset("d", ["c", "a", "b", "other"]),
        { ...dataset("other"), threadId: "another" },
      ].map((d) => [d.id, d]),
    );
    expect(writableSources("c", data)).toEqual(["a", "b"]);
  });
  it("rejects stale, mismatched and untyped approval attempts", () => {
    const pending = [
      { kind: "approval", decision_id: "active", target: "delete_canvas:x" },
    ];
    expect(() =>
      normalizeResumePayload(
        { kind: "approval", decision_id: "old", decision: "setuju" },
        pending,
      ),
    ).toThrow();
    expect(() =>
      normalizeResumePayload(
        { kind: "decision", decision_id: "active", answer: true },
        pending,
      ),
    ).toThrow();
    expect(
      normalizeResumePayload(
        { kind: "approval", decision_id: "active", decision: "tolak" },
        pending,
      ),
    ).toMatchObject({ approved: false });
  });
  it.runIf(process.env.ATHENA_LOCAL_DB_TEST === "1")(
    "binds to an analysis, moves the form and confirms deletion exactly once",
    async () => {
      const url = new URL(process.env.DATABASE_URL!);
      expect(url.host).toBe("127.0.0.1:55422");
      vi.stubEnv("CHECKPOINTER_DATABASE_URL", url.href);
      const q = getSqlClient(),
        db = getDb();
      const [
        actorId,
        workspaceId,
        threadId,
        canvasId,
        other,
        source,
        target,
        table,
        input,
      ] = Array.from({ length: 9 }, () => crypto.randomUUID());
      Object.assign(context, { id: actorId, workspaceId });
      await q`insert into auth.users(id) values (${actorId})`;
      await q`insert into profiles(id,email) values (${actorId},${actorId + "@example.test"})`;
      await q`insert into user_limits(user_id) values (${actorId})`;
      await q`insert into workspaces(id,owner_id) values (${workspaceId},${actorId})`;
      await q`insert into threads(id,workspace_id) values (${threadId},${workspaceId})`;
      await q`insert into canvases(id,workspace_id,thread_id,name,position) values (${canvasId},${workspaceId},${threadId},'Menu',0),(${other},${workspaceId},${threadId},'Input',1)`;
      const cols = JSON.stringify([
        { name: "harga", type: "number", role: "measure" },
      ]);
      const p = {
        parents: [{ datasetId: source, threadId, version: 1 }],
        query: {
          source,
          metrics: [{ fn: "sum", column: "harga", name: "total" }],
        },
      };
      await q`insert into datasets(id,workspace_id,thread_id,name,kind,version,columns,row_count,provenance) values
  (${source},${workspaceId},${threadId},'Harga menu','raw',1,${cols},1,'{}'),
  (${target},${workspaceId},${threadId},'Total','derived',1,${cols},1,${JSON.stringify(p)})`;
      await q`insert into dataset_rows(workspace_id,dataset_id,row_index,data) values (${workspaceId},${source},0,'{"harga":10000}')`;
      await q`insert into canvas_components(id,workspace_id,canvas_id,title,component_type,dataset_id,position,props) values
  (${table},${workspaceId},${canvasId},'Total','table',${target},0,'{}'),
  (${input},${workspaceId},${canvasId},'Harga','input_field',null,1,'{"input_type":"number"}')`;
      const post = async (data: object) =>
        (
          await POST(
            new Request("http://localhost/api/agent/stream", {
              method: "POST",
              body: JSON.stringify({ workspaceId, threadId, ...data }),
            }),
          )
        ).text();
      const read = async () => {
        const response = await GET(
          new Request("http://localhost/api/threads/" + threadId),
          {
            params: Promise.resolve({ threadId }),
          },
        );
        expect(response.headers.get("cache-control")).toContain("no-store");
        return response.json();
      };
      context.calls.push(
        {
          name: "update_plan",
          args: {
            steps: [
              { id: "form", title: "Hubungkan formulir", status: "done" },
            ],
          },
        },
        {
          name: "configure_record_flow",
          args: {
            canvas_id: canvasId,
            bindings: [
              {
                input_widget_id: input,
                target_table_widget_id: table,
                target_column: "harga",
              },
            ],
          },
        },
      );
      expect(await post({ message: "Hubungkan formulir" })).toContain(
        "decision_required",
      );
      const history = await read();
      expect(history.messages.some((m: { plan?: unknown }) => m.plan)).toBe(
        true,
      );
      expect(
        await post({
          resume: {
            kind: "decision",
            decision_id: history.recordDecision.decision_id,
            answer: "Pertahankan data lama",
          },
        }),
      ).toContain("Formulir sudah terhubung");
      const before = await loadRunSnapshot(db, workspaceId, threadId);
      const formId = [...before.forms.keys()][0];
      await expect(
        transferWidgets(
          workspaceId,
          actorId,
          crypto.randomUUID(),
          input,
          other,
        ),
      ).rejects.toThrow();
      await transferWidgets(workspaceId, actorId, threadId, input, other);
      const after = await loadRunSnapshot(db, workspaceId, threadId);
      expect(after.forms.get(formId)?.canvasId).toBe(other);
      expect(after.components.get(table)?.canvasId).toBe(other);
      expect([...after.links.keys()]).toEqual([...before.links.keys()]);
      await submitFormService({
        workspaceId,
        actorId,
        canvasId: other,
        formId,
        idempotencyKey: crypto.randomUUID(),
        values: { [input]: 7000 },
      });
      const [row] =
        await q`select data from dataset_rows where dataset_id=${target}`;
      expect(Number(row.data.total)).toBe(17000);
      await q`insert into canvas_components(workspace_id,canvas_id,title,component_type,position) select ${workspaceId},${canvasId},'Kartu','insight',i from generate_series(1,9) i`;
      for (const decision of ["tolak", "setuju"]) {
        context.calls.push({
          name: "request_decision",
          args: {
            kind: "approval",
            target: "delete_canvas:" + canvasId,
            question: "Hapus?",
            reason: "Permintaan pengguna",
          },
        });
        expect(await post({ message: "Hapus Menu" })).toContain("9 komponen");
        const { decision_id } = (await read()).recordDecision;
        const resume = { kind: "approval", decision_id, decision };
        expect(await post({ resume })).toContain(
          decision === "tolak" ? "dibatalkan" : "telah dihapus",
        );
        expect((await read()).recordDecision).toBeNull();
        const message = "Ada berapa komponen di sistemmu?";
        expect(await post({ message })).toContain("event: run_started");
        const replay = await post({ resume: { ...resume, decision: "tolak" } });
        expect(replay).not.toContain("event: run_started");
        expect(replay).toContain("THREAD_NOT_INTERRUPTED");
        const refreshed = await read();
        expect(refreshed.recordDecision).toBeNull();
        expect(
          refreshed.messages
            .filter((m: { role: string }) => m.role === "user")
            .at(-1).content,
        ).toBe(message);
        const end = await loadRunSnapshot(db, workspaceId, threadId);
        expect(end.canvases.has(canvasId)).toBe(decision === "tolak");
        expect(end.canvases.has(other)).toBe(true);
        expect(end.datasets.get(source)?.rowCount).toBe(2);
      }
    },
    30000,
  );
});
