import { config } from "dotenv";
config({ path: ".env.local" });
process.env.ATHENA_LOG_LEVEL = "debug";

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { hasLlmCredentials, getAgentModelName, invokeAgent, resumeAgent, type AgentSseEvent } from "../lib/agent";
import { getDb, getSqlClient } from "../lib/db/client";
import {
  copyDatasetSnapshotToThread,
  listThreadDatasets,
  loadDatasetRows,
} from "../lib/db/repositories/generic-datasets";
import { listThreadRecipes, saveThreadRecipe } from "../lib/db/repositories/recipes";
import { finishAgentRun, startAgentRun } from "../lib/db/repositories/runs";
import { createThread } from "../lib/db/repositories/threads";
import { workspaces } from "../lib/db/schema";
import { ingestGenericFile } from "../lib/db/services/ingest";
import { computePercentile } from "../lib/observability/metrics";
import { replayThreadSession } from "../lib/replay/service";

const FIXTURES_DIR = path.join(process.cwd(), "fixtures");

async function loadFixture(fileName: string): Promise<Buffer> {
  return readFile(path.join(FIXTURES_DIR, fileName));
}

async function runMeasuredTurn(params: {
  workspaceId: string;
  userId: string;
  threadId: string;
  message?: string;
  resume?: unknown;
}) {
  const db = getDb();
  const runRow = await startAgentRun(db, {
    workspaceId: params.workspaceId,
    threadId: params.threadId,
    userId: params.userId,
    mode: params.resume ? "resume" : "message",
    model: getAgentModelName(),
  });

  const events: Array<{ event: string; ts: number }> = [];
  let messageDeltas = 0;
  const startedAt = performance.now();
  const onEvent = (ev: AgentSseEvent) => {
    events.push({ event: ev.event, ts: performance.now() - startedAt });
    if (ev.event === "message_delta") messageDeltas += 1;
  };

  try {
    const res = params.resume
      ? await resumeAgent({
          runId: runRow.id,
          userId: params.userId,
          workspaceId: params.workspaceId,
          threadId: params.threadId,
          resume: params.resume,
          onEvent,
        })
      : await invokeAgent({
          runId: runRow.id,
          userId: params.userId,
          workspaceId: params.workspaceId,
          threadId: params.threadId,
          message: params.message!,
          onEvent,
        });

    await finishAgentRun(db, runRow.id, {
      status: res.status,
      tokensIn: res.usage.input_tokens,
      tokensOut: res.usage.output_tokens,
      metrics: res.metrics as unknown as Record<string, unknown>,
    });

    const eventNames = Array.from(new Set(events.map((e) => e.event)));
    const forbiddenSse = events.filter(
      (e) => e.event === "tool_started" || e.event === "tool_finished",
    );

    const derivedSummaries: Array<{
      id: string;
      name: string;
      kind: string;
      rowCount: number;
      rows: unknown[];
    }> = [];
    for (const ds of res.snapshot.datasets.values()) {
      if (ds.kind === "derived") {
        const rows = await loadDatasetRows(db, params.workspaceId, ds.id);
        derivedSummaries.push({
          id: ds.id,
          name: ds.name,
          kind: ds.kind,
          rowCount: ds.rowCount,
          rows: rows.slice(0, 20),
        });
      }
    }

    return {
      runId: runRow.id,
      threadId: params.threadId,
      status: res.status,
      reply: res.reply,
      interrupted: res.interrupted,
      interrupts: res.interrupts,
      metrics: res.metrics,
      usage: res.usage,
      eventNames,
      messageDeltas,
      forbiddenSseCount: forbiddenSse.length,
      canvasCount: res.snapshot.canvases.size,
      widgetCount: res.snapshot.components.size,
      derivedDatasets: derivedSummaries,
      planSteps: res.plan.length,
    };
  } catch (err) {
    await finishAgentRun(db, runRow.id, {
      status: "failed",
      errorCode: "E2E_ERROR",
      errorMessage: err instanceof Error ? err.message : String(err),
    }).catch(() => {});
    throw err;
  }
}

