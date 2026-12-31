import Image from "next/image";
import Link from "next/link";
import { APP_NAME } from "@/lib/brand";

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-[#111111] text-neutral-400">
      <div className="mx-auto flex min-h-95 max-w-5xl flex-col justify-between px-6 pt-16 sm:min-h-115 sm:px-8 sm:pt-20 lg:min-h-135">
        <div className="max-w-md space-y-5">
          <Link
            href="/"
            className="inline-flex w-fit items-center gap-2.5 text-base font-semibold tracking-tight text-white transition-opacity hover:opacity-90"
          >
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden">
              <Image
                src="/Logo/Logo-White-WithoutText.png"
                alt={APP_NAME}
                width={48}
                height={48}
                className="h-full w-full scale-[1.9] object-contain"
              />
            </span>
            <span>{APP_NAME}</span>
          </Link>

          <p className="text-sm leading-relaxed text-neutral-400 sm:text-[15px]">
            AI yang membantu memahami data bisnis, menemukan masalah, dan
            menyiapkan keputusan yang tetap dikendalikan manusia.
          </p>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none mt-14 -mb-3 w-full text-center select-none sm:mt-16 sm:-mb-5 lg:-mb-7"
        >
          <p className="bg-linear-to-b from-white/25 via-white/12 to-transparent bg-clip-text text-[clamp(5rem,22vw,18rem)] leading-[0.82] font-semibold tracking-[-0.04em] text-transparent">
            {APP_NAME}
          </p>
        </div>
      </div>
    </footer>
  );
}
