import Image from "next/image";
import { APP_NAME } from "@/lib/brand";

interface LeaderItem {
  name: string;
  role: string;
  bio: string;
  imageSrc: string;
}

const LEADERS: LeaderItem[] = [
  {
    name: "Raka Pratama",
    role: "Co-Founder & CEO",
    bio: "Berpengalaman membangun operasional komersial dan sistem otomasi bisnis untuk jaringan ritel dan UMKM.",
    imageSrc: "/images/team/team-1.jpg",
  },
  {
    name: "Nadia Kusuma",
    role: "Co-Founder & CTO",
    bio: `Arsitek mesin verifikasi transaksi berlapis dan sistem kalkulasi deterministik di balik ${APP_NAME}.`,
    imageSrc: "/images/team/team-2.jpg",
  },
  {
    name: "Dimas Mahendra",
    role: "Head of Product & Finance",
    bio: "Lebih dari sepuluh tahun mendampingi pembukuan, margin, dan analisis arus kas pelaku usaha di Indonesia.",
    imageSrc: "/images/team/team-3.jpg",
  },
];

export function AboutTeamSection() {
  return (
    <section className="bg-[#141513] py-20 text-white sm:py-28">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              Tim di Balik Sistem
            </h2>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-[#9EA39A] sm:text-sm">
            Insinyur, arsitek data, dan pembangun produk yang berkolaborasi dari
            Jakarta dan berbagai kota secara remote.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {LEADERS.map((leader) => (
            <article
              key={leader.name}
              className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#2A2D28] bg-[#1C1E1B]"
            >
              <div className="relative h-[340px] w-full overflow-hidden bg-[#151714] sm:h-[360px]">
                <Image
                  src={leader.imageSrc}
                  alt={leader.name}
                  fill
                  unoptimized
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover object-top"
                />
              </div>

              <div className="flex flex-1 flex-col gap-1.5 p-6">
                <h3 className="text-base font-semibold text-white">
                  {leader.name}
                </h3>
                <p className="font-mono text-xs text-[#9EA39A]">{leader.role}</p>
                <p className="mt-2 text-xs leading-relaxed text-[#9EA39A] sm:text-[13px]">
                  {leader.bio}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
