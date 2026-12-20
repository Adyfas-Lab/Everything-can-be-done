import { AsyncLocalStorage } from "node:async_hooks";
import type {
  AnalysisTemplateId,
  ResolvedCanvasWidget,
} from "@/lib/analysis";
import type {
  QuotaManager,
  QuotaSnapshot,
  UsageTokens,
} from "@/lib/quota";
import type { PlanTask } from "./state";

export type { QuotaSnapshot, UsageTokens };

export type ToolTraceStatus = "running" | "ok" | "rejected" | "error";

export type ToolTraceEntry = {
  traceId: string;
  tool: string;
  argsRingkas: string;
  status: ToolTraceStatus;
  durasiMs?: number;
  ringkasan?: string;
  startedAt: string;
};

export type AgentSseEvent =
  | {
      event: "run_started";
      data: {
        run_id: string;
        thread_id: string;
        mode: "llm" | "mock";
        model?: string;
      };
    }
  | { event: "plan_updated"; data: { steps: PlanTask[] } }
  | {
      event: "tool_started";
      data: {
        trace_id: string;
        tool: string;
        args_ringkas: string;
        started_at: string;
      };
    }
  | {
      event: "tool_finished";
      data: {
        trace_id: string;
        tool: string;
        status: "ok" | "rejected" | "error";
        durasi_ms: number;
        ringkasan: string;
      };
    }
  | {
      event: "canvas_updated";
      data: {
        active_template_id: AnalysisTemplateId;
        widget_ids: string[];
        canvas: ResolvedCanvasWidget[];
      };
    }
  | {
      event: "usage_updated";
      data: {
        run_id: string;
        call: UsageTokens;
        run_total: UsageTokens;
        quota: QuotaSnapshot | null;
      };
    }
  | { event: "message_delta"; data: { teks: string } }
  | { event: "input_required"; data: Record<string, unknown> }
  | { event: "approval_required"; data: Record<string, unknown> }
  | {
      event: "run_completed";
      data: {
        run_id: string;
        status: "completed" | "interrupted" | "failed";
        mode: "llm" | "mock";
        thread_id: string;
        active_template_id: AnalysisTemplateId;
        traces: ToolTraceEntry[];
        usage: UsageTokens;
        error_code?: string;
      };
    }
  | { event: "error"; data: { kode: string; pesan: string } };

type RunTraceContext = {
  emit?: (ev: AgentSseEvent) => void;
  traces: ToolTraceEntry[];
  runId: string;
  userId?: string;
  mode: "message" | "resume";
  quotaManager?: QuotaManager;
  runTotal: UsageTokens;
};

const runContextStorage = new AsyncLocalStorage<RunTraceContext>();

export function runWithTraceContext<T>(
  emitOrOptions:
    | ((ev: AgentSseEvent) => void)
    | undefined
    | {
        emit?: (ev: AgentSseEvent) => void;
        runId?: string;
        userId?: string;
        mode?: "message" | "resume";
        quotaManager?: QuotaManager;
      },
  fn: () => Promise<T>,
): Promise<T> {
  const options =
    typeof emitOrOptions === "function" || emitOrOptions === undefined
      ? { emit: emitOrOptions }
      : emitOrOptions;
  return runContextStorage.run(
    {
      emit: options.emit,
      traces: [],
      runId: options.runId ?? crypto.randomUUID(),
      userId: options.userId,
      mode: options.mode ?? "message",
      quotaManager: options.quotaManager,
      runTotal: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
    },
    fn,
  );
}

export function getRunQuotaContext(): {
  runId: string;
  userId?: string;
  mode: "message" | "resume";
  quotaManager?: QuotaManager;
} | null {
  const ctx = runContextStorage.getStore();
  if (!ctx) return null;
  return {
    runId: ctx.runId,
    userId: ctx.userId,
    mode: ctx.mode,
    quotaManager: ctx.quotaManager,
  };
}

export function addRunUsage(inputTokens: number, outputTokens: number): UsageTokens {
  const ctx = runContextStorage.getStore();
  const callInput = Math.max(0, Math.round(inputTokens));
  const callOutput = Math.max(0, Math.round(outputTokens));
  if (!ctx) {
    return {
      input_tokens: callInput,
      output_tokens: callOutput,
      total_tokens: callInput + callOutput,
    };
  }
  ctx.runTotal.input_tokens += callInput;
  ctx.runTotal.output_tokens += callOutput;
  ctx.runTotal.total_tokens =
    ctx.runTotal.input_tokens + ctx.runTotal.output_tokens;
  return { ...ctx.runTotal };
}

export function getRunUsageTotal(): UsageTokens {
  const ctx = runContextStorage.getStore();
  if (!ctx) {
    return { input_tokens: 0, output_tokens: 0, total_tokens: 0 };
  }
  return { ...ctx.runTotal };
}

export function emitAgentEvent(ev: AgentSseEvent): void {
  runContextStorage.getStore()?.emit?.(ev);
}

