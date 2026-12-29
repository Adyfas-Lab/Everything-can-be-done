import { createHash } from "node:crypto";
import { tool } from "@langchain/core/tools";
import { interrupt } from "@langchain/langgraph";
import { z } from "zod";
import type { StructuredToolError } from "@/lib/data/types";
import { getDb } from "@/lib/db/client";
import { saveAnswerOnce } from "@/lib/db/repositories/answers";
import { log } from "@/lib/observability/log";
import type { RunSnapshot } from "../snapshot";
import { getRunSnapshot } from "../trace";
import {
  analyzeVarianceTool,
  buildScorecardTool,
  forecastTrendTool,
} from "./analysis";
import {
  configureRecordFlowTool,
  createCanvasTool,
  createWidgetTool,
  deleteCanvasTool,
  deleteWidgetTool,
  inspectCanvasTool,
  linkCanvasesTool,
  listCanvasesTool,
  moveWidgetTool,
  unlinkCanvasesTool,
  updateWidgetTool,
} from "./canvas";
import {
  copyDatasetSnapshotTool,
  createDatasetTool,
  distinctValuesTool,
  listDatasetsTool,
  listRecipesTool,
  profileDatasetTool,
  runQueryTool,
  sampleRowsTool,
  saveRecipeTool,
  updateDataDictionaryTool,
  useRecipeTool,
} from "./datasets";
import { importTabularFileTool } from "./imports";
import { readStringArg, requireContext } from "./shared";

export {
  analyzeVarianceTool,
  buildScorecardTool,
  configureRecordFlowTool,
  copyDatasetSnapshotTool,
  createCanvasTool,
  createDatasetTool,
  createWidgetTool,
  deleteCanvasTool,
  deleteWidgetTool,
  distinctValuesTool,
  forecastTrendTool,
  importTabularFileTool,
  inspectCanvasTool,
  linkCanvasesTool,
  listCanvasesTool,
  listDatasetsTool,
  listRecipesTool,
  moveWidgetTool,
  profileDatasetTool,
  runQueryTool,
  sampleRowsTool,
  saveRecipeTool,
  unlinkCanvasesTool,
  updateDataDictionaryTool,
  updateWidgetTool,
  useRecipeTool,
};

export const updatePlanTool = tool(
  async ({ steps }) => {
    return JSON.stringify({
      ok: true,
      steps: steps.map((s) => ({
        id: s.id,
        judul: s.title,
        status: s.status,
      })),
    });
  },
  {
    name: "update_plan",
    description:
      "Update the UI plan tab checklist. Always batch update_plan with other tool calls in the same turn; never call it alone.",
    schema: z.object({
      steps: z
        .array(
          z.object({
            id: z.string().min(1),
            title: z.string().min(1).max(160),
            status: z.enum(["pending", "in_progress", "done", "blocked"]),
          }),
        )
        .min(1)
        .max(12),
    }),
  },
);

