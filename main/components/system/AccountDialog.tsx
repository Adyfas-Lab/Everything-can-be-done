"use client";
import { useEffect, useRef, useState } from "react";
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
export function AccountDialog({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [page, select] = useState("Akun"),
    [account, set] = useState<Account>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    ref.current?.showModal();
    fetch("/api/me/account", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        set(await r.json());
      })
      .catch(() => fail("Gagal mengambil informasi akun."));
  }, []);
  async function clear() {
    if (
      !account ||
      busy ||
      prompt(
        "Ketik HAPUS untuk menghapus seluruh percakapan secara permanen.",
      ) !== "HAPUS"
    )
      return;
    wait(true);
    try {
      const r = await fetch("/api/me/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "HAPUS", revision: account.revision }),
      });
      if (r.ok) {
        location.replace("/workspace");
        return;
      }
      fail((await r.json()).error || "Penghapusan belum selesai.");
    } catch {
      fail("Buka kembali pengaturan untuk memeriksa hasil penghapusan.");
    }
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
      aria-label="Pengaturan akun"
      className="m-auto w-[620px] max-w-[95vw] rounded-2xl bg-white text-sm text-slate-800 shadow-xl backdrop:bg-slate-900/30"
    >
      <div className="grid h-[420px] grid-cols-[150px_1fr]">
        <nav className="space-y-1 border-r border-slate-200 bg-slate-50 p-3">
          {["Akun", "Analisis", "Data"].map((x) => (
            <button
              key={x}
              aria-pressed={page === x}
              onClick={() => select(x)}
              className="block w-full rounded-lg p-2 text-left hover:bg-slate-100 aria-pressed:bg-blue-100 aria-pressed:text-blue-700"
            >
              {x}
            </button>
          ))}
        </nav>
        <section className="space-y-4 overflow-auto p-6">
          <button className="float-right" onClick={close}>
            Tutup
          </button>
          <h2 className="text-lg font-semibold">{page}</h2>
          {error && (
            <p role="alert" className="text-red-600">
              {error}
            </p>
          )}
          {!account && !error && "Memuat…"}
          {account &&
            (page === "Akun" ? (
              <>
                <p className="font-medium">{account.name}</p>
                <p>{account.email}</p>
                <p>Peran · {account.role}</p>
                <p>
                  Bergabung{" "}
                  {new Date(account.created).toLocaleDateString("id-ID")}
                </p>
                <form action={logoutAction}>
                  <button className="rounded-lg border px-3 py-2">
                    Keluar
                  </button>
                </form>
              </>
            ) : page === "Analisis" ? (
              <>
                <p className="text-2xl font-semibold">
                  {(input + output).toLocaleString("id-ID")} token
                </p>
                <p>{formatUsage(input, output)}</p>
                {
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
                }
              </>
            ) : (
              <>
                <p>
                  Hapus {account.count} percakapan beserta kanvas, data, memori
                  AI, dan lampiran khusus chat. Tindakan ini permanen.
                </p>
                <p>
                  Akun, kuota, catatan audit, file bersama, dan statistik token
                  tetap tersimpan.
                </p>
                <button
                  disabled={busy || !account.canClear}
                  className="rounded-lg bg-red-600 px-3 py-2 text-white"
                  onClick={clear}
                >
                  {!account.canClear
                    ? "Menunggu pembaruan database"
                    : busy
                      ? "Menghapus…"
                      : "Hapus semua chat"}
                </button>
              </>
            ))}
        </section>
      </div>
    </dialog>
  );
}
function UsageCharts({ groups }: { groups: [string, [string, number][]][] }) {
  return groups.map(([title, rows]) => {
    const max = rows.reduce((n, r) => Math.max(n, r[1]), 1);
    return (
      <details key={title} open={title === "Bulanan"}>
        <summary className="cursor-pointer font-medium">{title}</summary>
        {rows.map(([name, v], i) => (
          <div key={i} className="mt-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="truncate">{name}</span>
              {v.toLocaleString("id-ID")}
            </div>
            <div
              className="mt-1 h-1 rounded bg-blue-500"
              style={{ width: (v / max) * 100 + "%" }}
            />
          </div>
        ))}
      </details>
    );
  });
}
