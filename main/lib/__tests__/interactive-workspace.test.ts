import { it, expect, vi } from "vitest";
import { compactTokens } from "@/lib/token-label";
import { normalizeChatAttachments } from "@/lib/chat-attachments";
import { getSqlClient } from "@/lib/db/client";
import { GET, DELETE } from "@/app/api/me/account/route";
import { POST } from "@/app/api/workspace/route";
import { POST as bind } from "@/app/api/workspace/connections/route";
const ctx = vi.hoisted(() => ({
  id: "",
  workspaceId: "",
  profile: { role: "user" },
  limits: { isActive: true },
}));
vi.mock("@/lib/auth/server", () => ({
  requireUser: async () => ctx,
  checkSameOrigin: () => {},
}));
vi.mock("@/lib/db/services/account", () => ({
  resolveAccountContext: async () => ctx,
}));
it("formats usage with Indonesian decimals", () => {
  expect(
    [0, 999, 1000, 1210, 999999, 1500000, 1e9, 1e12].map(compactTokens),
  ).toEqual(["0", "999", "1K", "1,21K", "1M", "1,5M", "1B", "1T"]);
});
it("reads generic and legacy uploads", () => {
  const files = ["generic", "income", "penjualan"].map((jenis) => ({
    jenis,
    name: "input.csv",
  }));
  expect(normalizeChatAttachments(files)).toEqual(files);
});
it.runIf(process.env.ATHENA_LOCAL_DB_TEST === "1")(
  "scopes frame edits, manual bindings and account purge",
  async () => {
    expect(new URL(process.env.DATABASE_URL!).host).toBe("127.0.0.1:55422");
    vi.stubEnv("CHECKPOINTER_DATABASE_URL", process.env.DATABASE_URL);
    const sql = getSqlClient();
    const [u, w, t, f, g, r, i, d, a, b] = Array.from({ length: 10 }, () =>
      crypto.randomUUID(),
    );
    Object.assign(ctx, { id: u, workspaceId: w });
    await sql`insert into auth.users(id) values(${u})`;
    await sql`insert into profiles(id,email) values(${u},${u + "@test.com"})`;
    await sql`insert into workspaces(id,owner_id) values(${w},${u})`;
    await sql`insert into threads(id,workspace_id) values(${t},${w}),(${r},${w})`;
    await sql`insert into canvases(id,workspace_id,thread_id) values(${f},${w},${t}),(${g},${w},${t})`;
    await sql`insert into datasets(id,workspace_id,thread_id,name,kind,version,columns) values(${d},${w},${t},'Sales','raw',1,'[{"name":"amount","type":"number","role":"measure"}]')`;
    await sql`insert into canvas_components(id,workspace_id,canvas_id,title,component_type,dataset_id,position,props) values
(${a},${w},${f},'Sales','table',${d},0,'{}'),(${i},${w},${g},'Amount','input_field',null,0,'{"input_type":"number"}')`;
    const req = (data: object) =>
      new Request("http://localhost/api/workspace", {
        method: "POST",
        body: JSON.stringify({ workspaceId: w, threadId: t, ...data }),
      });
    const move = { action: "move_frame", canvasId: f, x: 70, y: -30 };
    expect((await POST(req({ ...move, threadId: r }))).status).toBe(404);
    const snap = await (await POST(req(move))).json();
    expect(snap.canvases).toContainEqual(
      expect.objectContaining({ id: f, x: 70, y: -30 }),
    );
    const pair = { inputs: [i], target: a };
    expect((await bind(req({ ...pair, threadId: r }))).status).toBe(400);
    expect((await (await bind(req(pair))).json()).sources[0].columns).toEqual([
      "amount",
    ]);
    expect(
      (
        await bind(
          req({
            ...pair,
            save: {
              source: d,
              version: 1,
              rowCount: 0,
              columns: ["amount"],
              mode: "keep",
            },
          }),
        )
      ).status,
    ).toBe(200);
    await sql`insert into agent_runs(id,user_id,workspace_id,thread_id,mode,status,tokens_in,tokens_out) values(${b},${u},${w},${t},'message','completed',1200,300)`;
    const before = await (await GET()).json();
    expect(before.count).toBe(2);
    expect(
      (await DELETE(req({ confirm: "HAPUS", revision: "old" }))).status,
    ).toBe(409);
    expect(
      (await DELETE(req({ confirm: "HAPUS", revision: before.revision })))
        .status,
    ).toBe(200);
    const after = await (await GET()).json();
    expect(after.count).toBe(0);
    expect(after.daily).toEqual(before.daily);
    expect(after.daily[0].input).toBe(1200);
  },
);

import {
  resolveBoundWidget,
  type BoundDataset,
} from "@/lib/ai-ui/binding-resolver";
import { WIDGET_MAPPING_SCHEMA, WIDGET_TYPES } from "@/lib/agent/tools/shared";
import { WIDGET_REGISTRY } from "@/lib/ai-ui/registry";
import { COMPONENT_CATALOG } from "@/lib/ai-ui/catalog";
it("supports the whole catalog and custom numeric columns", () => {
  expect(Object.keys(WIDGET_REGISTRY).sort()).toEqual(
    [...WIDGET_TYPES.options].sort(),
  );
  expect(Object.keys(COMPONENT_CATALOG).sort()).toEqual(
    [...WIDGET_TYPES.options].sort(),
  );
  const data: BoundDataset = {
    id: "d",
    name: "Menu",
    kind: "raw",
    version: 1,
    columns: ["laba", "sasaran", "selisih"].map((name) => ({
      name,
      type: "number",
      role: "measure",
      confidence: 1,
      stats: { nullCount: 0, distinctCount: 1, sample: [] },
    })),
    rows: [{ laba: 0.3, sasaran: 0.1, selisih: 0.2 }],
  };
  const mapping = WIDGET_MAPPING_SCHEMA.parse({
    label: "laba",
    value: "laba",
    target: "sasaran",
    delta: "selisih",
    start: "sasaran",
    end: "laba",
  })!;
  const widget = {
    id: "w",
    datasetId: "d",
    datasetVersion: 1,
    props: {},
    title: "Menu",
    mapping,
    inputValue: null,
  };
  const datasets = new Map([["d", data]]);
  expect(
    resolveBoundWidget({ ...widget, componentType: "kpi_scorecard" }, datasets)
      .data,
  ).toMatchObject({
    items: [{ target: 0.1, actual: 0.3, variance: 0.2, achievementPct: 300 }],
  });
  expect(
    resolveBoundWidget(
      { ...widget, componentType: "variance_bridge" },
      datasets,
    ).data,
  ).toMatchObject({ steps: [{ delta: 0.2, start: 0.1, end: 0.3 }] });
});