async function main() {
  if (!hasLlmCredentials()) {
    throw new Error("DEEPSEEK_API_KEY is required for live E2E verification.");
  }

  const capturedLogs: string[] = [];
  const origWrite = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string | Uint8Array, ...args: unknown[]) => {
    const text = typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
    for (const line of text.split(/\r?\n/)) {
      if (line.startsWith("{") && line.includes('"event"')) {
        capturedLogs.push(line);
      }
    }
    return (origWrite as (...a: unknown[]) => boolean)(chunk, ...args);
  }) as typeof process.stdout.write;

  const db = getDb();
  const [ws] = await db.select().from(workspaces).limit(1);
  if (!ws) throw new Error("No workspace found in Supabase.");
  const progress = (msg: string) => process.stderr.write(`[e2e] ${msg}\n`);

  const report: Record<string, unknown> = {
    model: getAgentModelName(),
    mode: "llm",
    workspaceId: ws.id,
    timestamp: new Date().toISOString(),
  };

  // S-01: Retail without HPP (3 steps)
  const retailBuf = await loadFixture("retail_income.csv");
  const s01Thread = await createThread(db, { workspaceId: ws.id, title: "E2E S-01 Retail" });
  const s01Ingest = await ingestGenericFile({
    workspaceId: ws.id,
    threadId: s01Thread.id,
    userId: ws.ownerId,
    fileName: "retail_income.csv",
    buffer: retailBuf,
    skipStorage: true,
  });

  progress("Running S-01 step 1");
  const s01Step1 = await runMeasuredTurn({
    workspaceId: ws.id,
    userId: ws.ownerId,
    threadId: s01Thread.id,
    message: "Tampilkan tabel data pencairan ini dan total jumlah bersih untuk semua status.",
  });
  progress(`S-01 step 1 done: status=${s01Step1.status} wall=${s01Step1.metrics.wall_ms}ms gap=${s01Step1.metrics.max_event_gap_ms}ms`);

  progress("Running S-01 step 2");
  const s01Step2 = await runMeasuredTurn({
    workspaceId: ws.id,
    userId: ws.ownerId,
    threadId: s01Thread.id,
    message: "Hitung laba bersih per produk, pakai hanya baris dengan status lunas.",
  });
  progress(`S-01 step 2 done: status=${s01Step2.status} interrupted=${s01Step2.interrupted} wall=${s01Step2.metrics.wall_ms}ms`);

  let s01Step3 = null;
  if (s01Step2.interrupted) {
    progress("Running S-01 step 3 (resume)");
    s01Step3 = await runMeasuredTurn({
      workspaceId: ws.id,
      userId: ws.ownerId,
      threadId: s01Thread.id,
      resume: { answer: "HPP per unit: A 50000, B 30000, C 20000." },
    });
    progress(`S-01 step 3 done: status=${s01Step3.status} wall=${s01Step3.metrics.wall_ms}ms`);
  }

  report.s01 = {
    threadId: s01Thread.id,
    datasetId: s01Ingest.dataset?.id,
    rawRowCount: s01Ingest.dataset?.rowCount,
    step1: s01Step1,
    step2: s01Step2,
    step3: s01Step3,
  };

  // S-02: Service
  const serviceBuf = await loadFixture("service_invoices.csv");
  const s02Thread = await createThread(db, { workspaceId: ws.id, title: "E2E S-02 Service" });
  await ingestGenericFile({
    workspaceId: ws.id,
    threadId: s02Thread.id,
    userId: ws.ownerId,
    fileName: "service_invoices.csv",
    buffer: serviceBuf,
    skipStorage: true,
  });
  progress("Running S-02 Service");
  report.s02 = await runMeasuredTurn({
    workspaceId: ws.id,
    userId: ws.ownerId,
    threadId: s02Thread.id,
    message: "Hitung pendapatan (jam × tarif) per klien, hanya status selesai.",
  });
  progress(`S-02 done: status=${(report.s02 as { status: string }).status}`);

  // S-03: Clinic XLSX
  progress("Running S-03 Clinic");
  const clinicBuf = await loadFixture("clinic_invoices.xlsx");
  const s03Thread = await createThread(db, { workspaceId: ws.id, title: "E2E S-03 Clinic" });
  await ingestGenericFile({
    workspaceId: ws.id,
    threadId: s03Thread.id,
    userId: ws.ownerId,
    fileName: "clinic_invoices.xlsx",
    buffer: clinicBuf,
    skipStorage: true,
  });
  report.s03 = await runMeasuredTurn({
    workspaceId: ws.id,
    userId: ws.ownerId,
    threadId: s03Thread.id,
    message: "Hitung pendapatan bersih (tarif - diskon) per tindakan untuk pembayaran Lunas.",
  });
  progress(`S-03 done: status=${(report.s03 as { status: string }).status}`);

  // V-09, V-11, V-12: Thread isolation, recipe isolation, cross-chat snapshot copy
  const threadB = await createThread(db, { workspaceId: ws.id, title: "E2E Thread B Isolation" });
  const datasetsInB = await listThreadDatasets(db, ws.id, threadB.id);
  const recipeA = await saveThreadRecipe(db, {
    workspaceId: ws.id,
    threadId: s01Thread.id,
    name: "paid_retail_total",
    description: "Total paid retail amount",
    spec: {
      source: s01Ingest.dataset!.id,
      where: 'status_bayar = "lunas"',
      metrics: [{ name: "total", fn: "sum", column: "jumlah_bersih" }],
    },
    outputColumns: ["total"],
    createdBy: "agent",
  });
  const recipesInA = await listThreadRecipes(db, ws.id, s01Thread.id);
  const recipesInB = await listThreadRecipes(db, ws.id, threadB.id);

  const copied = await db.transaction((tx) =>
    copyDatasetSnapshotToThread(tx, {
      workspaceId: ws.id,
      sourceThreadId: s01Thread.id,
      sourceDatasetId: s01Ingest.dataset!.id,
      targetThreadId: threadB.id,
      createdByUserId: ws.ownerId,
    }),
  );

  report.isolation = {
    v11_datasetsInB_beforeCopy: datasetsInB.length,
    v09_recipesInA: recipesInA.length,
    v09_recipesInB: recipesInB.length,
    v09_recipeA_id: recipeA.id,
    v12_copiedDatasetId: copied?.dataset.id ?? null,
    v12_provenanceParents: copied?.dataset.provenance.parents ?? [],
    v12_copiedRows: copied?.dataset.rowCount ?? 0,
  };

  // V-16: Deterministic Replay (0 LLM calls)
  const replay = await replayThreadSession(db, ws.id, s01Thread.id);
  report.v16_replay = {
    llmCalls: replay.llmCalls,
    messagesCount: replay.messages.length,
    datasetsCount: replay.datasets.length,
    recipesCount: replay.recipes.length,
    revisionsCount: replay.revisions.length,
    hasFinalCanvas: Boolean(replay.finalCanvas),
  };

  // §7 Latency Benchmark: 2 warm-up + 10 measured runs on S-01 step 1 (fresh thread each)
  const benchSamples: Array<
    Record<string, number | string | null> & { runId: string; status: string }
  > = [];
  for (let i = 0; i < 12; i += 1) {
    const bt = await createThread(db, { workspaceId: ws.id, title: `Bench #${i + 1}` });
    await ingestGenericFile({
      workspaceId: ws.id,
      threadId: bt.id,
      userId: ws.ownerId,
      fileName: "retail_income.csv",
      buffer: retailBuf,
      skipStorage: true,
    });
    const res = await runMeasuredTurn({
      workspaceId: ws.id,
      userId: ws.ownerId,
      threadId: bt.id,
      message: "Tampilkan tabel data pencairan ini dan total jumlah bersih untuk semua status.",
    });
    progress(`Bench ${i + 1}/12: status=${res.status} wall=${res.metrics.wall_ms}ms llm=${res.metrics.llm_calls} ttft=${res.metrics.llm_ttft_ms}ms gap=${res.metrics.max_event_gap_ms}ms`);
    if (i >= 2) {
      benchSamples.push({
        runId: res.runId,
        ...res.metrics,
        status: res.status,
      });
    }
  }

  // 2 cache repeat runs on last benchmark thread
  const cacheThread = await createThread(db, { workspaceId: ws.id, title: "Bench Cache Repeat" });
  await ingestGenericFile({
    workspaceId: ws.id,
    threadId: cacheThread.id,
    userId: ws.ownerId,
    fileName: "retail_income.csv",
    buffer: retailBuf,
    skipStorage: true,
  });
  const cacheRun1 = await runMeasuredTurn({
    workspaceId: ws.id,
    userId: ws.ownerId,
    threadId: cacheThread.id,
    message: "Tampilkan tabel data pencairan ini dan total jumlah bersih untuk semua status.",
  });
  const cacheRun2 = await runMeasuredTurn({
    workspaceId: ws.id,
    userId: ws.ownerId,
    threadId: cacheThread.id,
    message: "Tampilkan tabel data pencairan ini dan total jumlah bersih untuk semua status.",
  });

  const pick = (k: keyof (typeof benchSamples)[number]) =>
    benchSamples.map((s) => Number(s[k] ?? 0)).filter((n) => Number.isFinite(n));

  report.benchmark = {
    measuredRuns: benchSamples.length,
    p50: {
      wall_ms: computePercentile(pick("wall_ms"), 50),
      llm_calls: computePercentile(pick("llm_calls"), 50),
      llm_ms: computePercentile(pick("llm_ms"), 50),
      llm_ttft_ms: computePercentile(pick("llm_ttft_ms"), 50),
      tool_ms: computePercentile(pick("tool_ms"), 50),
      db_ms: computePercentile(pick("db_ms"), 50),
      hydrate_count: computePercentile(pick("hydrate_count"), 50),
      tool_calls: computePercentile(pick("tool_calls"), 50),
      max_event_gap_ms: computePercentile(pick("max_event_gap_ms"), 50),
    },
    p95: {
      wall_ms: computePercentile(pick("wall_ms"), 95),
      llm_calls: computePercentile(pick("llm_calls"), 95),
      llm_ms: computePercentile(pick("llm_ms"), 95),
      llm_ttft_ms: computePercentile(pick("llm_ttft_ms"), 95),
      tool_ms: computePercentile(pick("tool_ms"), 95),
      db_ms: computePercentile(pick("db_ms"), 95),
      hydrate_count: computePercentile(pick("hydrate_count"), 95),
      tool_calls: computePercentile(pick("tool_calls"), 95),
      max_event_gap_ms: computePercentile(pick("max_event_gap_ms"), 95),
    },
    samples: benchSamples,
    cacheRepeats: [
      { runId: cacheRun1.runId, metrics: cacheRun1.metrics },
      { runId: cacheRun2.runId, metrics: cacheRun2.metrics },
    ],
  };

  process.stdout.write = origWrite;

  const logEventsSeen = new Set<string>();
  for (const line of capturedLogs) {
    try {
      const parsed = JSON.parse(line) as { event?: string };
      if (parsed.event) logEventsSeen.add(parsed.event);
    } catch {
      // Ignore malformed lines.
    }
  }
  report.logEventsSeen = Array.from(logEventsSeen).sort();
  report.sampleLogs = capturedLogs.slice(0, 12);

  const outPath = path.join(process.cwd(), "fixtures", "e2e-report.json");
  await writeFile(outPath, JSON.stringify(report, null, 2), "utf8");
  console.log("Wrote E2E report to", outPath);
  console.log(
    JSON.stringify(
      {
        s01_step1_status: s01Step1.status,
        s01_step2_interrupted: s01Step2.interrupted,
        s01_step3_status: s01Step3?.status ?? null,
        s02_status: (report.s02 as { status?: string }).status,
        s03_status: (report.s03 as { status?: string }).status,
        isolation: report.isolation,
        v16_replay: report.v16_replay,
        benchmark_p50: (report.benchmark as { p50: unknown }).p50,
        benchmark_p95: (report.benchmark as { p95: unknown }).p95,
        logEventsSeen: report.logEventsSeen,
      },
      null,
      2,
    ),
  );

  await getSqlClient().end({ timeout: 2 });
}

main().catch(async (err) => {
  console.error(err);
  await getSqlClient().end({ timeout: 2 }).catch(() => {});
  process.exit(1);
});
