export default function AdminOverviewLoading() {
  return (
    <div className="space-y-6">
      <div className="h-8 w-64 rounded bg-[#e4e2dc]" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="h-28 rounded-md border border-[#e4e2dc] bg-white" />
        <div className="h-28 rounded-md border border-[#e4e2dc] bg-white" />
        <div className="h-28 rounded-md border border-[#e4e2dc] bg-white" />
      </div>
      <div className="h-44 w-full rounded-md border border-[#e4e2dc] bg-white" />
    </div>
  );
}
