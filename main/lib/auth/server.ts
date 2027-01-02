import { AppApiError } from "@/lib/api-error";
import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type SessionUser = {
  id: string;
  email: string;
  name?: string;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  // Session checks depend on request cookies and the current time.
  await io();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return null;
  }
  const { data: verified } = await supabase.auth.getClaims();
  const claims = verified?.claims;
  if (!claims?.session_id || claims.sub !== data.user.id) return null;
  const { getSqlClient } = await import("@/lib/db/client");
  const sql = getSqlClient();
  const [session] = await sql`
    select 1 from auth.sessions s
    join auth.users a on a.id = s.user_id
    left join user_limits l on l.user_id = s.user_id
    where s.id = ${claims.session_id} and s.user_id = ${data.user.id}
      and (s.not_after is null or s.not_after > now())
      and (a.banned_until is null or a.banned_until <= now())
      and not exists(select 1 from user_cleanup where target_id=s.user_id)
      and (l.user_id is null or l.is_active)
      and (l.sessions_revoked_at is null or s.created_at > l.sessions_revoked_at)
  `;
  if (!session) return null;
  return {
    id: data.user.id,
    name: [
      data.user.user_metadata?.full_name,
      data.user.user_metadata?.name,
      data.user.email?.split("@")[0],
    ].find((x) => typeof x === "string" && x.trim()),
    email: data.user.email ?? "",
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new AppApiError(
      "UNAUTHENTICATED",
      "Sesi tidak ditemukan atau sudah berakhir. Silakan login kembali.",
      401,
    );
  }
  return user;
}

export function checkSameOrigin(request: Request): void {
  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return;
  }
  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    throw new AppApiError("FORBIDDEN", "Origin permintaan tidak valid.", 403);
  }
  if (originHeader !== requestOrigin) {
    throw new AppApiError(
      "FORBIDDEN",
      "Origin permintaan tidak diizinkan.",
      403,
    );
  }
}
