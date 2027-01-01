import { AppApiError } from "@/lib/api-error";
import { createClient } from "@/lib/supabase/server";

export type SessionUser = {
  id: string;
  email: string;
  name?: string;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return null;
  }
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
  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    throw new AppApiError(
      "FORBIDDEN",
      "Permintaan lintas situs tidak diizinkan.",
      403,
    );
  }

  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    throw new AppApiError("FORBIDDEN", "Origin permintaan tidak valid.", 403);
  }

  const originHeader = request.headers.get("origin")?.trim();
  if (originHeader) {
    if (originHeader !== requestOrigin) {
      throw new AppApiError(
        "FORBIDDEN",
        "Origin permintaan tidak diizinkan.",
        403,
      );
    }
    return;
  }

  const refererHeader = request.headers.get("referer")?.trim();
  if (refererHeader) {
    let refererOrigin: string;
    try {
      refererOrigin = new URL(refererHeader).origin;
    } catch {
      throw new AppApiError(
        "FORBIDDEN",
        "Referer permintaan tidak valid.",
        403,
      );
    }
    if (refererOrigin !== requestOrigin) {
      throw new AppApiError(
        "FORBIDDEN",
        "Origin permintaan tidak diizinkan.",
        403,
      );
    }
  }
}
