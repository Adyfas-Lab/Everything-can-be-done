"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LogOut, Menu, Shield } from "lucide-react";
import { logoutAction } from "@/app/auth/actions";
import { SidebarHeader } from "@/components/Sidebar/SidebarHeader";
import type { RecentWorkspaceSession } from "@/lib/workspace-sessions";

type WelcomeSidebarProps = {
  open: boolean;
  sessions: RecentWorkspaceSession[];
  userEmail?: string;
  userRole?: "user" | "admin";
  onToggleOpen: (open: boolean) => void;
  onNewChat: () => void;
  onSelectSession: (session: RecentWorkspaceSession) => void;
};

type UsageState = {
  unlimited: boolean;
  remainingTokens: number;
  dailyRunsUsed: number;
  dailyRunsLimit: number;
};

export function WelcomeSidebar({
  open,
  sessions,
  userEmail = "",
  userRole = "user",
  onToggleOpen,
  onNewChat,
  onSelectSession,
}: WelcomeSidebarProps) {
  const [usage, setUsage] = useState<UsageState | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/me/usage")
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!active || !body?.limits) return;
        setUsage({
          unlimited: body.limits?.unlimited === true,
          remainingTokens: Number(body.remaining?.daily_tokens ?? 0),
          dailyRunsUsed: Number(body.usage?.daily?.runs ?? 0),
          dailyRunsLimit: Number(body.limits.daily_runs ?? 0),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => onToggleOpen(true)}
          aria-label="Buka sidebar"
          className="fixed top-4 left-4 z-[60] flex items-center gap-2 rounded-[12px] border border-[#e5e8ed] bg-white/95 px-3.5 py-2.5 text-xs font-semibold text-[#17191c] shadow-[0_12px_36px_rgba(24,35,52,0.10)] transition hover:bg-white"
        >
          <Menu className="h-3.5 w-3.5 text-[#4d5865]" aria-hidden="true" />
          <span>Buka sidebar</span>
        </button>
      )}

      <aside
        aria-label="Sidebar percakapan"
        className={`fixed top-4 bottom-4 left-4 z-[60] flex w-[min(88vw,344px)] flex-col overflow-hidden rounded-[20px] border border-white/85 bg-white/90 shadow-[0_12px_36px_rgba(24,35,52,0.10)] backdrop-blur-[18px] transition-all duration-300 ease-out md:w-[344px] ${
          open
            ? "translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-[calc(100%+24px)] opacity-0"
        }`}
      >
        <SidebarHeader
          onNewChat={onNewChat}
          onCollapse={() => onToggleOpen(false)}
        />

        <nav
          aria-label="Riwayat percakapan"
          className="min-h-0 flex-1 overflow-y-auto px-4 pt-3.5 pb-4 [scrollbar-color:rgba(148,163,184,0.35)_transparent] [scrollbar-width:thin]"
        >
          <div className="mb-2 flex w-full items-center justify-between text-left">
            <span className="text-[11px] font-semibold text-ink-secondary">
              Percakapan terbaru ({sessions.length})
            </span>
          </div>

          <div className="space-y-1">
            {sessions.map((session) => (
              <button
                key={session.id}
                type="button"
                onClick={() => onSelectSession(session)}
                className="flex w-full items-center justify-between gap-2 rounded-[9px] px-2.5 py-2 text-left text-xs text-ink-secondary transition hover:bg-[#f5f7fa] hover:text-[#17191c]"
              >
                <span className="min-w-0 flex-1 truncate">{session.title}</span>
                <span className="flex-none text-[11px] text-ink-muted">
                  {session.updatedAt}
                </span>
              </button>
            ))}

            {sessions.length === 0 && (
              <p className="px-2.5 py-2 text-xs leading-relaxed text-ink-secondary">
                Belum ada percakapan. Mulai dari kotak tanya di tengah.
              </p>
            )}
          </div>
        </nav>

        <div className="space-y-2 border-t border-line bg-surface-warm/80 px-4 py-3 text-xs">
          {userEmail && (
            <div className="truncate font-medium text-ink" title={userEmail}>
              {userEmail}
            </div>
          )}
          {usage && (
            <div className="flex items-center justify-between text-ink-secondary tabular-nums">
              <span>{usage.unlimited ? "Token tanpa batas" : `Sisa ${usage.remainingTokens.toLocaleString("id-ID")} token`}</span>
              <span>
                {usage.dailyRunsUsed}{!usage.unlimited && "/"+usage.dailyRunsLimit} run
              </span>
            </div>
          )}
          <div className="flex items-center gap-2">
            {userRole === "admin" && (
              <Link
                href="/admin"
                className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
              >
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Admin</span>
              </Link>
            )}
            <form action={logoutAction} className="flex-1">
              <button
                type="submit"
                className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 font-medium text-ink-secondary transition-colors hover:bg-danger-soft hover:text-danger"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </form>
          </div>
        </div>
      </aside>
    </>
  );
}
