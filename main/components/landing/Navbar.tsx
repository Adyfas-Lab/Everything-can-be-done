import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { getSessionUser } from "@/lib/auth/server";
import { APP_NAME } from "@/lib/brand";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { NavbarShell } from "./NavbarShell";

export function Navbar() {
  const brand = (
    <Link
      href="/"
      className="flex shrink-0 items-center gap-2 text-sm font-semibold tracking-tight text-white transition-opacity hover:opacity-90"
    >
      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden">
        <Image
          src="/Logo/Logo-White-WithoutText.png"
          alt=""
          width={48}
          height={48}
          className="h-full w-full scale-[1.9] object-contain"
        />
      </span>
      <span>{APP_NAME}</span>
    </Link>
  );

  const actions = (
    <Suspense fallback={null}>
      <NavbarAccountActions />
    </Suspense>
  );

  return <NavbarShell brand={brand} actions={actions} />;
}

async function NavbarAccountActions() {
  const user = isSupabaseConfigured() ? await getSessionUser() : null;

  return (
    <>
      {!user && (
        <Link
          href="/auth/login"
          className="px-1.5 text-xs font-medium whitespace-nowrap text-neutral-200 transition-colors hover:text-white sm:px-3 sm:text-[13px]"
        >
          Masuk
        </Link>
      )}
      <Link
        href={user ? "/workspace" : "/auth/register"}
        className="rounded-full bg-[#2868D7] px-3 py-1.5 text-xs font-medium whitespace-nowrap text-white shadow-xs transition-colors hover:bg-[#1f56b8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-4 sm:text-[13px]"
      >
        {user ? "Workspace" : "Daftar Gratis"}
      </Link>
    </>
  );
}
