import { z } from "zod";
import { apiErrorToResponse, AppApiError } from "@/lib/api-error";
import { requireUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { getOwnedThread } from "@/lib/db/repositories/threads";
import { resolveAccountContext } from "@/lib/db/services/account";
import { replayThreadSession } from "@/lib/replay/service";

const ThreadIdSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ threadId: string }> },
) {
  try {
    const user = await requireUser();
    const account = await resolveAccountContext(user);
    const { threadId } = await context.params;
    const parsedId = ThreadIdSchema.safeParse(threadId);
    if (!parsedId.success) {
      throw new AppApiError("VALIDATION_ERROR", "Invalid threadId.", 400);
    }

    const db = getDb();
    const owned = await getOwnedThread(db, account.workspaceId, parsedId.data);
    if (!owned) {
      throw new AppApiError("THREAD_NOT_FOUND", "Conversation not found.", 404);
    }

    const replay = await replayThreadSession(db, account.workspaceId, owned.id);
    return Response.json(replay);
  } catch (err) {
    return apiErrorToResponse(err);
  }
}
