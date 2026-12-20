"use client";

import { Menu } from "lucide-react";
import { SidebarHeader } from "@/components/Sidebar/SidebarHeader";
import type { RecentWorkspaceSession } from "@/lib/workspace-sessions";

type WelcomeSidebarProps = {
  open: boolean;
  sessions: RecentWorkspaceSession[];
  onToggleOpen: (open: boolean) => void;
  onNewChat: () => void;
  onSelectSession: (session: RecentWorkspaceSession) => void;
};

export function WelcomeSidebar({
  open,
  sessions,
  onToggleOpen,
  onNewChat,
  onSelectSession,
}: WelcomeSidebarProps) {
  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => onToggleOpen(true)}
          aria-label="Buka sidebar"
          className="fixed top-4 left-4 z-[60] flex items-center gap-2 rounded-[12px] border border-[#e5e8ed] bg-white/85 px-3.5 py-2.5 text-[11px] font-semibold text-[#17191c] shadow-[0_12px_36px_rgba(24,35,52,0.10)] backdrop-blur-[18px] transition hover:bg-white"
        >
          <Menu className="h-3.5 w-3.5 text-[#4d5865]" />
          <span>Open sidebar</span>
        </button>
      )}

      <aside
        aria-label="Sidebar percakapan"
        className={`fixed top-4 bottom-4 left-4 z-[60] flex w-[min(88vw,344px)] flex-col overflow-hidden rounded-[20px] border border-white/85 bg-white/85 shadow-[0_12px_36px_rgba(24,35,52,0.10)] backdrop-blur-[18px] transition-all duration-300 ease-out md:w-[344px] ${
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
            <span className="text-[9px] font-extrabold tracking-[0.1em] text-[#929aa5] uppercase">
              RECENT CONVERSATIONS ({sessions.length})
            </span>
          </div>

          <div className="space-y-1">
            {sessions.map((session) => (
              <button
                key={session.id}
                type="button"
                onClick={() => onSelectSession(session)}
                className="flex w-full items-center justify-between gap-2 rounded-[9px] px-2.5 py-2 text-left text-[11px] text-[#69727d] transition hover:bg-[#f5f7fa] hover:text-[#17191c]"
              >
                <span className="min-w-0 flex-1 truncate">{session.title}</span>
                <span className="flex-none text-[9px] text-[#9aa2ad]">
                  {session.updatedAt}
                </span>
              </button>
            ))}

            {sessions.length === 0 && (
              <p className="px-2.5 py-2 text-[11px] leading-relaxed text-[#8c95a0]">
                Belum ada percakapan. Mulai dari kotak tanya di tengah.
              </p>
            )}
          </div>
        </nav>
      </aside>
    </>
  );
}
