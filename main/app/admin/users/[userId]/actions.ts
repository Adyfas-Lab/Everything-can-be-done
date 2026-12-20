"use server";

import { revalidatePath } from "next/cache";
import { getAdminContext } from "@/lib/auth/admin";
import {
  applyAdminLimitUpdate,
  parseAdminLimitsFormData,
} from "@/lib/db/services/admin";

export type UpdateLimitsState =
  | { ok: true; message: string }
  | {
      ok: false;
      code:
        | "UNAUTHENTICATED"
        | "FORBIDDEN"
        | "VALIDATION_ERROR"
        | "NOT_FOUND"
        | "SELF_DEACTIVATE"
        | "INTERNAL_ERROR";
      message: string;
      fieldErrors?: Record<string, string>;
    };

export async function updateUserLimitsAction(
  _prevState: UpdateLimitsState | null,
  formData: FormData,
): Promise<UpdateLimitsState> {
  const ctx = await getAdminContext();
  if (!ctx.ok) {
    if (ctx.reason === "unauthenticated") {
      return {
        ok: false,
        code: "UNAUTHENTICATED",
        message: "Sesi tidak valid. Silakan masuk kembali.",
      };
    }
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Akses ditolak.",
    };
  }

  const parsed = parseAdminLimitsFormData(formData);
  if (!parsed.ok) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  try {
    const result = await applyAdminLimitUpdate({
      adminId: ctx.admin.id,
      input: parsed.data,
    });
    if (!result.ok) {
      return {
        ok: false,
        code: result.code,
        message: result.message,
      };
    }

    revalidatePath("/admin/users");
    revalidatePath(`/admin/users/${parsed.data.userId}`);
    return { ok: true, message: result.message };
  } catch (err) {
    console.error("[ADMIN_UPDATE_LIMITS_ERROR]", {
      request_id: crypto.randomUUID(),
      adminId: ctx.admin.id,
      targetUserId: parsed.data.userId,
      reason: err instanceof Error ? err.message : "unknown",
    });
    return {
      ok: false,
      code: "INTERNAL_ERROR",
      message: "Gagal memperbarui limit akun. Coba beberapa saat lagi.",
    };
  }
}
