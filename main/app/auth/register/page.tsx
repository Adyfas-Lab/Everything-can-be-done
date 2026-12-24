import { Suspense } from "react";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { sanitizeNextPath } from "@/lib/auth/safe-next";

type SearchParams = Promise<{ next?: string | string[] }>;

async function RegisterContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = sanitizeNextPath(rawNext);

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
        <div className="flex min-h-screen items-center justify-center bg-paper text-sm text-ink-secondary">
          Memuat halaman pendaftaran...
        </div>
      }
    >
      <RegisterContent searchParams={searchParams} />
    </Suspense>
  );
}
