"use client";

import { useState } from "react";
import type { AdminOverview } from "@/lib/db/services/admin";

const number = new Intl.NumberFormat("id-ID");
const date = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Jakarta",
});

export function UsageChart({ days }: { days: AdminOverview["daily"] }) {
  const [range, setRange] = useState(7);
  const [selected, setSelected] = useState<string>();
  const period = days.slice(-range);
  const peak = Math.max(1, ...period.map((d) => d.tokens));
  const current =
    period.find((d) => d.day === selected) ?? period[period.length - 1];
  return (
    <section
      id="penggunaan"
      className="scroll-mt-20 rounded-2xl border border-slate-200 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Penggunaan AI</h2>
        <div className="flex rounded-lg bg-slate-100 p-1">
          {[7, 14, 30].map((n) => (
            <button
              key={n}
              aria-pressed={range === n}
              onClick={() => {
                setRange(n);
                setSelected(undefined);
              }}
              className="cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 aria-pressed:bg-white aria-pressed:text-blue-700 aria-pressed:shadow-sm"
            >
              {n} hari
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm text-slate-500">
        {date.format(new Date(current.day))} ·{" "}
        <strong className="text-blue-700">
          {number.format(current.tokens)} token
        </strong>{" "}
        · {number.format(current.runs)} permintaan
      </p>
      <div className="relative mt-5 flex h-44 border-b border-slate-200 bg-[linear-gradient(to_bottom,#edf1f7_1px,transparent_1px)] bg-size-[100%_25%]">
        {!period.some((d) => d.tokens) && (
          <p className="pointer-events-none absolute inset-0 grid place-items-center text-center text-sm text-slate-500">
            Belum ada pemakaian token pada periode ini.
          </p>
        )}
        {period.map((d) => (
          <button
            key={d.day}
            aria-label={
              date.format(new Date(d.day)) +
              ", " +
              number.format(d.tokens) +
              " token, " +
              d.runs +
              " permintaan"
            }
            onFocus={() => setSelected(d.day)}
            onMouseEnter={() => setSelected(d.day)}
            onClick={() => setSelected(d.day)}
            className="flex min-w-0 flex-1 cursor-pointer items-end justify-center"
          >
            <span
              className={
                "w-2/3 max-w-12 rounded-t-md " +
                (current.day === d.day ? "bg-blue-700" : "bg-blue-400")
              }
              style={{
                height: d.tokens
                  ? Math.max(1, (d.tokens / peak) * 100) + "%"
                  : 0,
              }}
            />
          </button>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-slate-500">
        {period.map((d, i) => (
          <span key={d.day} className="flex-1 text-center">
            {range === 7
              ? d.day.slice(-2)
              : (i % 5 === 0 || i === range - 1) && d.day.slice(-2)}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        {date.format(new Date(period[0].day))} –{" "}
        {date.format(new Date(period[range - 1].day))} WIB · Total{" "}
        {number.format(period.reduce((sum, d) => sum + d.tokens, 0))} token
      </p>
    </section>
  );
}
