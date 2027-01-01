import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasValidAudioMagicBytes } from "@/app/api/_lib/audio";
import { resetRateLimitStore } from "@/app/api/_lib/rate-limit";
import { buildPgPoolConfig } from "@/lib/agent/checkpointer";
import { saveRecipeTool } from "@/lib/agent/tools/datasets";
import { runWithTraceContext } from "@/lib/agent/trace";
import {
  neutralizeFormulaCell,
  parseSpreadsheetBuffer,
} from "@/lib/analysis/files";
import { validateSttUrlSafety } from "@/lib/db/services/stt-settings";
import { POST as transcribePost } from "@/app/api/voice/transcribe/route";
import { testSttConnectionAction } from "@/app/admin/stt/actions";
import { getDb } from "@/lib/db/client";
import { submitFormService } from "@/lib/db/services/forms";
import type { RunSnapshot } from "@/lib/agent/snapshot";

const regMocks = vi.hoisted(() => ({
  getAdminContext: vi.fn(),
  resolveSttConfig: vi.fn(),
  recordSttTest: vi.fn(),
  probeSttProvider: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("@/lib/db/client", () => ({
  getDb: () => ({ transaction: regMocks.transaction }),
}));

vi.mock("@/lib/auth/admin", () => ({
  getAdminContext: regMocks.getAdminContext,
}));
vi.mock("@/lib/voice/stt", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/voice/stt")>();
  return {
    ...actual,
    probeSttProvider: regMocks.probeSttProvider,
  };
});
vi.mock("@/lib/db/services/stt-settings", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/db/services/stt-settings")>();
  return {
    ...actual,
    resolveSttConfig: regMocks.resolveSttConfig,
    recordSttTest: regMocks.recordSttTest,
  };
});
vi.mock("@/lib/auth/server", () => ({
  requireUser: async () => ({ id: "user-sec-1", email: "sec@example.com" }),
  checkSameOrigin: () => undefined,
}));
vi.mock("@/lib/db/services/account", () => ({
  resolveAccountContext: async () => ({
    limits: { isActive: true },
    profile: { id: "user-sec-1", email: "sec@example.com" },
    workspaceId: "ws-sec-1",
  }),
}));

describe("Security regressions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimitStore();
    regMocks.getAdminContext.mockResolvedValue({
      ok: true,
      admin: { id: "admin-1" },
    });
    regMocks.resolveSttConfig.mockResolvedValue({
      order: ["vps"],
      groq: { apiKey: null, model: "whisper-large-v3-turbo" },
      vps: {
        apiKey: "key",
        url: "http://169.254.169.254/latest/meta-data",
        model: "large-v3-turbo",
      },
    });
    regMocks.probeSttProvider.mockResolvedValue({ ok: true, latencyMs: 5 });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("AUD-01: submitFormService checks form ownership before idempotency and rejects mismatched payloadHash", async () => {
    const mockDb = getDb();
    expect(mockDb.transaction).toBe(regMocks.transaction);
    let step = 0;
    const txMock = {
      execute: vi.fn().mockResolvedValue([]),
      select: () => ({
        from: () => ({
          where: () => ({
            for: () => ({
              limit: async () => [{ id: "ws-attacker", ownerId: "attacker" }],
            }),
            limit: async () => {
              step += 1;
              if (step === 1) return [];
              return [];
            },
          }),
        }),
      }),
    };
    regMocks.transaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb(txMock),
    );

    await expect(
      submitFormService({
        workspaceId: "ws-attacker",
        canvasId: "c1",
        formId: "f-victim",
        idempotencyKey: "k-victim",
        values: { qty: 1 },
        actorId: "attacker",
      }),
    ).rejects.toMatchObject({ code: "FORM_NOT_FOUND", status: 404 });

    let replayStep = 0;
    const replayTx = {
      execute: vi.fn().mockResolvedValue([]),
      select: () => ({
        from: () => ({
          where: () => ({
            for: () => ({
              limit: async () => [{ id: "ws-owner", ownerId: "owner" }],
            }),
            limit: async () => {
              replayStep += 1;
              if (replayStep === 1) {
                return [
                  {
                    id: "f-1",
                    workspaceId: "ws-owner",
                    canvasId: "c1",
                  },
                ];
              }
              return [
                {
                  id: "sub-1",
                  workspaceId: "ws-owner",
                  formId: "f-1",
                  idempotencyKey: "k-1",
                  payloadHash: "different-hash",
                  result: { ok: true },
                },
              ];
            },
          }),
        }),
      }),
    };
    regMocks.transaction.mockImplementationOnce(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb(replayTx),
    );

    await expect(
      submitFormService({
        workspaceId: "ws-owner",
        canvasId: "c1",
        formId: "f-1",
        idempotencyKey: "k-1",
        values: { qty: 2 },
        actorId: "owner",
      }),
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT", status: 409 });
  });

  it("AUD-02: validateSttUrlSafety blocks private/loopback/metadata/non-https and admin test action enforces safety + rate limit", async () => {
    for (const bad of [
      "http://127.0.0.1:8000",
      "http://169.254.169.254/latest/meta-data",
      "http://10.0.0.1:8080",
      "ftp://stt.example.com",
    ]) {
      const check = await validateSttUrlSafety(bad, {
        env: { NODE_ENV: "production" },
      });
      expect(check.ok).toBe(false);
    }

    const res = await testSttConnectionAction(null, new FormData());
    expect(res.ok).toBe(true);
    if (res.ok) {
      const vps = res.results.find((r) => r.provider === "vps");
      expect(vps?.ok).toBe(false);
    }
    expect(regMocks.probeSttProvider).not.toHaveBeenCalledWith(
      "vps",
      expect.anything(),
    );

    resetRateLimitStore();
    for (let i = 0; i < 10; i += 1) {
      const attempt = await testSttConnectionAction(null, new FormData());
      expect(attempt.ok).toBe(true);
    }
    const limited = await testSttConnectionAction(null, new FormData());
    expect(limited.ok).toBe(false);
  });

  it("AUD-15: parseSpreadsheetBuffer rejects CSV exceeding row cap and XLSX zip-bomb", async () => {
    const lines = ["a,b"];
    for (let i = 0; i < 5005; i += 1) lines.push(`${i},v`);
    await expect(
      parseSpreadsheetBuffer("big.csv", Buffer.from(lines.join("\n"), "utf8")),
    ).rejects.toThrow();

    // Minimal ZIP with local header + central directory declaring 30 MB uncompressed.
    const localHeader = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
    const cd = Buffer.alloc(46 + 1);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt32LE(30 * 1024 * 1024, 24);
    cd.writeUInt16LE(1, 28);
    cd.write("a", 46);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(1, 10);
    eocd.writeUInt32LE(cd.length, 12);
    eocd.writeUInt32LE(localHeader.length, 16);
    const fakeZipBomb = Buffer.concat([localHeader, cd, eocd]);
    await expect(parseSpreadsheetBuffer("bomb.xlsx", fakeZipBomb)).rejects.toThrow(
      /dekompresi/i,
    );
  });

  it("AUD-16: save_recipe requires approval whenever existing recipe matches case-insensitively", async () => {
    const snapshot = {
      workspaceId: "ws-1",
      threadId: "th-1",
      datasets: new Map(),
      recipes: new Map([
        [
          "rec-1",
          {
            id: "rec-1",
            workspaceId: "ws-1",
            threadId: "th-1",
            name: "MarginRecipe",
            description: "desc",
            spec: { source: "11111111-1111-4111-8111-111111111111" },
            outputColumns: [],
            version: 1,
            createdBy: "agent",
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
          },
        ],
      ]),
      canvases: new Map(),
      components: new Map(),
      links: new Map(),
      forms: new Map(),
      approvedTargets: new Set<string>(),
      datasetRowsCache: new Map(),
      queryCache: new Map(),
      hydrateMs: 0,
    } as unknown as RunSnapshot;

    const output = await runWithTraceContext(
      { workspaceId: "ws-1", threadId: "th-1", snapshot },
      async () =>
        saveRecipeTool.invoke({
          name: "marginrecipe",
          description: "updated",
          spec: { source: "11111111-1111-4111-8111-111111111111" },
          overwrite: false,
        }),
    );

    expect(JSON.parse(String(output))).toMatchObject({
      ok: false,
      code: "APPROVAL_REQUIRED",
    });
  });

  it("AUD-17: graph keeps SystemMessage static and isolates snapshot/plan in HumanMessage", () => {
    const src = readFileSync(
      path.join(process.cwd(), "lib/agent/graph.ts"),
      "utf8",
    );
    expect(src).toContain("new SystemMessage(SYSTEM_PROMPT)");
    expect(src).toContain("<untrusted_workspace_context>");
    expect(src).not.toContain('new SystemMessage(\n      contextBlock');
  });

  it("AUD-18 & AUD-21: checkpointer enforces CA cert when configured and uses max 3 without startup statement_timeout", () => {
    vi.stubEnv("DATABASE_CA_CERT", "-----BEGIN CERTIFICATE-----\\nABC\\n-----END CERTIFICATE-----");
    const cfg = buildPgPoolConfig(
      "postgresql://postgres:pwd@aws-1-eu-west-1.pooler.supabase.com:6543/postgres?sslmode=require",
    );
    expect(cfg.ssl).toEqual({
      rejectUnauthorized: true,
      ca: "-----BEGIN CERTIFICATE-----\nABC\n-----END CERTIFICATE-----",
    });
    expect(cfg.max).toBe(3);

    const src = readFileSync(
      path.join(process.cwd(), "lib/agent/checkpointer.ts"),
      "utf8",
    );
    expect(src).not.toContain("statement_timeout: 15_000");
  });

  it("AUD-40: validates audio magic bytes and rejects spoofed audio uploads", async () => {
    expect(hasValidAudioMagicBytes(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBe(true);
    expect(hasValidAudioMagicBytes(new Uint8Array([0x4f, 0x67, 0x67, 0x53]))).toBe(true);
    expect(hasValidAudioMagicBytes(new Uint8Array([0x52, 0x49, 0x46, 0x46]))).toBe(true);
    expect(hasValidAudioMagicBytes(new Uint8Array([0x66, 0x4c, 0x61, 0x43]))).toBe(true);
    expect(hasValidAudioMagicBytes(new Uint8Array([0xff, 0xfb, 0x90, 0x00]))).toBe(true);
    expect(hasValidAudioMagicBytes(new Uint8Array([0x49, 0x44, 0x33, 0x03]))).toBe(true);
    expect(
      hasValidAudioMagicBytes(
        new Uint8Array([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70]),
      ),
    ).toBe(true);
    expect(hasValidAudioMagicBytes(Buffer.from("not-real-audio"))).toBe(false);

    const fd = new FormData();
    fd.append(
      "file",
      new File(["<html>fake</html>"], "voice.webm", { type: "audio/webm" }),
    );
    const res = await transcribePost(
      new Request("http://localhost:3000/api/voice/transcribe", {
        method: "POST",
        body: fd,
      }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("INVALID_AUDIO");
  });

  it("AUD-41: neutralizeFormulaCell escapes spreadsheet formula prefixes", () => {
    expect(neutralizeFormulaCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(neutralizeFormulaCell("+123")).toBe("'+123");
    expect(neutralizeFormulaCell("-cmd")).toBe("'-cmd");
    expect(neutralizeFormulaCell("@alert")).toBe("'@alert");
    expect(neutralizeFormulaCell("\t=1")).toBe("'\t=1");
    expect(neutralizeFormulaCell("\r=1")).toBe("'\r=1");
    expect(neutralizeFormulaCell("normal text")).toBe("normal text");
  });
});
