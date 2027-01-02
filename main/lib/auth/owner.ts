import { getSqlClient } from "@/lib/db/client";
import { createClient } from "@/lib/supabase/server";

export function reserved(email: string) {
  return (
    email.trim().toLowerCase() ===
    process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase()
  );
}
export async function allowAttempt(kind: "login" | "mfa") {
  const q = getSqlClient();
  const since = q(kind + "_window"),
    count = q(kind + "_count");
  const fresh = q`${since} is null or ${since}<now()-interval '5 minutes'`;
  const rows =
    await q`update admin_owner set ${since}=case when ${fresh} then now() else ${since} end,
 ${count}=case when ${fresh} then 1 else ${count}+1 end where (${fresh}) or ${count}<${kind === "login" ? 10 : 5} returning singleton`;
  return rows.length === 1;
}

export async function ownerSession() {
  const client = await createClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return { status: "unauthenticated" } as const;
  if (!user.email || user.app_metadata.athena_owner !== true)
    return { status: "not_admin" } as const;
  const { data } = await client.auth.getClaims();
  const claims = data?.claims;
  if (
    !claims ||
    !claims.session_id ||
    claims.sub !== user.id ||
    !claims.amr?.some(
      (a) => (typeof a === "string" ? a : a.method) === "password",
    )
  )
    return { status: "not_admin" } as const;
  const q = getSqlClient();
  const [row] =
    await q`select s.created_at > now()-interval '8 hours' and (s.not_after is null or s.not_after>now()) as fresh
 from admin_owner o join profiles p on p.id=o.user_id join user_limits l on l.user_id=p.id
 join auth.sessions s on s.user_id=p.id where o.user_id=${user.id} and s.id=${claims.session_id}
 and p.role='admin' and l.is_active and lower(p.email)=lower(${user.email})`;
  if (!row) return { status: "not_admin" } as const;
  if (!row.fresh) return { status: "expired" } as const;
  const factor = user.factors?.find(
    (f) => f.factor_type === "totp" && f.status === "verified",
  );
  return {
    status:
      claims.aal === "aal2" &&
      factor &&
      claims.amr.some((a) =>
        ["totp", "mfa/totp"].includes(typeof a === "string" ? a : a.method),
      )
        ? "ready"
        : "mfa",
    client,
    factor,
    admin: { id: user.id, email: user.email },
  } as const;
}

export async function confirmOwnerAction(
  session: Awaited<ReturnType<typeof ownerSession>>,
  code: string,
) {
  if (session.status !== "ready" || !session.factor) return "Akses ditolak.";
  if (!/^\d{6}$/.test(code))
    return "Masukkan enam digit kode autentikator admin.";
  if (!(await allowAttempt("mfa")))
    return "Batas percobaan tercapai. Coba lagi dalam lima menit.";
  const { error } = await session.client.auth.mfa.challengeAndVerify({
    factorId: session.factor.id,
    code,
  });
  await recordAdminEvent(session.admin.id, "confirm", !error);
  return error ? "Kode salah atau kedaluwarsa. Masukkan kode terbaru." : null;
}

export async function recordAdminEvent(
  actor: string,
  event: "mfa" | "confirm" | "cleanup" | "reset" | "control" | "limits" | "stt",
  success: boolean,
) {
  const sql = getSqlClient();
  await sql`insert into admin_events(actor,event,success) values(${actor},${event},${success})`;
}