export const requestDecisionTool = tool(
  async ({ kind, question, reason, options, impact, target }) => {
    const { workspaceId, threadId, actorId, snapshot } = requireContext();
    if (kind === "approval" && target && snapshot.canvases.has(target))
      return JSON.stringify({
        ok: false,
        code: "VALIDATION_ERROR",
        message:
          "Specify the operation and target. For deletion use delete_canvas:<canvas UUID>.",
      });
    const deletion =
      kind === "approval" && target?.startsWith("delete_canvas:")
        ? snapshot.canvases.get(target.slice("delete_canvas:".length))
        : undefined;
    if (
      kind === "approval" &&
      target?.startsWith("delete_canvas:") &&
      !deletion
    )
      return JSON.stringify({
        ok: false,
        code: "NOT_FOUND",
        message: "Pilih kanvas yang masih tersedia.",
      });
    const ids = [...snapshot.components.values()]
      .filter((c) => c.canvasId === deletion?.id)
      .map((c) => c.id)
      .sort();
    const scope = deletion
      ? createHash("sha256")
          .update(
            JSON.stringify([
              workspaceId,
              threadId,
              actorId,
              target,
              deletion.name,
              ids,
            ]),
          )
          .digest("hex")
      : undefined;
    if (deletion) {
      question = "Hapus kanvas “" + deletion.name + "”?";
      reason =
        "Kanvas dan " + ids.length + " komponen di dalamnya akan dihapus.";
      impact = { summary: "Data sumber dan kanvas lain tetap tersedia." };
    }
    let decisionId = `dec_${crypto.randomUUID()}`;

    log.info("decision.requested", {
      decision_id: decisionId,
      kind,
      options_count: options?.length ?? 0,
      target: target ?? null,
    });

    const payload = {
      scope,
      decision_id: decisionId,
      kind,
      question,
      reason,
      ...(options?.length ? { options } : {}),
      ...(impact ? { impact } : {}),
      ...(target ? { target } : {}),
    };

    const rawAnswer = interrupt(payload);
    const confirmed = rawAnswer as {
      decision_id?: string;
      target?: string;
      scope?: string;
      approved?: boolean;
      decision?: string;
    };
    if (kind === "approval") {
      if (
        !confirmed?.decision_id ||
        confirmed.target !== target ||
        confirmed.scope !== scope
      ) {
        return JSON.stringify({
          ok: false,
          code: "VALIDATION_ERROR",
          decisionResult:
            "Persetujuan sudah tidak sesuai dengan kondisi kanvas. Tidak ada perubahan.",
        });
      }
      decisionId = confirmed.decision_id;
    }
    const parsedAnswer: { answer: unknown; approved?: boolean; note?: string } =
      kind === "approval"
        ? { answer: confirmed.decision, approved: confirmed.approved === true }
        : typeof rawAnswer === "object" &&
            rawAnswer !== null &&
            "answer" in rawAnswer
          ? (rawAnswer as {
              answer: unknown;
              approved?: boolean;
              note?: string;
            })
          : { answer: rawAnswer };

    const approved =
      typeof parsedAnswer.approved === "boolean"
        ? parsedAnswer.approved
        : parsedAnswer.answer === true ||
          String(parsedAnswer.answer).toLowerCase() === "approve" ||
          String(parsedAnswer.answer).toLowerCase() === "setuju";

    if (kind === "approval" && target && approved) {
      snapshot.approvedTargets.add(target);
    }

    const saved = await saveAnswerOnce(getDb(), {
      workspaceId,
      threadId,
      questionId: decisionId,
      field: kind,
      answer: parsedAnswer.answer,
      answeredBy: actorId || null,
    });
    if (deletion && target) {
      if (saved.existed || !approved) {
        snapshot.approvedTargets.delete(target);
        return JSON.stringify({
          ok: true,
          decisionResult: saved.existed
            ? "Keputusan sudah diproses."
            : "Penghapusan dibatalkan. Kanvas tetap tersedia.",
        });
      }
      const args = { canvas_id: deletion.id };
      const guard = validateToolCall("delete_canvas", args, snapshot);
      if (guard) return JSON.stringify(guard);
      try {
        const result = JSON.parse(String(await deleteCanvasTool.invoke(args)));
        if (!result.ok) throw new Error("Canvas removal rejected");
        return JSON.stringify({
          ok: true,
          decisionResult:
            "Kanvas “" +
            deletion.name +
            "” dan " +
            result.removed_component_count +
            " komponennya telah dihapus. Data sumber dan kanvas lain tetap tersedia.",
        });
      } catch (error) {
        log.error("canvas.delete", {
          error: String(error),
          canvas_id: deletion.id,
        });
        return JSON.stringify({
          ok: false,
          decisionResult:
            "Penghapusan belum dapat dikonfirmasi. Muat ulang kanvas untuk memeriksa hasilnya.",
        });
      } finally {
        snapshot.approvedTargets.delete(target);
      }
    }
    log.info("decision.answered", {
      decision_id: decisionId,
      kind,
      approved: kind === "approval" ? approved : null,
    });

    return JSON.stringify({
      ok: true,
      decision_id: decisionId,
      kind,
      answer: parsedAnswer.answer,
      ...(kind === "approval" ? { approved } : {}),
      ...(parsedAnswer.note ? { note: parsedAnswer.note } : {}),
    });
  },
  {
    name: "request_decision",
    description:
      "Pause execution to ask the user a clarifying question, request missing input data, or obtain approval before a destructive change. Provide 2-3 clear options with one marked recommended when applicable.",
    schema: z.object({
      kind: z.enum(["question", "input_data", "approval"]),
      question: z.string().min(1).max(500),
      reason: z.string().min(1).max(500),
      options: z
        .array(
          z.object({
            label: z.string().min(1).max(120),
            value: z.union([z.string(), z.number(), z.boolean()]),
            recommended: z.boolean().optional(),
          }),
        )
        .max(5)
        .optional(),
      impact: z
        .object({
          summary: z.string().max(400),
          diff: z.unknown().optional(),
        })
        .optional(),
      target: z.string().max(200).optional(),
    }),
  },
);

