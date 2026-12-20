import { z } from "zod";
import { apiErrorToResponse, AppApiError, jsonError } from "@/lib/api-error";
import { checkSameOrigin, requireUser } from "@/lib/auth/server";
import { resolveAccountContext } from "@/lib/db/services/account";
import {
  decidePendingActionService,
  undoAuditEntryService,
} from "@/lib/db/services/approvals";
import {
  saveLayoutService,
  setInputValueService,
} from "@/lib/db/services/canvas";
import {
  loadWorkspaceSnapshot,
  seedDemoAction,
} from "@/lib/db/services/workspace";

const MAX_WORKSPACE_POST_BYTES = 64 * 1024;

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const requestedWorkspaceId =
      searchParams.get("workspaceId")?.trim() || undefined;
    const context = await resolveAccountContext(user, requestedWorkspaceId);
    const snapshot = await loadWorkspaceSnapshot(context.workspaceId);
    return Response.json(snapshot);
  } catch (err) {
    return apiErrorToResponse(err);
  }
}

const SeedDemoSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  action: z.literal("seed_demo"),
});

const DecideActionSchema = z.object({
  workspaceId: z.string().min(1).optional(),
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
  action: z.literal("undo_audit"),
  auditId: z.string().uuid(),
});

const SaveLayoutSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  action: z.literal("save_layout"),
  canvasId: z.string().uuid(),
  order: z.array(z.string().uuid()),
});

const SetInputValueSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  action: z.literal("set_input_value"),
  componentId: z.string().uuid(),
  value: z.union([z.number().finite(), z.string(), z.null()]),
});

const WorkspacePostSchema = z.discriminatedUnion("action", [
  SeedDemoSchema,
  DecideActionSchema,
  UndoAuditSchema,
  SaveLayoutSchema,
  SetInputValueSchema,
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
    return jsonError("INVALID_JSON", "Body JSON tidak valid.", 400);
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_WORKSPACE_POST_BYTES) {
    return jsonError(
      "VALIDATION_ERROR",
      "Ukuran payload melebihi batas maksimum 64 KB.",
      413,
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonError("INVALID_JSON", "Body JSON tidak valid.", 400);
  }

  const parsed = WorkspacePostSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Payload tidak valid.",
      400,
      parsed.error.flatten(),
    );
  }

  try {
    const user = await requireUser();
    const context = await resolveAccountContext(user, parsed.data.workspaceId);

    if (!context.limits.isActive) {
      throw new AppApiError(
        "ACCOUNT_INACTIVE",
        "Akun tidak aktif. Hubungi admin untuk mengaktifkan kembali.",
        403,
      );
    }

    if (parsed.data.action === "seed_demo") {
      await seedDemoAction({
        workspaceId: context.workspaceId,
        actorId: user.id,
      });
      return Response.json(await loadWorkspaceSnapshot(context.workspaceId));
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
      return Response.json(await loadWorkspaceSnapshot(context.workspaceId));
    }

    if (parsed.data.action === "save_layout") {
      await saveLayoutService({
        workspaceId: context.workspaceId,
        actorId: user.id,
        canvasId: parsed.data.canvasId,
        order: parsed.data.order,
      });
      return Response.json(await loadWorkspaceSnapshot(context.workspaceId));
    }

    if (parsed.data.action === "set_input_value") {
      await setInputValueService({
        workspaceId: context.workspaceId,
        actorId: user.id,
        componentId: parsed.data.componentId,
        value: parsed.data.value,
      });
      return Response.json(await loadWorkspaceSnapshot(context.workspaceId));
    }

    await undoAuditEntryService({
      workspaceId: context.workspaceId,
      actorId: user.id,
      auditId: parsed.data.auditId,
    });
    return Response.json(await loadWorkspaceSnapshot(context.workspaceId));
  } catch (err) {
    return apiErrorToResponse(err);
  }
}
