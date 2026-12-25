import Image from "next/image";
import Link from "next/link";
import { APP_NAME } from "@/lib/brand";

export function Navbar() {
  return (
    <header className="fixed inset-x-0 top-4 z-50 flex justify-center px-4 sm:top-5">
      <nav
        aria-label="Navigasi utama"
        className="flex w-full max-w-[600px] items-center justify-between rounded-full border border-white/10 bg-[#111111]/95 px-4 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.28)] backdrop-blur-md sm:px-5"
      >
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-semibold tracking-tight text-white transition-opacity hover:opacity-90"
        >
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden">
            <Image
              src="/Logo/Logo-White-WithoutText.png"
              alt={APP_NAME}
              width={48}
              height={48}
              className="h-full w-full scale-[1.9] object-contain"
              priority
            />
          </span>
          <span>{APP_NAME}</span>
        </Link>

        <div className="flex items-center gap-4 sm:gap-5">
          <Link
            href="/about"
            className="text-xs font-medium text-neutral-300 transition-colors hover:text-white sm:text-[13px]"
          >
            About
          </Link>
          <Link
            href="/auth"
            className="rounded-full bg-[#4688F4] px-4 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#3B79E5] sm:text-[13px]"
          >
            Masuk
          </Link>
        </div>
      </nav>
    </header>
  );
}