export const AGENT_TOOLS = [
  listDatasetsTool,
  profileDatasetTool,
  sampleRowsTool,
  distinctValuesTool,
  createDatasetTool,
  runQueryTool,
  listRecipesTool,
  saveRecipeTool,
  useRecipeTool,
  updateDataDictionaryTool,
  copyDatasetSnapshotTool,
  listCanvasesTool,
  createCanvasTool,
  deleteCanvasTool,
  createWidgetTool,
  updateWidgetTool,
  deleteWidgetTool,
  moveWidgetTool,
  linkCanvasesTool,
  unlinkCanvasesTool,
  updatePlanTool,
  requestDecisionTool,
  buildScorecardTool,
  analyzeVarianceTool,
  forecastTrendTool,
  inspectCanvasTool,
  configureRecordFlowTool,
  importTabularFileTool,
] as const;

export type AgentTool = (typeof AGENT_TOOLS)[number];

export const TOOLS_BY_NAME = new Map<string, AgentTool>(
  AGENT_TOOLS.map((item) => [item.name, item]),
);

export const TOOL_ALLOWLIST = new Set<string>(TOOLS_BY_NAME.keys());

export const READ_ONLY_TOOLS = new Set<string>([
  "list_datasets",
  "profile_dataset",
  "sample_rows",
  "distinct_values",
  "list_recipes",
  "list_canvases",
  "inspect_canvas",
]);

export const APPROVAL_GATED_TOOLS = new Set<string>(["delete_canvas"]);

