import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { getSessionUser } from "@/lib/auth/server";
import { sanitizeNextPath } from "@/lib/auth/safe-next";
import { APP_NAME } from "@/lib/brand";

type SearchParams = Promise<{ next?: string | string[] }>;

export const metadata: Metadata = {
  title: `Daftar — ${APP_NAME}`,
  description: `Buat akun gratis ${APP_NAME} untuk mulai menganalisis bisnis Anda di satu workspace.`,
};

async function RegisterContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = sanitizeNextPath(rawNext);
  const user = await getSessionUser();
  if (user) {
    redirect(nextPath);
  }

  return <RegisterForm nextPath={nextPath} />;
}

export default function RegisterPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#0B0C0E] text-sm text-neutral-400">
          Memuat halaman pendaftaran...
        </div>
      }
    >
      <RegisterContent searchParams={searchParams} />
    </Suspense>
  );
}
