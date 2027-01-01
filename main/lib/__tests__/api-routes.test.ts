import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  checkSameOrigin: vi.fn(),
  resolveAccountContext: vi.fn(),
  getDb: vi.fn(),
  getSqlClient: vi.fn(),
  checkDbHealth: vi.fn(),
  listFileSummaries: vi.fn(),
  ingestGenericFile: vi.fn(),
  listThreadsWithMessages: vi.fn(),
  createThread: vi.fn(),
  getOwnedThread: vi.fn(),
  deleteOwnedThread: vi.fn(),
  touchThread: vi.fn(),
  findActionById: vi.fn(),
  startAgentRun: vi.fn(),
  finishAgentRun: vi.fn(),
  getThreadPendingInterrupts: vi.fn(),
  hasLlmCredentials: vi.fn(),
  getAgentModelName: vi.fn(),
  invokeAgent: vi.fn(),
  resumeAgent: vi.fn(),
  normalizeResumePayload: vi.fn(),
  getUsageSummary: vi.fn(),
  replayThreadSession: vi.fn(),
  isTokenLimiterEnabled: vi.fn(),
  createDbQuotaManager: vi.fn(),
  preFlightCheckAndIncrementRun: vi.fn(),
  isSupabaseConfigured: vi.fn(),
  getSupabaseEnv: vi.fn(),
  createClient: vi.fn(),
  createAdminClient: vi.fn(),
  clearThreadQueryCache: vi.fn(),
  deleteThreadCheckpoint: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  requireUser: mocks.requireUser,
  checkSameOrigin: mocks.checkSameOrigin,
}));
vi.mock("@/lib/db/services/account", () => ({
  resolveAccountContext: mocks.resolveAccountContext,
}));
vi.mock("@/lib/db/client", () => ({
  getDb: mocks.getDb,
  getSqlClient: mocks.getSqlClient,
  checkDbHealth: mocks.checkDbHealth,
}));
vi.mock("@/lib/db/repositories/files", () => ({
  listFileSummaries: mocks.listFileSummaries,
}));
vi.mock("@/lib/db/services/ingest", () => ({
  ingestGenericFile: mocks.ingestGenericFile,
}));
vi.mock("@/lib/db/repositories/threads", () => ({
  listThreadsWithMessages: mocks.listThreadsWithMessages,
  createThread: mocks.createThread,
  getOwnedThread: mocks.getOwnedThread,
  deleteOwnedThread: mocks.deleteOwnedThread,
  touchThread: mocks.touchThread,
}));
vi.mock("@/lib/db/repositories/actions", () => ({
  findActionById: mocks.findActionById,
}));
vi.mock("@/lib/db/repositories/runs", () => ({
  startAgentRun: mocks.startAgentRun,
  finishAgentRun: mocks.finishAgentRun,
  latestFollowup: vi.fn().mockResolvedValue(null),
  resolveFollowup: vi.fn(),
}));
vi.mock("@/lib/db/repositories/usage", () => ({
  getUsageSummary: mocks.getUsageSummary,
}));
vi.mock("@/lib/replay/service", () => ({
  replayThreadSession: mocks.replayThreadSession,
}));
vi.mock("@/lib/quota", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/quota")>();
  return {
    ...actual,
    isTokenLimiterEnabled: mocks.isTokenLimiterEnabled,
    createDbQuotaManager: mocks.createDbQuotaManager,
    preFlightCheckAndIncrementRun: mocks.preFlightCheckAndIncrementRun,
  };
});
vi.mock("@/lib/agent", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/agent")>();
  return {
    ...actual,
    getThreadPendingInterrupts: mocks.getThreadPendingInterrupts,
    hasLlmCredentials: mocks.hasLlmCredentials,
    getAgentModelName: mocks.getAgentModelName,
    invokeAgent: mocks.invokeAgent,
    resumeAgent: mocks.resumeAgent,
    normalizeResumePayload: mocks.normalizeResumePayload,
  };
});
vi.mock("@/lib/agent/snapshot", () => ({
  clearThreadQueryCache: mocks.clearThreadQueryCache,
  loadRunSnapshot: vi.fn(),
}));
vi.mock("@/lib/agent/checkpointer", () => ({
  getCheckpointer: () => ({ deleteThread: mocks.deleteThreadCheckpoint }),
}));
vi.mock("@/lib/supabase/env", () => ({
  isSupabaseConfigured: mocks.isSupabaseConfigured,
  getSupabaseEnv: mocks.getSupabaseEnv,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: mocks.createAdminClient,
}));

