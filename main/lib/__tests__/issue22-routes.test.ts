import { test, vi, expect } from "vitest";
import { getSqlClient, getDb } from "@/lib/db/client";
import { GET, POST } from "@/app/api/workspace/route";
import { POST as stream } from "@/app/api/agent/stream/route";
import { GET as history } from "@/app/api/threads/[threadId]/route";
import { startAgentRun, finishAgentRun } from "@/lib/db/repositories/runs";
const ctx = vi.hoisted(() => ({
  workspaceId: "",
  id: "",
  limits: { isActive: true },
}));
vi.mock("@/lib/auth/server", () => ({
  requireUser: async () => ctx,
  checkSameOrigin: () => {},
}));
vi.mock("@/lib/db/services/account", () => ({
  resolveAccountContext: async () => ctx,
}));
vi.mock("next/server", () => ({ after: () => {} }));
test.runIf(process.env.ATHENA_LOCAL_DB_TEST === "1")(
  "workspace, form, followup, quota",
  async () => {
    expect(new URL(process.env.DATABASE_URL!).hostname).toBe("127.0.0.1");
    expect(new URL(process.env.DATABASE_URL!).port).toBe("55422");
    vi.stubEnv("CHECKPOINTER_DATABASE_URL", process.env.DATABASE_URL);
    vi.stubEnv("DEEPSEEK_API_KEY", "");
    const q = getSqlClient();
    const [r] =
      await q`select w.id workspace,w.owner_id,c.thread_id,c.id canvas,f.id form,i.input_component_id input from workspaces w join canvases c on c.workspace_id=w.id join canvas_forms f on f.canvas_id=c.id join canvas_form_inputs i on i.form_id=f.id order by f.created_at desc limit 1`;
    const { workspace: workspaceId, owner_id: userId, thread_id: threadId } = r;
    Object.assign(ctx, { workspaceId, id: userId });
    const before =
      await q`select coalesce(sum(runs),0) as runs from usage_daily where user_id=${userId}`;
    await q`insert into user_limits(user_id,daily_runs) values(${userId},10) on conflict do nothing`;
    const url = "http://localhost/api/workspace?threadId=" + threadId;
    const post = (data: object) =>
      new Request(url, {
        method: "POST",
        body: JSON.stringify({ threadId, workspaceId, ...data }),
      });
    expect((await GET(new Request(url))).status).toBe(200);
    const form = await POST(
      post({
        action: "submit_form",
        canvasId: r.canvas,
        formId: r.form,
        idempotencyKey: crypto.randomUUID(),
        values: { [r.input]: 5 },
      }),
    );
    expect(form.status).toBe(200);
    const getCard = async () =>
      (
        await (
          await history(new Request(url), {
            params: Promise.resolve({ threadId }),
          })
        ).json()
      ).followup;
    const db = getDb();
    const parent = await startAgentRun(db, {
      threadId,
      workspaceId,
      userId,
      mode: "message",
      model: null,
    });
    await finishAgentRun(db, parent.id, { status: "partial" });
    const followup = await getCard();
    expect(followup.action).toBe("continue");
    const streams = await Promise.all(
      [1, 2].map(async () => (await stream(post({ followup }))).text()),
    );
    expect(
      streams.filter((s) => s.includes("event: run_started")),
    ).toHaveLength(1);
    expect(await getCard()).toBeNull();
    const failed = await startAgentRun(db, {
      threadId,
      workspaceId,
      userId,
      mode: "message",
      model: null,
    });
    await finishAgentRun(db, failed.id, { status: "failed" });
    expect((await getCard()).action).toBe("retry");
    expect(
      (await POST(post({ action: "dismiss_run", runId: failed.id }))).status,
    ).toBe(200);
    expect(await getCard()).toBeNull();
    const retry = await startAgentRun(db, {
      threadId,
      workspaceId,
      userId,
      mode: "message",
      model: null,
    });
    await finishAgentRun(db, retry.id, { status: "failed" });
    const retryStream = await (
      await stream(post({ followup: await getCard() }))
    ).text();
    expect(retryStream).toContain("event: run_started");
    expect(retryStream).toContain('"status":"completed"');
    expect(await getCard()).toBeNull();
    const [child] =
      await q`select metrics from agent_runs where thread_id=${threadId} order by started_at desc limit 1`;
    expect(child.metrics.parentRunId).toBe(retry.id);
    expect(child.metrics.action).toBe("retry");
    const [usage] =
      await q`select runs from usage_daily where user_id=${userId}`;
    expect(Number(usage.runs)).toBe(Number(before[0].runs) + 2);
  },
  30000,
);
