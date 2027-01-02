"use server";
import { validAdminOrigin } from "@/lib/auth/admin-origin";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  recordAdminEvent,
  confirmOwnerAction,
  ownerSession,
} from "@/lib/auth/owner";
import { getSqlClient } from "@/lib/db/client";
import { createAdminClient } from "@/lib/supabase/admin";
import { jakartaDay, jakartaMonthStart } from "@/lib/time";

const input = z.object({
  id: z.string().uuid(),
  action: z.enum(["reset", "logout", "ban", "unban"]),
  reason: z.string().trim().min(1).max(200),
  code: z.string().regex(/^\d{6}$/),
});

export async function controlAccount(
  _: string,
  form: FormData,
): Promise<string> {
  if (!(await validAdminOrigin())) return "Asal permintaan tidak valid.";
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return "Periksa pilihan, alasan, dan enam digit kode autentikator.";
  const { id, action, reason, code } = parsed.data;
  const session = await ownerSession();
  if (
    session.status !== "ready" ||
    !session.factor ||
    id.toLowerCase() === session.admin.id.toLowerCase()
  )
    return "Akses ditolak.";
  const failure = await confirmOwnerAction(session, code);
  if (failure) return failure;
  const sql = getSqlClient();
  const labels = {
    reset: "Reset kuota",
    logout: "Keluar semua sesi",
    ban: "Blokir login",
    unban: "Buka blokir login",
  };
  let authChanged = false;
  try {
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${id.toLowerCase()}::text || ':quota', 0))`;
      const [target] =
        await tx`select l.user_id, coalesce(a.banned_until>now(),false) as banned
        from user_limits l join auth.users a on a.id=l.user_id
        where l.user_id=${id} and not exists (select 1 from user_cleanup where target_id=l.user_id)
        and not exists (select 1 from admin_owner o where o.user_id=l.user_id)
        for update of l`;
      if (!target) throw new Error("target");
      if (action === "reset") {
        const day = jakartaDay();
        await tx`update usage_daily set exempt_in=greatest(0,tokens_in-pending_in),
          exempt_out=greatest(0,tokens_out-pending_out), exempt_runs=runs
          where user_id=${id} and day between ${jakartaMonthStart(day)}::date and ${day}::date`;
      }
      if (action === "ban" || action === "unban") {
        if (target.banned === (action === "ban")) throw new Error("stale");
        const result = await createAdminClient().auth.admin.updateUserById(id, {
          ban_duration: action === "ban" ? "876000h" : "none",
        });
        if (result.error) throw result.error;
        authChanged = true;
      }
      if (action === "logout" || action === "ban" || action === "unban") {
        await tx`update user_limits set sessions_revoked_at=clock_timestamp() where user_id=${id}`;
      }
      // Drizzle disables JSON serialization on the shared postgres.js client.
      await tx`insert into limit_audit_log(user_id,changed_by,before_value,after_value,reason)
        values(${id},${session.admin.id},'{}'::jsonb,jsonb_build_object('action', ${labels[action]}::text),${reason})`;
    });
  } catch {
    await recordAdminEvent(session.admin.id, "control", false);
    return authChanged
      ? "Login sudah diubah, tetapi pencatatan gagal. Muat ulang dan periksa sesi akun."
      : "Tindakan gagal. Muat ulang dan periksa status akun.";
  }
  revalidatePath("/admin");
  revalidatePath("/admin/users");
  revalidatePath("/admin/users/" + id);
  return labels[action] + " berhasil.";
}
