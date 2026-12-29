import { retryDbRead } from "@/lib/db/retry-read";
import { canvases } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { resolveFollowup } from "@/lib/db/repositories/runs";
import { z } from "zod";
import { apiErrorToResponse, AppApiError, jsonError } from "@/lib/api-error";
import { checkSameOrigin, requireUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { getOwnedThread } from "@/lib/db/repositories/threads";
import { resolveAccountContext } from "@/lib/db/services/account";
import { FileInputRefSchema, type InputFieldValue } from "@/lib/ai-ui/schemas";
import {
  decidePendingActionService,
  undoAuditEntryService,
} from "@/lib/db/services/approvals";
import {
  saveLayoutService,
  setInputValueService,
} from "@/lib/db/services/canvas";
import {
  importRecordsService,
  submitFormService,
} from "@/lib/db/services/forms";
import { loadWorkspaceSnapshot } from "@/lib/db/services/workspace";

const MAX_WORKSPACE_POST_BYTES = 64 * 1024;
const ThreadIdSchema = z.string().uuid();

async function resolveThreadScope(
  workspaceId: string,
  rawThreadId: string | undefined,
): Promise<string | null | undefined> {
  if (!rawThreadId) return undefined;
  const parsed = ThreadIdSchema.safeParse(rawThreadId);
  if (!parsed.success) return null;
  const owned = await getOwnedThread(getDb(), workspaceId, parsed.data);
  return owned ? owned.id : null;
}

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const requestedWorkspaceId =
      searchParams.get("workspaceId")?.trim() || undefined;
    const requestedThreadId = searchParams.get("threadId")?.trim() || undefined;
    const context = await resolveAccountContext(user, requestedWorkspaceId);
    const snapshot = await retryDbRead(async () => {
      const threadId = await resolveThreadScope(
        context.workspaceId,
        requestedThreadId,
      );
      return loadWorkspaceSnapshot(context.workspaceId, { threadId });
    });
    return Response.json(snapshot);
  } catch (err) {
    return apiErrorToResponse(err);
  }
}

const DecideActionSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  threadId: z.string().min(1).optional(),
  action: z.literal("decide_action"),
  actionId: z.string().uuid(),
  decision: z.enum(["setuju", "ubah", "tolak"]),
  parameterFinal: z
    .record(z.string(), z.union([z.string(), z.number()]))
    .optional(),
  catatan: z.string().optional(),
});

const UndoAuditSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  threadId: z.string().min(1).optional(),
  action: z.literal("undo_audit"),
  auditId: z.string().uuid(),
});

const SaveLayoutSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  threadId: z.string().min(1).optional(),
  action: z.literal("save_layout"),
  canvasId: z.string().uuid(),
  order: z.array(z.string().uuid()),
});

const SetInputValueSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  threadId: z.string().min(1).optional(),
  action: z.literal("set_input_value"),
  componentId: z.string().uuid(),
  value: z.union([
    z.number().finite(),
    z.string(),
    z.boolean(),
    FileInputRefSchema,
    z.null(),
  ]),
});

const SubmitFormSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  threadId: z.string().min(1).optional(),
  action: z.literal("submit_form"),
  canvasId: z.string().uuid(),
  formId: z.string().uuid(),
  idempotencyKey: z.string().uuid(),
  values: z.record(z.string(), z.unknown()),
});

const ImportRecordsSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  threadId: z.string().min(1).optional(),
  action: z.literal("import_records"),
  formId: z.string().uuid(),
  datasetId: z.string().uuid(),
  fileId: z.string().uuid(),
  mode: z.enum(["preview", "commit"]),
  idempotencyKey: z.string().uuid().optional(),
  mapping: z
    .array(
      z.object({
        source: z.string().min(1),
        target: z.string().min(1),
      }),
    )
    .min(1)
    .max(40),
});

const WorkspacePostSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("dismiss_run"),
    threadId: z.string().uuid(),
    workspaceId: z.string().uuid(),
    runId: z.string().uuid(),
  }),
  DecideActionSchema,
  UndoAuditSchema,
  SaveLayoutSchema,
  SaveLayoutSchema.omit({ order: true }).extend({
    action: z.literal("move_frame"),
    threadId: z.string().uuid(),
    x: z.number().int().min(-100000).max(100000),
    y: z.number().int().min(-100000).max(100000),
  }),
  SetInputValueSchema,
  SubmitFormSchema,
  ImportRecordsSchema,
]);

