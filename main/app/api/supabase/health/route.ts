import { getSupabaseEnv, isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return Response.json(
      {
        status: "unconfigured",
        configured: false,
        error:
          "NEXT_PUBLIC_SUPABASE_URL atau NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY belum diset.",
      },
      { status: 503 },
    );
  }

  const { url, publishableKey } = getSupabaseEnv();
  try {
    new URL(url);
  } catch {
    return Response.json(
      { status: "error", configured: true, error: "Format NEXT_PUBLIC_SUPABASE_URL tidak valid." },
      { status: 500 },
    );
  }

  try {
    const authRes = await fetch(`${url.replace(/\/$/, "")}/auth/v1/health`, {
      headers: { apikey: publishableKey },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (!authRes.ok) {
      return Response.json(
        {
          status: "error",
          configured: true,
          authHealthy: false,
          authStatus: authRes.status,
          error: "Supabase Auth health check gagal.",
        },
        { status: 502 },
      );
    }

    const supabase = await createClient();
    const { data, error: sessionError } = await supabase.auth.getClaims();

    return Response.json({
      status: "ok",
      configured: true,
      authHealthy: true,
      authenticated: Boolean(!sessionError && data?.claims?.sub),
    });
  } catch {
    return Response.json(
      {
        status: "error",
        configured: true,
        authHealthy: false,
        error: "Gagal terhubung ke Supabase.",
      },
      { status: 503 },
    );
  }
}
