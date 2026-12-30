import Image from "next/image";
import Link from "next/link";
import { APP_NAME } from "@/lib/brand";

interface FooterLink {
  label: string;
  href: string;
}

interface FooterColumn {
  title: string;
  links: FooterLink[];
}

const FOOTER_COLUMNS: FooterColumn[] = [
  {
    title: "Produk",
    links: [
      { label: "Ringkasan", href: "/" },
      { label: "Cara Kerja", href: "/#cara-kerja" },
      { label: "Keunggulan", href: "/#keunggulan" },
      { label: "Workspace AI", href: "/workspace" },
    ],
  },
  {
    title: "Solusi UMKM",
    links: [
      { label: "Catat Penjualan Harian", href: "/workspace" },
      { label: "Hitung Omzet & HPP", href: "/workspace" },
      { label: "Rekonsiliasi Laba Rugi", href: "/workspace" },
      { label: "Kontrol Stok Usaha", href: "/workspace" },
    ],
  },
  {
    title: "Sumber Daya",
    links: [
      { label: "Tentang Kami", href: "/about" },
      { label: "Pertanyaan Umum", href: "/#faq" },
      { label: "Masuk Akun", href: "/auth/login" },
      { label: "Daftar Gratis", href: "/auth/register" },
      { label: "Panduan UMKM", href: "/#cara-kerja" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Kebijakan Privasi", href: "/about" },
      { label: "Syarat & Ketentuan", href: "/about" },
      { label: "Keamanan Data", href: "/#faq" },
      { label: "Kepatuhan", href: "/about" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="bg-[#111111] text-neutral-400">
      <div className="mx-auto max-w-5xl px-6 py-16 sm:px-8 lg:py-20">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-8">
          <div className="flex flex-col justify-between gap-6 lg:col-span-4">
            <Link
              href="/"
              className="inline-flex w-fit items-center gap-2.5 text-base font-semibold tracking-tight text-white transition-opacity hover:opacity-90"
            >
              <Image
                src="/Logo/Logo-White-WithoutText.png"
                alt={APP_NAME}
                width={26}
                height={26}
                className="h-6 w-6 object-contain"
              />
              <span>{APP_NAME}</span>
            </Link>

            <div className="space-y-2 text-xs leading-relaxed text-neutral-400 sm:text-[13px]">
              <p>Jakarta Selatan, Indonesia, Jl. Kemang Raya No. 28</p>
              <p>0812-3456-7890</p>
              <p>
                <a
                  href="mailto:halo@athena.id"
                  className="transition-colors hover:text-white"
                >
                  halo@athena.id
                </a>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-8">
            {FOOTER_COLUMNS.map((column) => (
              <div key={column.title} className="space-y-3.5">
                <h3 className="text-xs font-semibold text-white">
                  {column.title}
                </h3>
                <ul className="space-y-2.5">
                  {column.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-xs text-neutral-400 transition-colors hover:text-white"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