export function recordToolStart(entry: ToolTraceEntry): void {
  const ctx = runContextStorage.getStore();
  if (!ctx) return;
  ctx.traces.push(entry);
}

export function recordToolFinish(
  traceId: string,
  status: "ok" | "rejected" | "error",
  durasiMs: number,
  ringkasan: string,
): void {
  const ctx = runContextStorage.getStore();
  if (!ctx) return;
  const target = ctx.traces.find((item) => item.traceId === traceId);
  if (target) {
    target.status = status;
    target.durasiMs = durasiMs;
    target.ringkasan = ringkasan;
  }
}

export function getCurrentRunTraces(): ToolTraceEntry[] {
  return runContextStorage.getStore()?.traces.map((t) => ({ ...t })) ?? [];
}

export function summarizeToolArgs(args: unknown): string {
  if (!args || typeof args !== "object") {
    return "-";
  }
  const entries = Object.entries(args as Record<string, unknown>).filter(
    ([, val]) => val !== undefined && val !== null,
  );
  if (entries.length === 0) {
    return "-";
  }

  const text = entries
    .map(([key, val]) => {
      if (Array.isArray(val)) {
        return `${key}=[${val.length} item]`;
      }
      if (typeof val === "object") {
        return `${key}={...}`;
      }
      return `${key}=${String(val)}`;
    })
    .join(", ");

  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}

export function summarizeToolResult(
  toolName: string,
  serialized: string,
): string {
  try {
    const parsed = JSON.parse(serialized) as Record<string, unknown>;
    if (parsed.ok === false && typeof parsed.error === "string") {
      return parsed.error;
    }

    if (toolName === "perbarui_rencana" && Array.isArray(parsed.tugas)) {
      return `Rencana diperbarui (${parsed.tugas.length} langkah)`;
    }
    if (toolName === "baca_file") {
      const f = parsed.file as { nama?: string; rowCount?: number } | undefined;
      const amb = Array.isArray(parsed.kolomAmbigu) ? parsed.kolomAmbigu.length : 0;
      return `Profil ${f?.nama ?? "file"} (${String(f?.rowCount ?? 0)} baris, ${amb} kolom ambigu)`;
    }
    if (toolName === "petakan_kolom") {
      const hppKosong = Array.isArray(parsed.produkHppKosong)
        ? parsed.produkHppKosong.length
        : 0;
      return `Mapping selesai (${String(parsed.barisMasuk ?? 0)} baris masuk, ${String(parsed.duplikatDihapus ?? 0)} duplikat dihapus, ${hppKosong} HPP kosong)`;
    }
    if (toolName === "simpan_hpp") {
      const updated = Array.isArray(parsed.updated) ? parsed.updated.join(", ") : "";
      return `HPP disimpan untuk: ${updated || "-"}`;
    }
    if (toolName === "muat_data_demo") {
      return `Data demo dimuat (${String(parsed.jumlahBarisPenjualan ?? 0)} baris jual, ${String(parsed.jumlahBarisIncome ?? 0)} income)`;
    }
    if (toolName === "hitung_estimasi_laba") {
      const total = parsed.total as { labaEstimasi?: number } | undefined;
      return `Estimasi laba v${String(parsed.versi ?? 1)} selesai (laba Rp${Number(total?.labaEstimasi ?? 0).toLocaleString("id-ID")})`;
    }
    if (toolName === "cocokkan_income") {
      const total = parsed.total as { selisihTotal?: number } | undefined;
      return `Rekonsiliasi v${String(parsed.versi ?? 1)} selesai (selisih Rp${Number(total?.selisihTotal ?? 0).toLocaleString("id-ID")})`;
    }
    if (toolName === "analisis_bisnis") {
      const tpl = parsed.templateAktif as { nama?: string; id?: string } | undefined;
      return `Template ${tpl?.nama ?? tpl?.id ?? ""} diterapkan ke kanvas`;
    }
    if (toolName === "verifikasi_hasil") {
      const lulus = Boolean(parsed.lulus);
      const count = Array.isArray(parsed.pemeriksaan)
        ? parsed.pemeriksaan.length
        : 0;
      return `Self-check ${String(parsed.jenis ?? "")}: ${lulus ? "lulus" : "perlu dicek"} (${count} pemeriksaan)`;
    }
    if (toolName === "buat_kanvas") {
      return `Kanvas diperbarui (${String(parsed.jumlahWidget ?? 0)} widget)`;
    }
    if (toolName === "ubah_widget") {
      return "Widget kanvas diperbarui";
    }
    if (toolName === "usulkan_tindakan") {
      const act = parsed.action as { preview?: string } | undefined;
      return act?.preview ? `Usulan dibuat: ${act.preview}` : "Usulan tindakan dibuat";
    }
    if (toolName === "terapkan_perubahan") {
      return `Keputusan diterapkan: ${String(parsed.decision ?? "selesai")}`;
    }
    return "Tool selesai dijalankan";
  } catch {
    return "Tool selesai dijalankan";
  }
}
