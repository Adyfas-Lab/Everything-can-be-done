import { z } from "zod";
import { apiErrorToResponse, AppApiError, jsonError } from "@/lib/api-error";
import { checkSameOrigin, requireUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { toIso } from "@/lib/db/mappers";
import {
  createThread,
  listThreadsWithMessages,
} from "@/lib/db/repositories/threads";
import { resolveAccountContext } from "@/lib/db/services/account";
import type { ThreadRow } from "@/lib/db/schema";

const CreateThreadSchema = z.object({
  workspaceId: z.string().min(1).optional(),
  title: z.string().trim().min(1).max(120).optional(),
});

function mapThread(row: ThreadRow) {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    title: row.title,
    status: row.status,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const requestedWorkspaceId =
      searchParams.get("workspaceId")?.trim() || undefined;
    const context = await resolveAccountContext(user, requestedWorkspaceId);
    const rows = await listThreadsWithMessages(getDb(), context.workspaceId);
    return Response.json({ threads: rows.map(mapThread) });
  } catch (err) {
    return apiErrorToResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    checkSameOrigin(request);
  } catch (err) {
    return apiErrorToResponse(err);
  }

  let body: unknown;
  try {
    const raw = await request.text();
    body = raw.trim() ? (JSON.parse(raw) as unknown) : {};
  } catch {
    return jsonError("INVALID_JSON", "Invalid JSON body.", 400);
  }

  const parsed = CreateThreadSchema.safeParse(body);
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
    if (!context.limits.isActive) {
      throw new AppApiError("ACCOUNT_INACTIVE", "Account is inactive.", 403);
    }
    const row = await createThread(getDb(), {
      workspaceId: context.workspaceId,
      title: parsed.data.title,
    });
    return Response.json({ thread: mapThread(row) }, { status: 201 });
  } catch (err) {
    return apiErrorToResponse(err);
  }
}
