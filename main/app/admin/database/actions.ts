"use server";
import { validAdminOrigin } from "@/lib/auth/admin-origin";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  recordAdminEvent,
  ownerSession,
  confirmOwnerAction,
} from "@/lib/auth/owner";
import { APP_NAME } from "@/lib/brand";
import { runDatabaseReset } from "@/lib/db/services/user-cleanup";

const schema = z.object({
  revision: z.union([z.string().uuid(), z.string().regex(/^[a-f0-9]{32}$/)]),
  reason: z.enum(["maintenance", "privacy"]),
  phrase: z.literal("RESET DATA " + APP_NAME.toUpperCase()),
  code: z.string().regex(/^\d{6}$/),
});
export async function resetAction(_: string, form: FormData) {
  if (!(await validAdminOrigin())) return "Asal permintaan tidak valid.";
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return "Periksa frasa, alasan dan kode autentikator.";
  const session = await ownerSession();
  if (session.status !== "ready") return "Akses ditolak.";
  const { code, ...input } = parsed.data;
  const failure = await confirmOwnerAction(session, code);
  if (failure) return failure;
  try {
    await runDatabaseReset(input, session.admin.id);
  } catch {
    await recordAdminEvent(session.admin.id, "reset", false);
    revalidatePath("/admin", "layout");
    return "Proses belum selesai. Periksa status dan jumlah terbaru sebelum mencoba lagi.";
  }
  revalidatePath("/admin", "layout");
  return "Data kerja berhasil dibersihkan.";
}
