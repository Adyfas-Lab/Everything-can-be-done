import { config } from "dotenv";
config({ path: ".env.local" });
process.env.ATHENA_LOG_LEVEL = "debug";

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { invokeAgent } from "../lib/agent";
import { getDb, getSqlClient } from "../lib/db/client";
import { createThread } from "../lib/db/repositories/threads";
import { workspaces } from "../lib/db/schema";
import { computePercentile } from "../lib/observability/metrics";

async function main() {
  const db = getDb();
  const [ws] = await db.select().from(workspaces).limit(1);
  if (!ws) {
    throw new Error("No workspace found in database for baseline run.");
  }

  const prompt = "Tampilkan ringkasan total penjualan per produk berdasarkan data yang tersedia.";
  const runs: Array<{
    runId: string;
    wallMs: number;
    hydrateCount: number;
    hydrateMs: number;
    toolCalls: number;
    toolMs: number;
    inputTokens: number;
    outputTokens: number;
    status: string;
    error?: string;
  }> = [];

  const origWrite = process.stdout.write.bind(process.stdout);
  let activeHydrateCount = 0;
  let activeHydrateMs = 0;

  process.stdout.write = ((chunk: string | Uint8Array, ...args: unknown[]) => {
    const text = typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith("{")) continue;
      try {
        const obj = JSON.parse(line) as { event?: string; duration_ms?: number };
        if (obj.event === "workspace.hydrated") {
          activeHydrateCount += 1;
          activeHydrateMs += Number(obj.duration_ms ?? 0);
        }
      } catch {
        // Ignore non-JSON log lines.
      }
    }
    return (origWrite as (...a: unknown[]) => boolean)(chunk, ...args);
  }) as typeof process.stdout.write;

  const sampleCount = 3;
  for (let i = 0; i < sampleCount; i += 1) {
    const thread = await createThread(db, {
      workspaceId: ws.id,
      title: `M0 Baseline #${i + 1}`,
    });
    const runId = crypto.randomUUID();
    const sql = getSqlClient();
    await sql`
      insert into agent_runs (id, workspace_id, thread_id, user_id, mode, model, status, tokens_in, tokens_out, started_at)
      values (${runId}, ${ws.id}, ${thread.id}, ${ws.ownerId}, 'message', ${process.env.DEEPSEEK_MODEL ?? "deepseek-chat"}, 'running', 0, 0, now())
    `;

    activeHydrateCount = 0;
    activeHydrateMs = 0;
    const startMs = performance.now();
    try {
      const result = await invokeAgent({
        runId,
        userId: ws.ownerId,
        workspaceId: ws.id,
        threadId: thread.id,
        message: prompt,
      });
      const wallMs = Math.round(performance.now() - startMs);
      const toolMs = result.metrics.tool_ms;
      await sql`
        update agent_runs
        set status = ${result.interrupted ? "interrupted" : result.status},
            tokens_in = ${result.usage.input_tokens},
            tokens_out = ${result.usage.output_tokens},
            metrics = ${JSON.stringify(result.metrics)}::jsonb,
            finished_at = now()
        where id = ${runId}
      `;
      runs.push({
        runId,
        wallMs,
        hydrateCount: result.metrics.hydrate_count,
        hydrateMs: result.metrics.db_ms,
        toolCalls: result.metrics.tool_calls,
        toolMs,
        inputTokens: result.usage.input_tokens,
        outputTokens: result.usage.output_tokens,
        status: result.interrupted ? "interrupted" : result.status,
      });
    } catch (err) {
      const wallMs = Math.round(performance.now() - startMs);
      const msg = err instanceof Error ? err.message : String(err);
      await sql`
        update agent_runs
        set status = 'failed', error_code = 'BASELINE_ERROR', error_message = ${msg.slice(0, 500)}, finished_at = now()
        where id = ${runId}
      `;
      runs.push({
        runId,
        wallMs,
        hydrateCount: activeHydrateCount,
        hydrateMs: activeHydrateMs,
        toolCalls: 0,
        toolMs: 0,
        inputTokens: 0,
        outputTokens: 0,
        status: "failed",
        error: msg,
      });
    }
    await db.select({ id: workspaces.id }).from(workspaces).where(eq(workspaces.id, ws.id)).limit(1);
  }

  process.stdout.write = origWrite;

  const walls = runs.map((r) => r.wallMs);
  const hyds = runs.map((r) => r.hydrateCount);
  const hydMs = runs.map((r) => r.hydrateMs);
  const tools = runs.map((r) => r.toolCalls);
  const toolMsArr = runs.map((r) => r.toolMs);
  const inTok = runs.map((r) => r.inputTokens);
  const outTok = runs.map((r) => r.outputTokens);

  const md = [
    "# Baseline M0 (Before Generic Agent Overhaul)",
    "",
    `- Date: ${new Date().toISOString()}`,
    `- Commit base: \`1a5e3bb\``,
    `- Model: \`${process.env.DEEPSEEK_MODEL ?? "deepseek-chat"}\``,
    `- Mode: \`${process.env.DEEPSEEK_API_KEY ? "llm" : "mock"}\``,
    `- Prompt: \`${prompt}\``,
    `- Runs: ${runs.length}`,
    "",
    "## Summary (p50 / p95)",
    "",
    "| Metric | p50 | p95 |",
    "|---|---:|---:|",
    `| \`wall_ms\` | ${computePercentile(walls, 50)} | ${computePercentile(walls, 95)} |`,
    `| \`hydrate_count\` | ${computePercentile(hyds, 50)} | ${computePercentile(hyds, 95)} |`,
    `| \`db_ms\` (hydration sum) | ${computePercentile(hydMs, 50)} | ${computePercentile(hydMs, 95)} |`,
    `| \`tool_calls\` | ${computePercentile(tools, 50)} | ${computePercentile(tools, 95)} |`,
    `| \`tool_ms\` | ${computePercentile(toolMsArr, 50)} | ${computePercentile(toolMsArr, 95)} |`,
    `| \`prompt_tokens\` | ${computePercentile(inTok, 50)} | ${computePercentile(inTok, 95)} |`,
    `| \`completion_tokens\` | ${computePercentile(outTok, 50)} | ${computePercentile(outTok, 95)} |`,
    "",
    "## Per-Run Measurements",
    "",
    "| # | run_id | status | wall_ms | hydrate_count | hydrate_ms | tool_calls | tool_ms | tokens_in | tokens_out | error |",
    "|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|",
    ...runs.map(
      (r, idx) =>
        `| ${idx + 1} | \`${r.runId}\` | ${r.status} | ${r.wallMs} | ${r.hydrateCount} | ${r.hydrateMs} | ${r.toolCalls} | ${r.toolMs} | ${r.inputTokens} | ${r.outputTokens} | ${r.error ?? "-"} |`,
    ),
    "",
    "Note: pre-redesign `agentNode` uses non-streaming `model.invoke` so `llm_ttft_ms` equals full LLM call duration and was not streamed to clients.",
    "",
  ].join("\n");

  const outPath = path.join(process.cwd(), "..", "docs", "Athena-Fix", "BASELINE-M0.md");
  await writeFile(outPath, md, "utf8");
  console.log("Wrote baseline report to", outPath);
  console.log(JSON.stringify({ summary: { wall_p50: computePercentile(walls, 50), wall_p95: computePercentile(walls, 95), hydrate_p50: computePercentile(hyds, 50), hydrate_p95: computePercentile(hyds, 95) }, runs }));
  await getSqlClient().end({ timeout: 2 });
}

main().catch(async (err) => {
  console.error(err);
  await getSqlClient().end({ timeout: 2 }).catch(() => {});
  process.exit(1);
});
