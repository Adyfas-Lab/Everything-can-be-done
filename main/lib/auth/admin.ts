import { eq } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import { getDb } from "@/lib/db/client";
import { profiles } from "@/lib/db/schema";
import { getSessionUser, type SessionUser } from "./server";

export type AdminMode = "page" | "action";

export type AdminContextResult =
  | { ok: true; admin: SessionUser }
  | { ok: false; reason: "unauthenticated" | "not_admin" };

export async function getAdminContext(): Promise<AdminContextResult> {
  const user = await getSessionUser();
  if (!user) {
    return { ok: false, reason: "unauthenticated" };
  }

  // Role source of truth is profiles.role in DB, never JWT user_metadata.
  const db = getDb();
  const [profile] = await db
    .select({ id: profiles.id, email: profiles.email, role: profiles.role })
    .from(profiles)
    .where(eq(profiles.id, user.id))
    .limit(1);

  if (!profile || profile.role !== "admin") {
    return { ok: false, reason: "not_admin" };
  }

  return { ok: true, admin: { id: profile.id, email: profile.email } };
}

export async function getAdminUser(): Promise<SessionUser | null> {
  const result = await getAdminContext();
  return result.ok ? result.admin : null;
}

export async function requireAdmin(
  options: { mode?: AdminMode } = {},
): Promise<SessionUser> {
  const mode = options.mode ?? "action";
  const result = await getAdminContext();
  if (!result.ok) {
    if (result.reason === "unauthenticated") {
      throw new AppApiError(
        mode === "page" ? "FORBIDDEN" : "UNAUTHENTICATED",
        "Autentikasi admin diperlukan.",
        mode === "page" ? 404 : 401,
      );
    }
    throw new AppApiError(
      "FORBIDDEN",
      "Akses hanya diizinkan untuk admin.",
      mode === "page" ? 404 : 403,
    );
  }
  return result.admin;
}
