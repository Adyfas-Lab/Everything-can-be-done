import { reserved } from "@/lib/auth/owner";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import {
  cookieOptions,
  OAUTH_NEXT_COOKIE,
  oauthNext,
  resolveSiteOrigin,
} from "@/lib/auth/oauth";
import { createClient } from "@/lib/supabase/server";
import { resolveAccountContext } from "@/lib/db/services/account";

async function exchange(code: string) {
  const client = await createClient();
  const { data, error } = await client.auth.exchangeCodeForSession(code);
  if (error || !data.user) return "oauth_failed";
  let reason = "oauth_failed";
  const { id, email } = data.user;
  if (email && (reserved(email) || data.user.app_metadata?.athena_owner)) {
    reason = "admin_google_not_allowed";
  } else if (email) {
    try {
      const context = await resolveAccountContext({ id, email });
      if (!context.limits.isActive) reason = "account_inactive";
      else if (context.profile.role !== "admin") return null;
      else reason = "admin_google_not_allowed";
    } catch {
      reason = "provisioning_failed";
    }
  }
  await client.auth.signOut({ scope: "local" });
  return reason;
}

export async function GET(request: NextRequest) {
  const store = await cookies();
  const next = oauthNext(store.get(OAUTH_NEXT_COOKIE)?.value);
  store.set(OAUTH_NEXT_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  const origin = resolveSiteOrigin(request.headers);
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  let failure: string | null =
    params.get("error") === "access_denied" ? "access_denied" : "oauth_failed";
  if (code && !params.has("error")) {
    try {
      failure = await exchange(code);
    } catch {
      failure = "oauth_failed";
    }
  }
  redirect(
    origin +
      (failure
        ? "/auth/login?error=" + failure + "&next=" + encodeURIComponent(next)
        : next),
  );
}
