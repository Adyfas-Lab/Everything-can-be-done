import { type FileJenis } from "@/lib/analysis";
import { apiErrorToResponse, AppApiError, jsonError } from "@/lib/api-error";
import { checkSameOrigin, requireUser } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { listFileSummaries } from "@/lib/db/repositories/files";
import { resolveAccountContext } from "@/lib/db/services/account";
import { ingestUploadService } from "@/lib/db/services/files";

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
      throw new AppApiError(
        "ACCOUNT_INACTIVE",
        "Akun tidak aktif. Hubungi admin untuk mengaktifkan kembali.",
        403,
      );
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
      "Request harus berupa multipart/form-data.",
      400,
    );
  }

  const fileEntry = formData.get("file");
  const jenisRaw = formData.get("jenis");

  if (!(fileEntry instanceof File)) {
    return jsonError(
      "VALIDATION_ERROR",
      "Field 'file' wajib disertakan.",
      400,
    );
  }

  if (jenisRaw !== "penjualan" && jenisRaw !== "income") {
    return jsonError(
      "VALIDATION_ERROR",
      "Field 'jenis' harus bernilai 'penjualan' atau 'income'.",
      400,
    );
  }

  try {
    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const result = await ingestUploadService({
      workspaceId: context.workspaceId,
      userId: user.id,
      fileName: fileEntry.name,
      buffer,
      jenis: jenisRaw as FileJenis,
    });

    return Response.json(
      {
        file: result.file,
        kolomAmbigu: result.kolomAmbigu,
      },
      { status: 201 },
    );
  } catch (err) {
    return apiErrorToResponse(err);
  }
}
