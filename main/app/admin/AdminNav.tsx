"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  ChartColumn,
  Database,
  Settings2,
  ScrollText,
  ShieldCheck,
  LogOut,
  PanelsTopLeft,
} from "lucide-react";
import { logoutAction } from "@/app/auth/actions";

const items = [
  ["Ringkasan", LayoutDashboard, "/admin"],
  ["Pengguna", Users, "/admin/users"],
  ["Penggunaan AI", ChartColumn, "/admin#penggunaan"],
  ["Basis data", Database, "/admin/database"],
  ["Sistem", Settings2, "/admin/stt"],
  ["Log audit", ScrollText, "/admin/audit"],
  ["Keamanan", ShieldCheck, "/admin/security"],
] as const;

export function AdminNav() {
  const path = usePathname();
  const row =
    "flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium";
  return (
    <aside className="border-b border-slate-200 bg-white lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:border-r lg:border-b-0">
      <nav
        aria-label="Navigasi admin"
        className="flex h-full gap-1 overflow-auto p-3 lg:flex-col lg:px-4 lg:py-6"
      >
        {items.map(([label, Icon, href]) => {
          const active =
            path === href ||
            (href === "/admin/users" && path.startsWith("/admin/users/"));
          return (
            <Link
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              className={
                row +
                (active
                  ? " bg-blue-50 text-blue-700"
                  : " text-slate-600 hover:bg-slate-50")
              }
            >
              <Icon size={18} />
              {label}
            </Link>
          );
        })}
        <Link
          href="/workspace"
          className={row + " mt-auto text-slate-600 hover:bg-slate-50"}
        >
          <PanelsTopLeft size={18} />
          Workspace
        </Link>
        <form action={logoutAction}>
          <button
            className={
              row +
              " w-full cursor-pointer text-slate-600 hover:bg-red-50 hover:text-red-700"
            }
          >
            <LogOut size={18} />
            Keluar
          </button>
        </form>
      </nav>
    </aside>
  );
}
