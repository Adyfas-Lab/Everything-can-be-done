import {
  getOrCreateWorkspace,
  ingestUploadedFile,
  toUploadedFileSummary,
  type FileJenis,
} from "@/lib/analysis";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const workspaceId = searchParams.get("workspaceId")?.trim() || "default";
  const ws = getOrCreateWorkspace(workspaceId);

  return Response.json({
    workspaceId: ws.workspaceId,
    files: ws.files.map(toUploadedFileSummary),
  });
}

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json(
      { error: "Request harus berupa multipart/form-data." },
      { status: 400 },
    );
  }

  const fileEntry = formData.get("file");
  const jenisRaw = formData.get("jenis");
  const workspaceIdRaw = formData.get("workspaceId");

  if (!(fileEntry instanceof File)) {
    return Response.json(
      { error: "Field 'file' wajib disertakan." },
      { status: 400 },
    );
  }

  if (jenisRaw !== "penjualan" && jenisRaw !== "income") {
    return Response.json(
      { error: "Field 'jenis' harus bernilai 'penjualan' atau 'income'." },
      { status: 400 },
    );
  }

  const workspaceId =
    typeof workspaceIdRaw === "string" && workspaceIdRaw.trim()
      ? workspaceIdRaw.trim()
      : "default";

  const arrayBuffer = await fileEntry.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const ws = getOrCreateWorkspace(workspaceId);

  const result = await ingestUploadedFile(ws, {
    fileName: fileEntry.name,
    mime: fileEntry.type,
    buffer,
    jenis: jenisRaw as FileJenis,
  });

  if (!result.ok) {
    return Response.json(
      { error: result.error },
      { status: result.statusCode },
    );
  }

  return Response.json(
    {
      workspaceId: ws.workspaceId,
      file: result.file,
      kolomAmbigu: result.kolomAmbigu,
    },
    { status: 201 },
  );
}
