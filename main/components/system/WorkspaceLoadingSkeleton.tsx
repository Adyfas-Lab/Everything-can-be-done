type SkeletonBlockProps = {
  className?: string;
};

function SkeletonBlock({ className = "" }: SkeletonBlockProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-[#eef1f5] motion-reduce:animate-none ${className}`}
    />
  );
}

export function CanvasLoadingSkeleton() {
  return (
    <div className="space-y-5 pb-20" aria-hidden="true">
      {[0, 1].map((frameIndex) => (
        <div
          key={frameIndex}
          className="rounded-2xl border border-line bg-surface p-4 shadow-[0_2px_10px_rgba(24,35,52,0.03)] sm:p-5"
        >
          <div className="mb-4 flex items-start justify-between gap-4 border-b border-line pb-3">
            <div className="min-w-0 flex-1 space-y-2">
              <SkeletonBlock className="h-4 w-44" />
              <SkeletonBlock className="h-3 w-64 max-w-full" />
            </div>
            <SkeletonBlock className="h-3 w-20" />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((cardIndex) => (
              <div
                key={cardIndex}
                className={`rounded-xl border border-line bg-surface-warm p-4 ${
                  cardIndex === 0 ? "md:col-span-2" : ""
                }`}
              >
                <SkeletonBlock className="mb-3 h-3 w-28" />
                <SkeletonBlock
                  className={`${cardIndex === 0 ? "h-7 w-40" : "h-5 w-32"}`}
                />
                <div className="mt-3 space-y-2">
                  <SkeletonBlock className="h-2.5 w-full" />
                  <SkeletonBlock className="h-2.5 w-4/5" />
                  {cardIndex === 0 && (
                    <SkeletonBlock className="h-2.5 w-2/3" />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function WorkspaceLoadingSkeleton({
  variant = "canvas",
}: {
  variant?: "welcome" | "canvas";
}) {
  if (variant === "welcome") {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="fixed inset-0 grid place-items-center bg-paper px-5"
      >
        <div className="flex w-full max-w-[700px] flex-col items-center gap-4">
          <SkeletonBlock className="h-4 w-28 rounded-full" />
          <SkeletonBlock className="h-10 w-[min(100%,520px)] rounded-xl" />
          <SkeletonBlock className="h-4 w-[min(100%,420px)]" />
          <div className="mt-3 w-full rounded-[24px] border border-line bg-surface p-4 shadow-[0_18px_48px_rgba(24,35,52,0.08)]">
            <SkeletonBlock className="h-14 w-full" />
            <div className="mt-3 flex items-center justify-between">
              <SkeletonBlock className="h-9 w-9 rounded-xl" />
              <SkeletonBlock className="h-10 w-10 rounded-2xl bg-accent/20" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="athena-workspace"
    >
      <div className="athena-canvas-viewport tool-select">
        <div className="athena-dot-grid" aria-hidden="true" />
        <div className="athena-canvas-world">
          <CanvasLoadingSkeleton />
        </div>
      </div>

      <aside
        aria-hidden="true"
        className="fixed top-4 bottom-4 left-4 z-[60] hidden w-[344px] flex-col overflow-hidden rounded-[20px] border border-white/85 bg-white/90 p-4 shadow-[0_12px_36px_rgba(24,35,52,0.10)] backdrop-blur-[18px] md:flex"
      >
        <div className="flex items-center justify-between border-b border-line pb-3">
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-6 w-6 rounded-lg" />
            <SkeletonBlock className="h-4 w-20" />
          </div>
          <SkeletonBlock className="h-7 w-20 rounded-lg" />
        </div>
        <div className="mt-4 space-y-2">
          <SkeletonBlock className="h-3 w-36" />
          {[0, 1, 2, 3].map((item) => (
            <SkeletonBlock key={item} className="h-8 w-full rounded-lg" />
          ))}
        </div>
        <div className="mt-auto space-y-2 border-t border-line pt-3">
          <SkeletonBlock className="h-14 w-full rounded-xl" />
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-8 w-8" />
            <SkeletonBlock className="h-8 w-8 rounded-lg" />
          </div>
        </div>
      </aside>

      <div
        aria-hidden="true"
        className="fixed top-4 right-4 left-4 z-50 hidden h-12 items-center justify-between rounded-2xl border border-line bg-surface/95 px-4 shadow-[0_6px_20px_rgba(24,35,52,0.06)] md:left-[376px] md:flex"
      >
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-4 w-28" />
          <SkeletonBlock className="h-3 w-16" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-8 w-8 rounded-lg" />
          <SkeletonBlock className="h-8 w-20 rounded-lg" />
          <SkeletonBlock className="h-8 w-20 rounded-lg" />
        </div>
      </div>
    </div>
  );
}
