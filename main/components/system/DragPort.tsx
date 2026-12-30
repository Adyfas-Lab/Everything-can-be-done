export function DragPort({ id }: { id: string }) {
  return (
    <span
      data-drag-port
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/x-athena", id);
        e.dataTransfer.effectAllowed = "link";
      }}
      className="cursor-grab select-none rounded bg-blue-50 px-2 py-1 text-xs text-blue-700"
      title="Seret ke tabel atau grafik tujuan"
    >
      ↗ Hubungkan
    </span>
  );
}
