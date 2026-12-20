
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
    <main className="min-h-screen w-full bg-white">
      <div className="grid min-h-screen w-full grid-cols-1 lg:grid-cols-[42%_58%]">

        {/* Left: Authentication Form */}
        <section className="flex min-h-screen items-center justify-center bg-white px-6 py-12 sm:px-12 lg:px-10 xl:px-16">
          <div className="w-full max-w-[360px]">
            {children}
          </div>
        </section>

        {/* Right: Artwork */}
        <section className="relative hidden min-h-screen overflow-hidden bg-white p-5 lg:block">
          <div className="relative h-full min-h-[calc(100vh-40px)] w-full overflow-hidden rounded-[16px]">
            <Image
              src={image}
              alt={imageAlt}
              fill
              priority
              sizes="58vw"
              className="object-cover"
            />
          </div>
        </section>

      </div>
    </main>
  );
}
