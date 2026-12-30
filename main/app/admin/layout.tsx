import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { logoutAction } from "@/app/auth/actions";
import { getAdminContext } from "@/lib/auth/admin";

async function AdminGuardShell({ children }: { children: ReactNode }) {
  const ctx = await getAdminContext();
  if (!ctx.ok) {
    if (ctx.reason === "unauthenticated") {
      redirect("/auth/login?next=/admin");
    }
    notFound();
  }

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-[#18181b]">
      <header className="border-b border-[#e4e2dc] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-6">
            <Link
              href="/admin"
              className="text-base font-semibold tracking-tight text-[#18181b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
            >
              Athena Admin
            </Link>
            <nav aria-label="Navigasi admin" className="flex flex-wrap items-center gap-4">
              <Link
                href="/admin"
                className="inline-flex min-h-[44px] items-center text-sm font-medium text-[#0f766e] hover:text-[#115e59] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
              >
                Ringkasan
              </Link>
              <Link
                href="/admin/users"
                className="inline-flex min-h-[44px] items-center text-sm font-medium text-[#0f766e] hover:text-[#115e59] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
              >
                Akun dan Kuota
              </Link>
              <Link
                href="/admin/stt"
                className="inline-flex min-h-[44px] items-center text-sm font-medium text-[#0f766e] hover:text-[#115e59] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
              >
                Suara (STT)
              </Link>
              <Link
                href="/workspace"
                className="inline-flex min-h-[44px] items-center text-sm text-[#52525b] hover:text-[#18181b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
              >
                Kembali ke Workspace
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <p className="text-sm text-[#52525b]">{ctx.admin.email}</p>
            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex min-h-[36px] items-center rounded border border-[#d4d1c9] bg-white px-3 text-xs font-medium text-[#18181b] transition-colors hover:bg-[#fef2f2] hover:text-[#991b1b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
              >
                Keluar
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f7f6f2] px-6 py-12 text-sm text-[#52525b]">
          Memeriksa sesi admin...
        </div>
      }
    >
      <AdminGuardShell>{children}</AdminGuardShell>
    </Suspense>
  );
}
