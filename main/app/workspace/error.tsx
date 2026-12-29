"use client";

export default function WorkspaceError({ retry }: { retry: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
      <section role="alert" className="max-w-sm space-y-4 text-center">
        <h1 className="text-xl font-semibold">Workspace belum bisa dibuka</h1>
        <p className="text-sm text-slate-600">
          Coba muat ulang. Jika masalah berulang, hubungi administrator.
        </p>
        <button
          type="button"
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white"
          onClick={() => retry()}
        >
          Coba lagi
        </button>
      </section>
    </main>
  );
}
