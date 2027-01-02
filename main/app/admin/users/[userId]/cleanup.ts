"use server";
import { validAdminOrigin } from "@/lib/auth/admin-origin";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  recordAdminEvent,
  ownerSession,
  confirmOwnerAction,
} from "@/lib/auth/owner";
import { runCleanup } from "@/lib/db/services/user-cleanup";

const schema = z.object({
  id: z
    .string()
    .uuid()
    .transform((s) => s.toLowerCase()),
  operation: z.enum(["data", "account"]),
  reason: z.enum(["request", "privacy", "maintenance", "abuse"]),
  revision: z.string().min(1).max(64),
  phrase: z.string().min(1).max(320),
  code: z.string().regex(/^\d{6}$/),
});

export async function cleanupAction(
  _: string,
  form: FormData,
): Promise<string> {
  if (!(await validAdminOrigin())) return "Asal permintaan tidak valid.";
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return "Periksa alasan, frasa, dan kode autentikator.";
  const session = await ownerSession();
  if (session.status !== "ready" || session.admin.id === parsed.data.id)
    return "Akses ditolak.";
  const failure = await confirmOwnerAction(session, parsed.data.code);
  if (failure) return failure;
  const input = schema.omit({ code: true }).parse(parsed.data);
  try {
    await runCleanup(input, session.admin.id);
  } catch {
    await recordAdminEvent(session.admin.id, "cleanup", false);
    revalidatePath("/admin/users/" + input.id);
    return "Proses belum selesai. Periksa kembali jumlah data dan status pemrosesan sebelum mencoba lagi.";
  }
  revalidatePath("/admin");
  revalidatePath("/admin/users");
  revalidatePath("/admin/users/" + input.id);
  if (input.operation === "account") redirect("/admin/users");
  return "Data kerja berhasil dibersihkan. Akun dan kuota tetap tersedia.";
}