export async function POST(request: Request) {
  try {
    checkSameOrigin(request);
  } catch (err) {
    return apiErrorToResponse(err);
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return jsonError("INVALID_JSON", "Invalid JSON body.", 400);
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_WORKSPACE_POST_BYTES) {
    return jsonError("VALIDATION_ERROR", "Payload exceeds maximum 64 KB.", 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonError("INVALID_JSON", "Invalid JSON body.", 400);
  }

  const parsed = WorkspacePostSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Invalid payload.",
      400,
      parsed.error.flatten(),
    );
  }

  try {
    const user = await requireUser();
    const context = await resolveAccountContext(user, parsed.data.workspaceId);
    const threadScope = await resolveThreadScope(
      context.workspaceId,
      parsed.data.threadId,
    );

    if (!context.limits.isActive) {
      throw new AppApiError("ACCOUNT_INACTIVE", "Account is inactive.", 403);
    }

    if (parsed.data.action === "dismiss_run") {
      const { threadId, runId } = parsed.data;
      await getDb().transaction((tx) =>
        resolveFollowup(tx, threadId, user.id, { runId, action: "dismiss" }),
      );
      return Response.json({ ok: true });
    }
    if (parsed.data.action === "decide_action") {
      await decidePendingActionService({
        workspaceId: context.workspaceId,
        actorId: user.id,
        actionId: parsed.data.actionId,
        decision: parsed.data.decision,
        parameterFinal: parsed.data.parameterFinal,
        catatan: parsed.data.catatan,
        mode: "http",
      });
      return Response.json(
        await loadWorkspaceSnapshot(context.workspaceId, {
          threadId: threadScope,
        }),
      );
    }

    if (parsed.data.action === "move_frame") {
      const { canvasId, x, y } = parsed.data;
      if (!threadScope)
        return jsonError(
          "VALIDATION_ERROR",
          "Percakapan tidak ditemukan.",
          404,
        );
      const [frame] = await getDb()
        .update(canvases)
        .set({ offsetX: x, offsetY: y, updatedAt: new Date() })
        .where(
          and(
            eq(canvases.workspaceId, context.workspaceId),
            eq(canvases.threadId, threadScope),
            eq(canvases.id, canvasId),
          ),
        )
        .returning({ id: canvases.id });
      if (!frame)
        return jsonError("CANVAS_NOT_FOUND", "Kanvas tidak ditemukan.", 404);
      return Response.json(
        await loadWorkspaceSnapshot(context.workspaceId, {
          threadId: threadScope,
        }),
      );
    }
    if (parsed.data.action === "save_layout") {
      await saveLayoutService({
        workspaceId: context.workspaceId,
        actorId: user.id,
        canvasId: parsed.data.canvasId,
        order: parsed.data.order,
      });
      return Response.json(
        await loadWorkspaceSnapshot(context.workspaceId, {
          threadId: threadScope,
        }),
      );
    }

    if (parsed.data.action === "set_input_value") {
      await setInputValueService({
        workspaceId: context.workspaceId,
        actorId: user.id,
        componentId: parsed.data.componentId,
        value: parsed.data.value as InputFieldValue,
      });
      return Response.json(
        await loadWorkspaceSnapshot(context.workspaceId, {
          threadId: threadScope,
        }),
      );
    }

    if (parsed.data.action === "submit_form") {
      const submission = await submitFormService({
        workspaceId: context.workspaceId,
        actorId: user.id,
        canvasId: parsed.data.canvasId,
        formId: parsed.data.formId,
        idempotencyKey: parsed.data.idempotencyKey,
        values: parsed.data.values,
      });
      const snapshot = await loadWorkspaceSnapshot(context.workspaceId, {
        threadId: threadScope,
      });
      return Response.json({ ...snapshot, submission });
    }

    if (parsed.data.action === "import_records") {
      const importResult = await importRecordsService({
        workspaceId: context.workspaceId,
        actorId: user.id,
        formId: parsed.data.formId,
        datasetId: parsed.data.datasetId,
        fileId: parsed.data.fileId,
        mode: parsed.data.mode,
        idempotencyKey: parsed.data.idempotencyKey,
        mapping: parsed.data.mapping,
      });
      if (parsed.data.mode === "preview") {
        return Response.json({ importResult });
      }
      const snapshot = await loadWorkspaceSnapshot(context.workspaceId, {
        threadId: threadScope,
      });
      return Response.json({ ...snapshot, importResult });
    }

    await undoAuditEntryService({
      workspaceId: context.workspaceId,
      actorId: user.id,
      auditId: parsed.data.auditId,
    });
    return Response.json(
      await loadWorkspaceSnapshot(context.workspaceId, {
        threadId: threadScope,
      }),
    );
  } catch (err) {
    return apiErrorToResponse(err);
  }
}