// Validates tool allowlist, snapshot reference existence, and approval invariants only (no domain guards).
export function validateToolCall(
  toolName: string,
  args: unknown,
  snapshot: RunSnapshot | null = getRunSnapshot(),
): StructuredToolError | null {
  if (!TOOL_ALLOWLIST.has(toolName)) {
    return {
      ok: false,
      code: "NOT_FOUND",
      field: toolName,
      message: `Tool "${toolName}" is not registered.`,
    };
  }

  if (!snapshot) return null;
  if (
    toolName === "create_widget" &&
    ["table", "input_field"].includes(readStringArg(args, "type") ?? "")
  ) {
    const same = [...snapshot.components.values()].find(
      (w) =>
        w.canvasId === readStringArg(args, "canvas_id") &&
        w.componentType === readStringArg(args, "type") &&
        (w.title.trim().toLowerCase() ===
          readStringArg(args, "title")?.trim().toLowerCase() ||
          (w.componentType === "table" &&
            w.datasetId === readStringArg(args, "dataset_id"))),
    );
    if (same)
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        field: "widget_id",
        message: "Gunakan komponen yang sudah tersedia.",
        suggestions: [same.id],
      };
  }

  if (
    toolName === "profile_dataset" ||
    toolName === "sample_rows" ||
    toolName === "distinct_values" ||
    toolName === "update_data_dictionary"
  ) {
    const datasetId = readStringArg(args, "dataset_id");
    if (datasetId && !snapshot.datasets.has(datasetId)) {
      return {
        ok: false,
        code: "DATASET_NOT_FOUND",
        field: datasetId,
        message: `Dataset "${datasetId}" not found in this thread.`,
      };
    }
  }

  if (toolName === "use_recipe") {
    const recipeId = readStringArg(args, "recipe_id");
    if (recipeId && !snapshot.recipes.has(recipeId)) {
      return {
        ok: false,
        code: "RECIPE_NOT_FOUND",
        field: recipeId,
        message: `Recipe "${recipeId}" not found in this thread.`,
      };
    }
  }

  if (toolName === "create_widget" || toolName === "delete_canvas") {
    const canvasId = readStringArg(args, "canvas_id");
    if (canvasId && !snapshot.canvases.has(canvasId)) {
      return {
        ok: false,
        code: "NOT_FOUND",
        field: canvasId,
        message: `Canvas "${canvasId}" not found in this workspace.`,
      };
    }
    if (
      toolName === "delete_canvas" &&
      canvasId &&
      !snapshot.approvedTargets.has(`delete_canvas:${canvasId}`)
    ) {
      return {
        ok: false,
        code: "APPROVAL_REQUIRED",
        field: canvasId,
        message: `Deleting canvas "${canvasId}" requires prior approval via request_decision(kind="approval", target="delete_canvas:${canvasId}").`,
      };
    }
  }

  if (
    toolName === "update_widget" ||
    toolName === "delete_widget" ||
    toolName === "move_widget"
  ) {
    const widgetId = readStringArg(args, "widget_id");
    if (widgetId && !snapshot.components.has(widgetId)) {
      return {
        ok: false,
        code: "NOT_FOUND",
        field: widgetId,
        message: `Widget "${widgetId}" not found in this workspace.`,
      };
    }
  }

  if (toolName === "link_canvases") {
    const srcId = readStringArg(args, "source_widget_id");
    const tgtId = readStringArg(args, "target_widget_id");
    if (srcId && !snapshot.components.has(srcId)) {
      return {
        ok: false,
        code: "NOT_FOUND",
        field: srcId,
        message: `Source widget "${srcId}" not found.`,
      };
    }
    if (tgtId && !snapshot.components.has(tgtId)) {
      return {
        ok: false,
        code: "NOT_FOUND",
        field: tgtId,
        message: `Target widget "${tgtId}" not found.`,
      };
    }
  }

  if (toolName === "unlink_canvases") {
    const linkId = readStringArg(args, "link_id");
    if (linkId && !snapshot.links.has(linkId)) {
      return {
        ok: false,
        code: "NOT_FOUND",
        field: linkId,
        message: `Link "${linkId}" not found.`,
      };
    }
  }

  return null;
}

export function getPhaseLabelForTool(toolName: string): string {
  if (READ_ONLY_TOOLS.has(toolName)) return "Membaca data yang tersedia";
  if (
    toolName === "run_query" ||
    toolName === "use_recipe" ||
    toolName === "build_scorecard" ||
    toolName === "analyze_variance" ||
    toolName === "forecast_trend"
  ) {
    return "Menghitung hasil analisis";
  }
  if (toolName === "create_canvas") return "Menyiapkan kanvas baru";
  if (toolName === "delete_canvas") return "Menghapus kanvas";
  if (toolName === "create_widget") return "Menambahkan komponen ke kanvas";
  if (toolName === "update_widget") return "Memperbarui komponen kanvas";
  if (toolName === "delete_widget") return "Menghapus komponen kanvas";
  if (toolName === "move_widget") return "Menata ulang komponen kanvas";
  if (toolName === "link_canvases") return "Menghubungkan komponen kanvas";
  if (toolName === "unlink_canvases") return "Melepas hubungan komponen";
  if (toolName === "save_recipe") return "Menyimpan resep analisis";
  if (toolName === "create_dataset") return "Menyiapkan data hasil olahan";
  if (toolName === "configure_record_flow") return "Menyiapkan alur form data";
  if (toolName === "import_tabular_file") return "Memproses file tabel";
  if (toolName === "request_decision") return "Menunggu persetujuan Anda";
  return "Memproses permintaan";
}
