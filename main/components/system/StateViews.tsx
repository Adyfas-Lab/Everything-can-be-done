"use client";

export function LoadingState({
  title = "Memuat analisis...",
  description = "Sedang mengambil snapshot workspace dan dataset deterministik.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center rounded-[18px] border border-[#e6ebf2] bg-white/90 px-6 py-14 text-center shadow-[0_6px_22px_rgba(35,51,72,0.04)]"
    >
      <div className="mb-3 h-7 w-7 animate-spin rounded-full border-2 border-[#dce6f5] border-t-[#4285f4]" />
      <p className="text-[13px] font-bold text-[#1f2630]">{title}</p>
      <p className="mt-1 max-w-sm text-[11px] text-[#7a8594]">{description}</p>
    </div>
  );
}

export function EmptyState({
  title = "Canvas masih kosong",
  description = "Unggah CSV/XLSX penjualan atau muat data demo untuk mulai melihat analisis.",
  actionLabel,
  onAction,
}: {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[18px] border border-dashed border-[#d8e0eb] bg-white/80 px-6 py-14 text-center">
      <p className="text-[14px] font-bold text-[#202733]">{title}</p>
      <p className="mt-1 max-w-md text-[12px] text-[#768292]">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 rounded-xl bg-[#4285f4] px-4 py-2 text-[12px] font-semibold text-white transition hover:bg-[#2868d7]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorState({
  title = "Terjadi kendala saat memuat data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-[18px] border border-rose-200 bg-rose-50/75 px-6 py-10 text-center"
    >
      <p className="text-[13px] font-bold text-rose-800">{title}</p>
      <p className="mt-1 max-w-md text-[11px] text-rose-700">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-xl border border-rose-200 bg-white px-3.5 py-1.5 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100/60"
        >
          Coba Muat Ulang
        </button>
      )}
    </div>
  );
}
