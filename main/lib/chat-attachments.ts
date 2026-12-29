import type { FileJenis } from "@/lib/analysis/types";

export const MAX_CHAT_FILES = 5;
export const MAX_CHAT_FILE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_CHAT_FILE_EXTENSIONS = [".csv", ".xlsx"] as const;

export type ChatAttachment = {
  name: string;
  jenis: FileJenis | "generic";
  rowCount?: number;
  sizeBytes?: number;
};

export type PendingChatFile = {
  file: File;
  jenis: FileJenis | "generic";
};

export function validateChatFile(file: File): string | null {
  const lower = file.name.toLowerCase();
  if (!ALLOWED_CHAT_FILE_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return "Format file harus .csv atau .xlsx.";
  }
  if (file.size > MAX_CHAT_FILE_BYTES) {
    return "Ukuran file maksimal 5 MB.";
  }
  if (file.size === 0) {
    return "File kosong.";
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function normalizeChatAttachments(value: unknown): ChatAttachment[] {
  if (!Array.isArray(value)) return [];
  const result: ChatAttachment[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const raw = item as Record<string, unknown>;
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    const jenis =
      raw.jenis === "generic" ||
      raw.jenis === "income" ||
      raw.jenis === "penjualan"
        ? raw.jenis
        : null;
    if (!name || !jenis) continue;
    result.push({
      name,
      jenis,
      ...(typeof raw.rowCount === "number" && Number.isFinite(raw.rowCount)
        ? { rowCount: raw.rowCount }
        : {}),
      ...(typeof raw.sizeBytes === "number" && Number.isFinite(raw.sizeBytes)
        ? { sizeBytes: raw.sizeBytes }
        : {}),
    });
  }
  return result;
}

export async function uploadChatFile(params: {
  file: File;
  jenis: FileJenis | "generic";
  workspaceId: string;
  threadId?: string;
}): Promise<
  { ok: true; attachment: ChatAttachment } | { ok: false; error: string }
> {
  try {
    const formData = new FormData();
    formData.append("file", params.file);
    formData.append("jenis", params.jenis);
    formData.append("workspaceId", params.workspaceId);
    if (params.threadId) {
      formData.append("threadId", params.threadId);
    }
    const res = await fetch("/api/files", {
      method: "POST",
      body: formData,
    });
    const body = (await res.json().catch(() => ({}))) as {
      error?: string;
      file?: { nama?: string; rowCount?: number };
    };
    if (!res.ok) {
      return {
        ok: false,
        error: body.error ?? "Gagal mengunggah file.",
      };
    }
    return {
      ok: true,
      attachment: {
        name: body.file?.nama ?? params.file.name,
        jenis: params.jenis,
        rowCount:
          typeof body.file?.rowCount === "number"
            ? body.file.rowCount
            : undefined,
        sizeBytes: params.file.size,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal mengunggah file.",
    };
  }
}
