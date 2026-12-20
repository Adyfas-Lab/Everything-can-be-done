"use client";

export default function AdminOverviewError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="rounded-md border border-[#fecaca] bg-[#fef2f2] p-6">
      <h1 className="text-lg font-semibold text-[#991b1b]">
        Gagal memuat ringkasan admin. Coba lagi.
      </h1>
      <p className="mt-1 text-sm text-[#7f1d1d]">
        Terjadi kendala saat mengambil agregat akun dan kuota dari server.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 inline-flex min-h-[44px] items-center rounded border border-[#991b1b] bg-white px-4 text-sm font-medium text-[#991b1b] hover:bg-[#fee2e2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#991b1b]"
      >
        Muat ulang
      </button>
    </section>
  );
}
