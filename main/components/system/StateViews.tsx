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
      aria-busy="true"
      className="w-full max-w-sm rounded-2xl border border-line bg-surface px-6 py-10 text-center"
    >
      <div
        className="mx-auto mb-4 w-40 animate-pulse space-y-2 motion-reduce:animate-none"
        aria-hidden="true"
      >
        <div className="mx-auto h-3 w-24 rounded-md bg-surface-sunken" />
        <div className="h-2.5 w-full rounded-md bg-surface-sunken" />
        <div className="mx-auto h-2.5 w-3/4 rounded-md bg-surface-sunken" />
      </div>
      <p className="text-sm leading-snug font-medium text-ink">{title}</p>
      <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-ink-secondary">
        {description}
      </p>
    </div>
  );
}

export function EmptyState({
  title = "Kanvas masih kosong",
  description = "Lampirkan file CSV/XLSX lewat kolom chat di sidebar untuk mulai melihat analisis.",
  actionLabel,
  onAction,
}: {
  title?: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="w-full max-w-md rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-10 text-center">
      <p className="text-sm leading-snug font-medium text-ink">{title}</p>
      <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-ink-secondary">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex h-8 items-center rounded-lg bg-accent-hover px-3 text-xs font-medium text-white transition-colors hover:bg-accent-strong"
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
      className="w-full max-w-md rounded-2xl border border-danger/20 bg-danger-soft px-6 py-10 text-center"
    >
      <p className="text-sm leading-snug font-medium text-danger">{title}</p>
      <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-danger/90">
        {message}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-hover"
        >
          Coba muat ulang
        </button>
      )}
    </div>
  );
}
