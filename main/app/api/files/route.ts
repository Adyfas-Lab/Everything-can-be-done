import { apiErrorToResponse, AppApiError, jsonError } from "@/lib/api-error";
import { checkSameOrigin, requireUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { listFileSummaries } from "@/lib/db/repositories/files";
import { getOwnedThread } from "@/lib/db/repositories/threads";
import { resolveAccountContext } from "@/lib/db/services/account";
import { ingestGenericFile } from "@/lib/db/services/ingest";

export async function GET() {
  try {
    const user = await requireUser();
    const context = await resolveAccountContext(user);
    const files = await listFileSummaries(getDb(), context.workspaceId);
    return Response.json({ files });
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

  let user;
  let context;
  try {
    user = await requireUser();
    context = await resolveAccountContext(user);
    if (!context.limits.isActive) {
      throw new AppApiError("ACCOUNT_INACTIVE", "Account is inactive.", 403);
    }
  } catch (err) {
    return apiErrorToResponse(err);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError(
      "VALIDATION_ERROR",
      "Request must be multipart/form-data.",
      400,
    );
  }

  const fileEntry = formData.get("file");
  const threadIdRaw = formData.get("threadId");
  const kindRaw = formData.get("jenis");

  if (!(fileEntry instanceof File)) {
    return jsonError("VALIDATION_ERROR", "Field 'file' is required.", 400);
  }

  let threadId: string | undefined;
  if (typeof threadIdRaw === "string" && threadIdRaw.trim()) {
    const owned = await getOwnedThread(getDb(), context.workspaceId, threadIdRaw.trim());
    if (!owned) {
      return jsonError("THREAD_NOT_FOUND", "Conversation not found.", 404);
    }
    threadId = owned.id;
  }

  const kind =
    kindRaw === "penjualan" || kindRaw === "income" ? kindRaw : "generic";

  try {
    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const result = await ingestGenericFile({
      workspaceId: context.workspaceId,
      threadId,
      userId: user.id,
      fileName: fileEntry.name,
      buffer,
      kind,
    });

    return Response.json(
      {
        file: result.file,
        dataset: result.dataset,
      },
      { status: 201 },
    );
  } catch (err) {
    return apiErrorToResponse(err);
  }
}
