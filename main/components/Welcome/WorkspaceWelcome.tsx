"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, MessageSquare, Search, X } from "lucide-react";
import { logoutAction } from "@/app/auth/actions";
import { AthenaBrandMenu } from "@/components/system/AthenaBrandMenu";
import { APP_NAME } from "@/lib/brand";
import {
  createWorkspaceSession,
  listRecentSessions,
  type RecentWorkspaceSession,
} from "@/lib/workspace-sessions";
import { WelcomeComposer } from "./WelcomeComposer";

type WorkspaceWelcomeProps = {
  workspaceId?: string;
  userEmail?: string;
  userRole?: "user" | "admin";
  accountActive?: boolean;
};

type UsageState = {
  remainingTokens: number;
  dailyRunsUsed: number;
  dailyRunsLimit: number;
};

export function WorkspaceWelcome({
  userRole = "user",
  accountActive = true,
}: WorkspaceWelcomeProps) {
  const router = useRouter();
  const [sessions, setSessions] = useState<RecentWorkspaceSession[]>([]);
  const [usage, setUsage] = useState<UsageState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [allChatsOpen, setAllChatsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) setSessions(listRecentSessions());
    }, 0);

    fetch("/api/me/usage")
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!active || !body?.limits) return;
        setUsage({
          remainingTokens: Number(body.remaining?.daily_tokens ?? 0),
          dailyRunsUsed: Number(body.usage?.today?.runs ?? 0),
          dailyRunsLimit: Number(body.limits.daily_runs ?? 0),
        });
      })
      .catch(() => {});

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!allChatsOpen) return;
    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 20);
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAllChatsOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [allChatsOpen]);

  const openSession = useCallback(
    (session: RecentWorkspaceSession) => {
      router.push(
        `/workspace/${encodeURIComponent(session.id)}/${encodeURIComponent(session.project)}`,
      );
    },
    [router],
  );

  const handleSubmit = useCallback(
    (prompt: string) => {
      if (submitting || !accountActive) return;
      setSubmitting(true);
      const session = createWorkspaceSession(prompt);
      openSession(session);
    },
    [accountActive, openSession, submitting],
  );

  const recentSessions = useMemo(() => sessions.slice(0, 4), [sessions]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((item) => item.title.toLowerCase().includes(q));
  }, [searchQuery, sessions]);

  return (
    <div className="athena-welcome flex min-h-screen flex-col">
      {/* Transparent Floating Top Navbar */}
      <header className="z-30 flex h-[56px] w-full shrink-0 items-center justify-between gap-4 px-4 pt-2">
        <AthenaBrandMenu
          userRole={userRole}
          onNewChat={() => document.getElementById("welcome-prompt")?.focus()}
          onImportData={() =>
            handleSubmit("Saya ingin mengunggah file CSV/XLSX untuk dianalisis.")
          }
        />

        <div className="flex shrink-0 items-center gap-2">
          {usage && (
            <span
              role="status"
              className="hidden h-8 items-center rounded-[10px] border border-[#E5E7EB] bg-white px-3 py-1 text-[12px] leading-4 font-medium text-[#374151] tabular-nums shadow-[0_2px_8px_rgba(0,0,0,0.05)] sm:inline-flex"
            >
              {usage.remainingTokens.toLocaleString("en-US")} tokens left
            </span>
          )}

          <form action={logoutAction}>
            <button
              type="submit"
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-[#E5E7EB] bg-white px-3 py-1 text-[12px] leading-4 font-medium text-[#111827] shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition-colors duration-150 ease-out hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
            >
              <LogOut
                className="h-[15px] w-[15px] text-[#6B7280]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Sign out</span>
            </button>
          </form>
        </div>
      </header>

      {/* Main Centered Landing Prompt Area */}
      <div className="flex min-h-0 flex-1 p-4">
        <main className="flex min-w-0 flex-1 flex-col items-center justify-center px-2 pb-6 sm:px-6">
          <div className="flex w-full max-w-2xl flex-col items-center gap-5 text-center">
            <div className="flex max-w-xl flex-col items-center gap-3">
              <h1 className="text-[30px] leading-tight font-bold tracking-tight text-[#111827] sm:text-[36px]">
                Start a new conversation with{" "}
                <span className="text-[#0066FF]">{APP_NAME}</span>
              </h1>
            </div>

            {!accountActive && (
              <div
                role="alert"
                className="w-full rounded-[10px] border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
              >
                Akun nonaktif. Hubungi admin untuk mengaktifkan kembali.
              </div>
            )}

            <WelcomeComposer
              onSubmit={handleSubmit}
              disabled={submitting || !accountActive}
            />

            {/* Recent Chats Section */}
            <section
              aria-labelledby="recent-chats-heading"
              className="flex w-full flex-col gap-2 text-left"
            >
              <div className="flex items-center justify-between px-1">
                <h2
                  id="recent-chats-heading"
                  className="text-[12px] leading-[14px] font-medium tracking-wider text-[#6B7280] uppercase"
                >
                  Recent chats
                </h2>
                <span className="text-[12px] leading-[14px] font-medium text-[#6B7280] tabular-nums">
                  {sessions.length}{" "}
                  {sessions.length === 1 ? "conversation" : "conversations"}
                </span>
              </div>

              {recentSessions.length > 0 ? (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {recentSessions.map((session) => (
                      <button
                        key={session.id}
                        type="button"
                        onClick={() => openSession(session)}
                        className="group flex items-start gap-2.5 rounded-[10px] border border-[#E5E7EB] bg-white p-3 text-left shadow-[0_2px_8px_rgba(0,0,0,0.04)] transition-colors duration-150 hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
                      >
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] transition-colors group-hover:text-[#0066FF]"
                          aria-hidden="true"
                        >
                          <MessageSquare className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="truncate text-[14px] leading-5 font-semibold tracking-[-0.005em] text-[#111827]">
                            {session.title}
                          </span>
                          <span className="text-[12px] leading-[14px] font-medium text-[#6B7280] tabular-nums">
                            {session.updatedAt}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      aria-expanded={allChatsOpen}
                      aria-controls="all-chats-modal"
                      onClick={() => {
                        setSearchQuery("");
                        setAllChatsOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] leading-4 font-medium text-[#111827] shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition-colors duration-150 hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
                    >
                      <Search
                        className="h-[15px] w-[15px] text-[#6B7280]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>All chats</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="rounded-[10px] border border-dashed border-[#E2E8F0] bg-white/80 px-4 py-5 text-center text-[13px] text-[#6B7280]">
                  No recent conversations yet. Start typing above to begin.
                </div>
              )}
            </section>
          </div>
        </main>
      </div>

      {/* Floating All Chats Search Modal */}
      {allChatsOpen && (
        <div
          id="all-chats-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="all-chats-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setAllChatsOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/20 p-4 backdrop-blur-[2px]"
        >
          <div className="flex w-full max-w-lg flex-col overflow-hidden rounded-[10px] border border-[#E5E7EB] bg-white shadow-[0_16px_48px_rgba(0,0,0,0.14)]">
            <div className="flex items-center gap-2 border-b border-[#E5E7EB] px-4 py-3">
              <Search
                className="h-[18px] w-[18px] shrink-0 text-[#6B7280]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h2 id="all-chats-modal-title" className="sr-only">
                All chats
              </h2>
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search all chats..."
                aria-label="Search all chats"
                className="w-full border-0 bg-transparent p-0 text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-0"
              />
              <button
                type="button"
                aria-label="Close all chats"
                onClick={() => setAllChatsOpen(false)}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[#6B7280] transition-colors duration-150 hover:bg-[#F3F4F6] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="flex max-h-80 flex-col gap-1 overflow-y-auto p-2">
              {filteredSessions.map((session) => (
                <button
                  key={session.id}
                  type="button"
                  onClick={() => {
                    setAllChatsOpen(false);
                    openSession(session);
                  }}
                  className="group flex items-center justify-between gap-2 rounded-[6px] px-3 py-2 text-left transition-colors duration-150 hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <MessageSquare
                      className="h-4 w-4 shrink-0 text-[#6B7280] group-hover:text-[#0066FF]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="truncate text-[13px] leading-[18px] font-medium text-[#111827]">
                      {session.title}
                    </span>
                  </div>
                  <span className="shrink-0 text-[12px] leading-[14px] font-medium text-[#6B7280] tabular-nums">
                    {session.updatedAt}
                  </span>
                </button>
              ))}

              {filteredSessions.length === 0 && (
                <p className="px-3 py-4 text-center text-[13px] font-medium text-[#6B7280]">
                  No matching chats found.
                </p>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2">
              <span className="text-[12px] leading-[14px] font-medium text-[#6B7280] tabular-nums">
                {filteredSessions.length}{" "}
                {filteredSessions.length === 1 ? "conversation" : "conversations"}
              </span>
              <span className="text-[12px] leading-[14px] font-medium text-[#6B7280]">
                Esc to close
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}