import { resetRateLimitStore } from "@/app/api/_lib/rate-limit";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as supabaseHealthGet } from "@/app/api/supabase/health/route";
import { GET as usageGet } from "@/app/api/me/usage/route";
import { GET as filesGet, POST as filesPost } from "@/app/api/files/route";
import { GET as threadsGet, POST as threadsPost } from "@/app/api/threads/route";
import { DELETE as threadDelete } from "@/app/api/threads/[threadId]/route";
import { GET as replayGet } from "@/app/api/threads/[threadId]/replay/route";
import { GET as agentGet, POST as agentPost } from "@/app/api/agent/route";
import { POST as connectionsPost } from "@/app/api/workspace/connections/route";
import { DELETE as accountDelete } from "@/app/api/me/account/route";
import { MAX_UPLOAD_BYTES } from "@/lib/analysis/files";
import { createHash } from "node:crypto";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222";
const THREAD_ID = "33333333-3333-4333-8333-333333333333";
const RUN_ID = "44444444-4444-4444-8444-444444444444";

describe("API routes coverage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimitStore();
    mocks.checkSameOrigin.mockReturnValue(undefined);
    mocks.requireUser.mockResolvedValue({
      id: USER_ID,
      email: "user@example.com",
      name: "User",
    });
    mocks.resolveAccountContext.mockResolvedValue({
      workspaceId: WORKSPACE_ID,
      profile: {
        id: USER_ID,
        email: "user@example.com",
        role: "user",
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
      limits: {
        dailyTokens: 10000,
        monthlyTokens: 100000,
        dailyRuns: 50,
        maxOutputTokens: 1000,
        isActive: true,
      },
    });
    mocks.hasLlmCredentials.mockReturnValue(false);
    mocks.getAgentModelName.mockReturnValue("deepseek-chat");
    mocks.isTokenLimiterEnabled.mockReturnValue(false);
    mocks.createDbQuotaManager.mockReturnValue({ tag: "tx-quota" });
    mocks.deleteThreadCheckpoint.mockResolvedValue(undefined);
  });

  it("GET /api/health returns 200 when ok and 503 when down", async () => {
    mocks.checkDbHealth.mockResolvedValueOnce(true);
    const okRes = await healthGet();
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ ok: true, db: "ok" });

    mocks.checkDbHealth.mockResolvedValueOnce(false);
    const downRes = await healthGet();
    expect(downRes.status).toBe(503);
    expect(await downRes.json()).toEqual({ ok: false, db: "down" });
  });

  it("GET /api/supabase/health omits host and raw error messages", async () => {
    mocks.isSupabaseConfigured.mockReturnValue(true);
    mocks.getSupabaseEnv.mockReturnValue({
      url: "https://secret-ref.supabase.co",
      publishableKey: "anon",
    });
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new Error("connect ECONNREFUSED 10.0.0.5:443"),
    );

    const res = await supabaseHealthGet();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body).not.toHaveProperty("host");
    expect(body.error).toBe("Gagal terhubung ke Supabase.");
    vi.restoreAllMocks();
  });

  it("GET /api/me/usage returns usage payload", async () => {
    mocks.getUsageSummary.mockResolvedValue({
      daily: {
        day: "2026-01-01",
        tokens_in: 100,
        tokens_out: 50,
        total_tokens: 150,
        runs: 2,
      },
      monthly: {
        month: "2026-01",
        tokens_in: 200,
        tokens_out: 100,
        total_tokens: 300,
        runs: 4,
      },
    });

    const res = await usageGet();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.workspaceId).toBe(WORKSPACE_ID);
    expect(body.remaining.daily_runs).toBe(48);
  });

  it("GET/POST /api/files enforces size cap before arrayBuffer and rate limit", async () => {
    mocks.listFileSummaries.mockResolvedValue([{ id: "f1", name: "sales.csv" }]);
    const listRes = await filesGet();
    expect(listRes.status).toBe(200);
    expect(await listRes.json()).toEqual({ files: [{ id: "f1", name: "sales.csv" }] });

    const oversizedReq = new Request("http://localhost:3000/api/files", {
      method: "POST",
      headers: { "content-length": String(MAX_UPLOAD_BYTES + 1024 * 1024) },
    });
    const oversizedRes = await filesPost(oversizedReq);
    expect(oversizedRes.status).toBe(413);
    expect((await oversizedRes.json()).code).toBe("FILE_TOO_LARGE");

    const file = new File(["a,b\n1,2\n"], "sales.csv", { type: "text/csv" });
    const spyArrayBuffer = vi.spyOn(file, "arrayBuffer");
    Object.defineProperty(file, "size", { value: MAX_UPLOAD_BYTES + 1 });
    const fd = new FormData();
    fd.append("file", file);
    const mockedFormDataReq = {
      headers: new Headers(),
      formData: async () => fd,
    } as unknown as Request;
    const tooLargeEntryRes = await filesPost(mockedFormDataReq);
    expect(tooLargeEntryRes.status).toBe(413);
    expect(spyArrayBuffer).not.toHaveBeenCalled();

    resetRateLimitStore();
    mocks.ingestGenericFile.mockResolvedValue({
      file: { id: "f1" },
      dataset: { id: "d1" },
    });
    for (let i = 0; i < 30; i += 1) {
      const okFd = new FormData();
      okFd.append("file", new File(["a,b\n1,2\n"], "ok.csv", { type: "text/csv" }));
      const r = await filesPost(
        new Request("http://localhost:3000/api/files", { method: "POST", body: okFd }),
      );
      expect(r.status).toBe(201);
    }
    const blockedFd = new FormData();
    blockedFd.append("file", new File(["a,b\n1,2\n"], "ok.csv", { type: "text/csv" }));
    const blocked = await filesPost(
      new Request("http://localhost:3000/api/files", { method: "POST", body: blockedFd }),
    );
    expect(blocked.status).toBe(429);
  });

  it("GET/POST /api/threads rejects inactive accounts with 403", async () => {
    mocks.listThreadsWithMessages.mockResolvedValue([]);
    const listRes = await threadsGet(new Request("http://localhost:3000/api/threads"));
    expect(listRes.status).toBe(200);

    mocks.resolveAccountContext.mockResolvedValueOnce({
      workspaceId: WORKSPACE_ID,
      limits: { isActive: false },
    });
    const inactiveRes = await threadsPost(
      new Request("http://localhost:3000/api/threads", {
        method: "POST",
        body: JSON.stringify({ title: "New chat" }),
      }),
    );
    expect(inactiveRes.status).toBe(403);
    expect((await inactiveRes.json()).code).toBe("ACCOUNT_INACTIVE");
  });

  it("DELETE /api/threads/[threadId] returns 409 when running and cleans up after delete", async () => {
    const runningTx = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [{ id: RUN_ID }],
          }),
        }),
      }),
    };
    mocks.getDb.mockReturnValue({
      transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(runningTx),
    });

    const conflict = await threadDelete(
      new Request(`http://localhost:3000/api/threads/${THREAD_ID}`, { method: "DELETE" }),
      { params: Promise.resolve({ threadId: THREAD_ID }) },
    );
    expect(conflict.status).toBe(409);
    expect((await conflict.json()).code).toBe("RUN_IN_PROGRESS");

    const idleTx = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [],
          }),
        }),
      }),
    };
    mocks.getDb.mockReturnValue({
      transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(idleTx),
    });
    mocks.deleteOwnedThread.mockResolvedValue(true);

    const ok = await threadDelete(
      new Request(`http://localhost:3000/api/threads/${THREAD_ID}`, { method: "DELETE" }),
      { params: Promise.resolve({ threadId: THREAD_ID }) },
    );
    expect(ok.status).toBe(200);
    expect(mocks.clearThreadQueryCache).toHaveBeenCalledWith(THREAD_ID);
    expect(mocks.deleteThreadCheckpoint).toHaveBeenCalledWith(THREAD_ID);
  });

  it("GET /api/threads/[threadId]/replay validates UUID, ownership, and returns replay", async () => {
    const bad = await replayGet(
      new Request("http://localhost:3000/api/threads/bad/replay"),
      { params: Promise.resolve({ threadId: "bad" }) },
    );
    expect(bad.status).toBe(400);

    mocks.getOwnedThread.mockResolvedValueOnce(null);
    const missing = await replayGet(
      new Request(`http://localhost:3000/api/threads/${THREAD_ID}/replay`),
      { params: Promise.resolve({ threadId: THREAD_ID }) },
    );
    expect(missing.status).toBe(404);

    mocks.getOwnedThread.mockResolvedValueOnce({ id: THREAD_ID });
    mocks.replayThreadSession.mockResolvedValueOnce({ threadId: THREAD_ID, events: [] });
    const ok = await replayGet(
      new Request(`http://localhost:3000/api/threads/${THREAD_ID}/replay`),
      { params: Promise.resolve({ threadId: THREAD_ID }) },
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ threadId: THREAD_ID, events: [] });
  });

  it("GET/POST /api/agent hides model, caps payload/message, and uses tx quota manager", async () => {
    const info = await agentGet();
    const infoBody = await info.json();
    expect(infoBody).not.toHaveProperty("model");

    const invalidJson = await agentPost(
      new Request("http://localhost:3000/api/agent", {
        method: "POST",
        body: "{bad",
      }),
    );
    expect(invalidJson.status).toBe(400);
    expect((await invalidJson.json()).code).toBe("INVALID_JSON");

    const oversized = await agentPost(
      new Request("http://localhost:3000/api/agent", {
        method: "POST",
        body: JSON.stringify({ message: "a".repeat(65 * 1024) }),
      }),
    );
    expect(oversized.status).toBe(413);

    const tooLongMsg = await agentPost(
      new Request("http://localhost:3000/api/agent", {
        method: "POST",
        body: JSON.stringify({ message: "x".repeat(8001) }),
      }),
    );
    expect(tooLongMsg.status).toBe(400);

    const tx = { tag: "tx" };
    mocks.getDb.mockReturnValue({
      transaction: async (fn: (t: unknown) => Promise<unknown>) => fn(tx),
    });
    mocks.isTokenLimiterEnabled.mockReturnValue(true);
    mocks.createThread.mockResolvedValue({ id: THREAD_ID });
    mocks.startAgentRun.mockResolvedValue({ id: RUN_ID });
    mocks.invokeAgent.mockResolvedValue({
      threadId: THREAD_ID,
      workspaceId: WORKSPACE_ID,
      runId: RUN_ID,
      mode: "mock",
      status: "completed",
      reply: "ok",
      plan: [],
      usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
      metrics: {},
      interrupted: false,
      interrupts: [],
      budgetCode: null,
      budgetReason: null,
      errorCode: null,
    });
    mocks.finishAgentRun.mockResolvedValue(undefined);
    mocks.touchThread.mockResolvedValue(undefined);

    const ok = await agentPost(
      new Request("http://localhost:3000/api/agent", {
        method: "POST",
        body: JSON.stringify({ message: "Halo" }),
      }),
    );
    expect(ok.status).toBe(200);
    expect(mocks.createDbQuotaManager).toHaveBeenCalledWith(tx);
    expect(mocks.startAgentRun).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ threadId: THREAD_ID }),
    );
  });

  it("POST /api/workspace/connections returns 400 INVALID_JSON and 413 for oversized bodies", async () => {
    const bad = await connectionsPost(
      new Request("http://localhost:3000/api/workspace/connections", {
        method: "POST",
        body: "{not-json",
      }),
    );
    expect(bad.status).toBe(400);
    expect((await bad.json()).code).toBe("INVALID_JSON");

    const big = await connectionsPost(
      new Request("http://localhost:3000/api/workspace/connections", {
        method: "POST",
        body: "x".repeat(64 * 1024 + 1),
      }),
    );
    expect(big.status).toBe(413);
  });

  it("DELETE /api/me/account batches storage removal and does not 500 on transient storage error", async () => {
    const rows = [{ id: THREAD_ID, updated_at: "2026-01-01T00:00:00Z" }];
    const rev = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
    const remove = vi.fn().mockResolvedValue({ error: { message: "transient" } });
    mocks.createAdminClient.mockReturnValue({
      storage: { from: () => ({ remove }) },
    });

    let call = 0;
    const sqlFn = Object.assign(
      async (strings: TemplateStringsArray) => {
        const text = strings.join(" ");
        call += 1;
        if (text.includes("from chat_cleanup")) {
          return [
            { kind: "file", target: `${WORKSPACE_ID}/a.csv` },
            { kind: "file", target: `${WORKSPACE_ID}/b.csv` },
          ];
        }
        return [];
      },
      {
        begin: async (cb: (tx: (strings: TemplateStringsArray) => Promise<unknown[]>) => Promise<void>) => {
          await cb(async (strings: TemplateStringsArray) => {
            const text = strings.join(" ");
            if (text.includes("select id,updated_at from threads")) return rows;
            return [];
          });
        },
      },
    );
    mocks.getSqlClient.mockReturnValue(sqlFn);

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await accountDelete(
      new Request("http://localhost:3000/api/me/account", {
        method: "DELETE",
        body: JSON.stringify({ confirm: "HAPUS", revision: rev }),
      }),
    );
    expect(res.status).toBe(200);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith([
      `${WORKSPACE_ID}/a.csv`,
      `${WORKSPACE_ID}/b.csv`,
    ]);
    expect(call).toBeGreaterThan(0);
    warnSpy.mockRestore();
  });
});
