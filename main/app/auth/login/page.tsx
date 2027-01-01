import { mapOAuthError } from "@/lib/auth/oauth";
import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { getSessionUser } from "@/lib/auth/server";
import { sanitizeNextPath } from "@/lib/auth/safe-next";
import { APP_NAME } from "@/lib/brand";

type SearchParams = Promise<{ next?: string | string[]; error?: string }>;

export const metadata: Metadata = {
  title: `Masuk — ${APP_NAME}`,
  description: `Masuk ke workspace ${APP_NAME} untuk melanjutkan analisis bisnis Anda.`,
};

async function LoginContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = sanitizeNextPath(rawNext);
  const user = await getSessionUser();
  if (user) {
    redirect(nextPath);
  }

  return (
    <LoginForm oauthError={mapOAuthError(params.error)} nextPath={nextPath} />
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0B0C0E] text-sm text-neutral-400">
          Memuat halaman masuk...
        </div>
      }
    >
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
