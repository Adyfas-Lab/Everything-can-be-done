export function DragPort({ id }: { id: string }) {
  return (
    <span
      data-drag-port
      role="button"
      tabIndex={0}
      aria-label="Hubungkan input ini ke tabel atau grafik tujuan"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/x-athena", id);
        e.dataTransfer.effectAllowed = "link";
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.currentTarget.click();
        }
      }}
      className="cursor-grab select-none rounded bg-blue-50 px-2 py-1 text-xs text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-hover"
      title="Seret ke tabel atau grafik tujuan, atau pilih komponen lalu klik Hubungkan"
    >
      ↗ Hubungkan
    </span>
  );
}
