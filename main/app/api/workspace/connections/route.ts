import { z } from "zod";
import { readJsonBodyWithLimit } from "@/app/api/_lib/body";
import { checkSameOrigin, requireUser } from "@/lib/auth/server";
import { apiErrorToResponse, jsonError } from "@/lib/api-error";
import { getDb } from "@/lib/db/client";
import { resolveAccountContext } from "@/lib/db/services/account";
import { getOwnedThread } from "@/lib/db/repositories/threads";
import { loadRunSnapshot } from "@/lib/agent/snapshot";
import { writableSources } from "@/lib/data/record-source";
import { configureRecordFlowService } from "@/lib/db/services/forms";
const id = z.string().uuid();
const schema = z.object({
  threadId: id,
  inputs: z.array(id).min(1).max(30),
  target: id,
  save: z
    .object({
      source: id,
      version: z.number().int(),
      rowCount: z.number().int(),
      mode: z.enum(["keep", "replace"]),
      columns: z.array(z.string().min(1).max(64)).max(30),
    })
    .optional(),
});
export async function POST(request: Request) {
  try {
    checkSameOrigin(request);
    const user = await requireUser(),
      { workspaceId, limits } = await resolveAccountContext(user),
      db = getDb();
    const rawBody = await readJsonBodyWithLimit(request, 64 * 1024);
    if (!rawBody.ok) return rawBody.response;
    const parsed = schema.safeParse(rawBody.data);
    if (!parsed.success || !limits.isActive)
      return jsonError("VALIDATION_ERROR", "Periksa pilihan.", 400);
    const { threadId, inputs, target, save } = parsed.data;
    if (!(await getOwnedThread(db, workspaceId, threadId)))
      return jsonError("THREAD_NOT_FOUND", "Percakapan tidak ditemukan.", 404);
    const state = await loadRunSnapshot(db, workspaceId, threadId);
    const frame = state.components.get(inputs[0])?.canvasId;
    const dataset = state.components.get(target)?.datasetId;
    if (
      !frame ||
      !dataset ||
      inputs.includes(target) ||
      new Set(inputs).size !== inputs.length ||
      inputs.some((i) => {
        const w = state.components.get(i);
        return (
          !w ||
          w.canvasId !== frame ||
          w.componentType !== "input_field" ||
          w.props.input_type === "file"
        );
      })
    )
      return jsonError(
        "VALIDATION_ERROR",
        "Pilih bidang masukan dari satu kanvas dan satu tabel atau grafik tujuan.",
        400,
      );
    const forms = [...state.forms.values()].filter((f) =>
      f.inputs.some((i) => inputs.includes(i.componentId)),
    );
    if (forms.length > 1)
      return jsonError("VALIDATION_ERROR", "Pilih satu formulir saja.", 400);
    const sources = writableSources(dataset, state.datasets);
    if (!sources.length)
      return jsonError("VALIDATION_ERROR", "Sumber asli tidak tersedia.", 400);
    if (!save)
      return Response.json({
        sources: sources.map((id) => {
          const d = state.datasets.get(id)!;
          return {
            id,
            name: d.name,
            version: d.version,
            rowCount: d.rowCount,
            columns: d.columns.map((c) => c.name),
          };
        }),
      });
    if (
      !sources.includes(save.source) ||
      save.columns.length !== inputs.length ||
      new Set(save.columns).size !== inputs.length
    )
      return jsonError(
        "VALIDATION_ERROR",
        "Periksa kembali pemetaan kolom.",
        400,
      );
    const result = await configureRecordFlowService({
      workspaceId,
      actorId: user.id,
      canvasId: frame,
      formId: forms[0]?.id,
      choices: {
        [save.source]: {
          version: save.version,
          rowCount: save.rowCount,
          mode: save.mode,
        },
      },
      bindings: inputs.map((input_widget_id, i) => ({
        input_widget_id,
        target_table_widget_id: target,
        target_column: save.columns[i],
        sourceId: save.source,
      })),
    });
    return Response.json({ ok: true, id: result.form_id });
  } catch (e) {
    return apiErrorToResponse(e);
  }
}
