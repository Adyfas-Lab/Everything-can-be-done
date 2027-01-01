"use client";
import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  Database,
  LogOut,
  Settings2,
  Shield,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { logoutAction } from "@/app/auth/actions";
import { formatUsage } from "@/lib/token-label";

type Account = {
  name: string;
  email: string;
  role: string;
  created: string;
  daily: { day: string; input: number; output: number }[];
  chats: { title: string; total: number }[];
  count: number;
  canClear: boolean;
  revision: string;
};
const SETTINGS_PAGES = [
  { label: "Akun", Icon: UserRound },
  { label: "Analisis", Icon: BarChart3 },
  { label: "Data", Icon: Database },
] as const;

type SettingsPage = (typeof SETTINGS_PAGES)[number]["label"];

export function AccountDialog({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [page, select] = useState<SettingsPage>("Akun"),
    [account, set] = useState<Account>(),
    [error, fail] = useState(""),
    [confirmation, setConfirmation] = useState<string | null>(null),
    [busy, wait] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const controller = new AbortController();
    fetch("/api/me/account", { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = (await r.json()) as Account;
        if (!controller.signal.aborted) set(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail("Gagal mengambil informasi akun.");
      });
    return () => controller.abort();
  }, []);
  async function clear() {
    if (!account?.canClear || busy || confirmation !== "HAPUS") return;
    fail("");
    wait(true);
    try {
      const r = await fetch("/api/me/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: confirmation, revision: account.revision }),
      });
      if (r.ok) {
        location.replace("/workspace");
        return;
      }
      fail((await r.json()).error || "Penghapusan belum selesai.");
    } catch {
      fail("Buka kembali pengaturan untuk memeriksa hasil penghapusan.");
    }
    setConfirmation(null);
    wait(false);
  }
  const days = account?.daily ?? [],
    input = days.reduce((a, x) => a + x.input, 0),
    output = days.reduce((a, x) => a + x.output, 0);
  const months = new Map<string, number>();
  for (const d of days) {
    const m = d.day.slice(0, 7);
    months.set(m, (months.get(m) ?? 0) + d.input + d.output);
  }
  return (
    <dialog
      ref={ref}
      onClose={close}
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close();
      }}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="account-settings-title"
      className="m-auto w-[680px] max-w-[calc(100%-1.5rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white text-sm text-slate-800 shadow-2xl backdrop:bg-slate-900/35"
    >
      <div className="flex h-[480px] max-h-[calc(100dvh-1.5rem)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-4 py-3 sm:px-6">
          <h2
            id="account-settings-title"
            className="flex items-center gap-2.5 text-base font-semibold text-slate-900"
          >
            <Settings2
              size={18}
              className="text-slate-500"
              aria-hidden="true"
            />
            Pengaturan akun
          </h2>
          <button
            type="button"
            aria-label="Tutup pengaturan akun"
            onClick={() => ref.current?.close()}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 max-md:min-h-11 max-md:min-w-11"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] sm:grid-cols-[160px_minmax(0,1fr)] sm:grid-rows-1">
          <nav
            aria-label="Bagian pengaturan akun"
            className="grid grid-cols-3 content-start gap-1 border-b border-slate-200 bg-slate-50 p-2 sm:grid-cols-1 sm:border-r sm:border-b-0 sm:p-3"
          >
            {SETTINGS_PAGES.map(({ label, Icon }) => (
              <button
                key={label}
                type="button"
                aria-pressed={page === label}
                disabled={busy}
                onClick={() => {
                  setConfirmation(null);
                  select(label);
                }}
                className="flex min-h-10 items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600 aria-pressed:bg-blue-50 aria-pressed:text-blue-700 sm:justify-start sm:px-3 sm:text-sm"
              >
                <Icon size={16} className="shrink-0" aria-hidden="true" />
                {label}
              </button>
            ))}
          </nav>

          <section
            aria-labelledby="account-panel-title"
            className="min-w-0 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6"
          >
            <h3
              id="account-panel-title"
              className="text-lg font-semibold text-slate-900"
            >
              {page}
            </h3>
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700"
              >
                {error}
              </p>
            )}
            {!account && !error && (
              <p role="status" className="text-slate-500">
                Memuat informasi akun…
              </p>
            )}
            {account &&
              (page === "Akun" ? (
                <>
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <div className="flex items-center gap-3 p-4">
                      <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700">
                        <UserRound size={22} aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold wrap-anywhere text-slate-900">
                          {account.name}
                        </p>
                        <p className="mt-0.5 wrap-anywhere text-slate-600">
                          {account.email}
                        </p>
                      </div>
                    </div>
                    <dl className="grid gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:grid-cols-2">
                      <div>
                        <dt className="flex items-center gap-1.5 text-xs text-slate-600">
                          <Shield size={14} aria-hidden="true" />
                          Peran
                        </dt>
                        <dd className="mt-1 font-medium">
                          {account.role === "admin" ? "Admin" : "Pengguna"}
                        </dd>
                      </div>
                      <div>
                        <dt className="flex items-center gap-1.5 text-xs text-slate-600">
                          <CalendarDays size={14} aria-hidden="true" />
                          Bergabung
                        </dt>
                        <dd className="mt-1 font-medium">
                          {new Date(account.created).toLocaleDateString(
                            "id-ID",
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <form action={logoutAction}>
                    <button
                      type="submit"
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 font-medium hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
                    >
                      <LogOut size={16} aria-hidden="true" />
                      Keluar
                    </button>
                  </form>
                </>
              ) : page === "Analisis" ? (
                <>
                  <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                    <p className="text-xs font-medium text-blue-800">
                      Total penggunaan token
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
                      {(input + output).toLocaleString("id-ID")} token
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {formatUsage(input, output)}
                    </p>
                  </div>
                  <UsageCharts
                    groups={[
                      ["Bulanan", [...months]],
                      ["Harian", days.map((d) => [d.day, d.input + d.output])],
                      [
                        "Percakapan",
                        account.chats.map((c) => [c.title, c.total]),
                      ],
                    ]}
                  />
                </>
              ) : (
                <div className="space-y-3 rounded-xl border border-red-200 bg-red-50/60 p-4">
                  <h4 className="flex items-center gap-2 font-semibold text-red-800">
                    <Trash2 size={16} aria-hidden="true" />
                    Hapus riwayat chat
                  </h4>
                  <p className="leading-relaxed">
                    Hapus {account.count} percakapan beserta kanvas, data,
                    memori AI, dan lampiran khusus chat. Tindakan ini permanen.
                  </p>
                  <p className="leading-relaxed text-slate-600">
                    Akun, kuota, catatan audit, file bersama, dan statistik
                    token tetap tersimpan.
                  </p>
                  {confirmation !== null && (
                    <label className="block font-medium text-red-900">
                      Ketik HAPUS untuk mengonfirmasi penghapusan permanen.
                      <input
                        autoFocus
                        autoComplete="off"
                        spellCheck={false}
                        disabled={busy}
                        value={confirmation}
                        onChange={(event) => setConfirmation(event.target.value)}
                        className="mt-2 block w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-slate-900 focus:outline-2 focus:outline-red-700"
                      />
                    </label>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {confirmation !== null && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmation(null)}
                        className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 font-medium hover:bg-slate-50"
                      >
                        Batal
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={
                        busy || !account.canClear ||
                        (confirmation !== null && confirmation !== "HAPUS")
                      }
                      className="min-h-10 rounded-lg bg-red-700 px-3 font-medium text-white enabled:hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-50"
                      onClick={confirmation === null ? () => setConfirmation("") : clear}
                    >
                      {!account.canClear
                        ? "Menunggu pembaruan database"
                        : busy
                          ? "Menghapus…"
                          : confirmation === null
                            ? "Hapus semua chat"
                            : "Hapus permanen"}
                    </button>
                  </div>
                </div>
              ))}
          </section>
        </div>
      </div>
    </dialog>
  );
}

function UsageCharts({ groups }: { groups: [string, [string, number][]][] }) {
  return groups.map(([title, rows]) => {
    const max = rows.reduce((n, r) => Math.max(n, r[1]), 1);
    return (
      <details
        key={title}
        open={title === "Bulanan"}
        className="group rounded-xl border border-slate-200 bg-white"
      >
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2.5 font-medium focus-visible:outline-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
          <ChevronDown
            size={16}
            className="shrink-0 text-slate-500 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
          <span>{title}</span>
        </summary>
        <div className="space-y-3 border-t border-slate-100 px-3 py-3">
          {rows.length === 0 && (
            <p className="text-xs text-slate-500">Belum ada data penggunaan.</p>
          )}
          {rows.map(([name, value], index) => (
            <div key={index} className="space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <span className="min-w-0 truncate" title={name}>
                  {name}
                </span>
                <span className="shrink-0 tabular-nums">
                  {value.toLocaleString("id-ID")}
                </span>
              </div>
              <div
                aria-hidden="true"
                className="h-1.5 rounded-full bg-slate-100"
              >
                <div
                  className="h-full rounded-full bg-blue-600"
                  style={{ width: (value / max) * 100 + "%" }}
                />
              </div>
            </div>
          ))}
        </div>
      </details>
    );
  });
}
