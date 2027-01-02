import { io } from "next/cache";
import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import Image from "next/image";
import { APP_NAME } from "@/lib/brand";
import { AdminNav } from "./AdminNav";
import { getAdminContext } from "@/lib/auth/admin";

async function AdminGuardShell({ children }: { children: ReactNode }) {
  await io();
  const ctx = await getAdminContext();
  if (!ctx.ok) {
    if (ctx.reason === "mfa" || ctx.reason === "expired")
      redirect("/auth/admin-mfa");
    if (ctx.reason === "unauthenticated") {
      redirect("/auth/login?next=/admin");
    }
    notFound();
  }

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-7">
        <Link
          href="/admin"
          className="flex items-center gap-2 text-lg font-bold tracking-tight"
        >
          <Image
            src="/Logo/Logo-Black-WithoutText.png"
            width={32}
            height={32}
            alt=""
            className="size-8 object-contain"
          />
          {APP_NAME}
          <span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">
            Admin
          </span>
        </Link>
        <div className="flex items-center gap-3 text-right">
          <div className="hidden sm:block">
            <p className="text-sm font-semibold">Administrator</p>
            <p className="text-xs text-slate-500">{ctx.admin.email}</p>
          </div>
          <span className="grid size-9 place-items-center rounded-full bg-blue-600 font-semibold text-white">
            {ctx.admin.email?.[0]?.toUpperCase() || "A"}
          </span>
        </div>
      </header>
      <div className="lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
        <AdminNav />
        <main className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:p-8 xl:p-10">
          {children}
        </main>
      </div>
    </div>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f8fafc] px-6 py-12 text-sm text-[#52525b]">
          Memeriksa sesi admin...
        </div>
      }
    >
      <AdminGuardShell>{children}</AdminGuardShell>
    </Suspense>
  );
}
