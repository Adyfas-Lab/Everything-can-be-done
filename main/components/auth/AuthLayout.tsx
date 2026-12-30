import Image from "next/image";
import type { ReactNode } from "react";

interface AuthLayoutProps {
  children: ReactNode;
  image: string;
  imageAlt: string;
}

export default function AuthLayout({
  children,
  image,
  imageAlt,
}: AuthLayoutProps) {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-white p-4 sm:p-6 lg:p-8">
      <div className="grid w-full max-w-[1180px] overflow-hidden rounded-[24px] bg-white shadow-[0_18px_60px_rgba(15,23,42,0.10)] ring-1 ring-black/5 lg:min-h-[640px] lg:grid-cols-[minmax(0,48%)_minmax(0,52%)]">
        <section className="flex flex-col items-center justify-center px-6 py-10 sm:px-12 lg:px-10 xl:px-14">
          <div className="w-full max-w-[360px]">{children}</div>
        </section>

        <section className="relative hidden p-2.5 lg:block">
          <div className="absolute inset-2.5 overflow-hidden rounded-[20px]">
            <Image
              src={image}
              alt={imageAlt}
              fill
              priority
              sizes="(min-width: 1180px) 600px, 52vw"
              className="object-cover"
            />
          </div>
        </section>
      </div>
    </main>
  );
}
