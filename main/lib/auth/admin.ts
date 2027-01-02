import { ownerSession } from "./owner";
import type { SessionUser } from "./server";
import { AppApiError } from "@/lib/api-error";
export type AdminMode = "page" | "action";

export type AdminContextResult =
  | { ok: true; admin: SessionUser }
  | { ok: false; reason: "unauthenticated" | "not_admin" | "mfa" | "expired" };

export async function getAdminContext(): Promise<AdminContextResult> {
  const session = await ownerSession();
  if (session.status === "ready") return { ok: true, admin: session.admin };
  return { ok: false, reason: session.status };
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
