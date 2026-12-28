import { getThreadPendingInterrupts } from "@/lib/agent";
import { latestFollowup } from "@/lib/db/repositories/runs";
import { z } from "zod";
import { apiErrorToResponse, AppApiError } from "@/lib/api-error";
import { checkSameOrigin, requireUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { toIso } from "@/lib/db/mappers";
import { listThreadMessages } from "@/lib/db/repositories/messages";
import {
  deleteOwnedThread,
  getOwnedThread,
} from "@/lib/db/repositories/threads";
import { resolveAccountContext } from "@/lib/db/services/account";

const ThreadIdSchema = z.string().uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ threadId: string }> },
) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const requestedWorkspaceId =
      searchParams.get("workspaceId")?.trim() || undefined;
    const account = await resolveAccountContext(user, requestedWorkspaceId);
    const { threadId } = await context.params;
    const parsedId = ThreadIdSchema.safeParse(threadId);
    if (!parsedId.success) {
      throw new AppApiError("VALIDATION_ERROR", "Invalid threadId.", 400);
    }

    const db = getDb();
    const thread = await getOwnedThread(db, account.workspaceId, parsedId.data);
    if (!thread) {
      throw new AppApiError("THREAD_NOT_FOUND", "Conversation not found.", 404);
    }
    const messages = await listThreadMessages(
      db,
      account.workspaceId,
      thread.id,
    );

    return Response.json({
      thread: {
        id: thread.id,
        workspaceId: thread.workspaceId,
        title: thread.title,
        status: thread.status,
        createdAt: toIso(thread.createdAt),
        updatedAt: toIso(thread.updatedAt),
      },
      messages,
      recordDecision: (
        await getThreadPendingInterrupts(thread.id).catch(() => [])
      ).find((p) =>
        (p as { decision_id?: string })?.decision_id?.startsWith("records:"),
      ),
      followup: await latestFollowup(db, thread.id, user.id),
    });
  } catch (err) {
    return apiErrorToResponse(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ threadId: string }> },
) {
  try {
    checkSameOrigin(request);
    const user = await requireUser();
    const account = await resolveAccountContext(user);
    const { threadId } = await context.params;
    const parsedId = ThreadIdSchema.safeParse(threadId);
    if (!parsedId.success) {
      throw new AppApiError("VALIDATION_ERROR", "Invalid threadId.", 400);
    }
    const deleted = await deleteOwnedThread(
      getDb(),
      account.workspaceId,
      parsedId.data,
    );
    if (!deleted) {
      throw new AppApiError("THREAD_NOT_FOUND", "Conversation not found.", 404);
    }
    return Response.json({ ok: true, id: parsedId.data });
  } catch (err) {
    return apiErrorToResponse(err);
  }
}