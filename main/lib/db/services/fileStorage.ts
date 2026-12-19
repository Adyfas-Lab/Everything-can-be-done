import { AppApiError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";

export const BUSINESS_FILES_BUCKET = "business-files";

export interface FileStorageAdapter {
  uploadOriginal(
    objectPath: string,
    bytes: Buffer,
    contentType: string,
  ): Promise<void>;
  downloadOriginal(objectPath: string): Promise<Buffer>;
  removeObject(objectPath: string): Promise<void>;
}

export function createSupabaseFileStorage(): FileStorageAdapter {
  return {
    async uploadOriginal(objectPath, bytes, contentType) {
      const supabase = createAdminClient();
      const { error } = await supabase.storage
        .from(BUSINESS_FILES_BUCKET)
        .upload(objectPath, bytes, {
          contentType,
          upsert: false,
        });
      if (error) {
        console.error("[STORAGE_UPLOAD_FAILED]", {
          path: objectPath,
          reason: error.message,
        });
        throw new AppApiError(
          "STORAGE_UNAVAILABLE",
          "Gagal mengunggah file ke penyimpanan. Silakan coba lagi.",
          503,
        );
      }
    },

    async downloadOriginal(objectPath) {
      const supabase = createAdminClient();
      const { data, error } = await supabase.storage
        .from(BUSINESS_FILES_BUCKET)
        .download(objectPath);
      if (error || !data) {
        console.error("[STORAGE_READ_FAILED]", {
          path: objectPath,
          reason: error?.message ?? "empty",
        });
        throw new AppApiError(
          "STORAGE_UNAVAILABLE",
          "File tidak dapat dibaca ulang dari Storage.",
          503,
        );
      }
      const arr = await data.arrayBuffer();
      return Buffer.from(arr);
    },

    async removeObject(objectPath) {
      try {
        const supabase = createAdminClient();
        const { error } = await supabase.storage
          .from(BUSINESS_FILES_BUCKET)
          .remove([objectPath]);
        if (error) {
          console.error("[STORAGE_ORPHAN]", {
            path: objectPath,
            reason: error.message,
          });
        }
      } catch (err) {
        console.error("[STORAGE_ORPHAN]", {
          path: objectPath,
          reason: err instanceof Error ? err.message : "unknown",
        });
      }
    },
  };
}
