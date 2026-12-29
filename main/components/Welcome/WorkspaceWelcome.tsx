"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { APP_NAME } from "@/lib/brand";
import { uploadChatFile, type PendingChatFile } from "@/lib/chat-attachments";
import {
  createWorkspaceSession,
  slugifyProjectName,
  type RecentWorkspaceSession,
} from "@/lib/workspace-sessions";
import { LogOut, MessageSquare, Search, X } from "lucide-react";
import { logoutAction } from "@/app/auth/actions";
import { AthenaBrandMenu } from "@/components/system/AthenaBrandMenu";

import { WelcomeComposer } from "./WelcomeComposer";

type WorkspaceWelcomeProps = {
  workspaceId?: string;
  userEmail?: string;
  userRole?: "user" | "admin";
  accountActive?: boolean;
};

function updatedLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return date.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

export function WorkspaceWelcome({
  workspaceId = "default",
  userEmail = "",
  userRole = "user",
  accountActive = true,
}: WorkspaceWelcomeProps) {
  const router = useRouter();
  const [usage, setUsage] = useState<number | null>(null);
  const [sessions, setSessions] = useState<RecentWorkspaceSession[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [allChatsOpen, setAllChatsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/me/usage", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (active && typeof body?.remaining?.daily_tokens === "number")
          setUsage(body.remaining.daily_tokens);
      })
      .catch(() => {});
    fetch(`/api/threads?workspaceId=${encodeURIComponent(workspaceId)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          body: {
            threads?: Array<{
              id: string;
              title: string;
              updatedAt: string;
            }>;
          } | null,
        ) => {
          if (!active || !Array.isArray(body?.threads)) return;
          setSessions(
            body.threads.map((row) => ({
              id: row.id,
              title: row.title || "Percakapan baru",
              project: slugifyProjectName(row.title || "percakapan"),
              updatedAt: updatedLabel(row.updatedAt),
            })),
          );
        },
      )
      .catch(() => {
        // Daftar percakapan bersifat pelengkap; form tetap bisa dipakai.
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const openSession = useCallback(
    (session: RecentWorkspaceSession) => {
      router.push(
        `/workspace/${encodeURIComponent(session.id)}/${encodeURIComponent(session.project)}`,
      );
    },
    [router],
  );

  const handleSubmit = useCallback(
    async (prompt: string, files: PendingChatFile[]) => {
      if (submitting || !accountActive) {
        return {
          ok: false,
          error: "Akun nonaktif. Pengiriman pesan dimatikan.",
        };
      }
      setSubmitting(true);
      try {
        let backendThreadId: string | undefined;
        try {
          const res = await fetch("/api/threads", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              workspaceId,
              title: prompt.trim().slice(0, 100),
            }),
          });
          if (res.ok) {
            const body = (await res.json()) as { thread?: { id?: string } };
            if (body.thread?.id) {
              backendThreadId = body.thread.id;
            }
          }
        } catch {
          // Fallback: thread backend akan dibuat saat stream pertama.
        }

        const uploaded = [];
        for (const item of files) {
          const result = await uploadChatFile({
            file: item.file,
            jenis: item.jenis,
            workspaceId,
            threadId: backendThreadId,
          });
          if (!result.ok) {
            return { ok: false, error: result.error };
          }
          uploaded.push(result.attachment);
        }

        const session = createWorkspaceSession(
          prompt,
          backendThreadId,
          uploaded.length > 0 ? uploaded : undefined,
        );
        openSession(session);
        return { ok: true };
      } finally {
        setSubmitting(false);
      }
    },
    [accountActive, openSession, submitting, workspaceId],
  );

  useEffect(() => {
    if (!allChatsOpen) return;
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, [allChatsOpen]);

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
          onImportData={
            accountActive && !submitting
              ? () => document.getElementById("welcome-upload")?.click()
              : undefined
          }
        />

        <div className="flex shrink-0 items-center gap-2">
          {usage !== null && (
            <span
              role="status"
              className="hidden h-8 items-center rounded-[10px] border border-[#E5E7EB] bg-white px-3 py-1 text-[12px] leading-4 font-medium text-[#374151] tabular-nums shadow-[0_2px_8px_rgba(0,0,0,0.05)] sm:inline-flex"
            >
              {usage.toLocaleString("id-ID")} token tersisa
            </span>
          )}

          <form action={logoutAction} title={userEmail}>
            <button
              type="submit"
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-[#E5E7EB] bg-white px-3 py-1 text-[12px] leading-4 font-medium text-[#111827] shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition-colors duration-150 ease-out hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
            >
              <LogOut
                className="h-[15px] w-[15px] text-[#6B7280]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Keluar</span>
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
                Mulai percakapan baru bersama{" "}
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
                  Percakapan terbaru
                </h2>
                <span className="text-[12px] leading-[14px] font-medium text-[#6B7280] tabular-nums">
                  {sessions.length} percakapan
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
                          <MessageSquare
                            className="h-4 w-4"
                            strokeWidth={1.75}
                          />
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
                      <span>Semua percakapan</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="rounded-[10px] border border-dashed border-[#E2E8F0] bg-white/80 px-4 py-5 text-center text-[13px] text-[#6B7280]">
                  Belum ada percakapan. Tulis pesan pertama di atas.
                </div>
              )}
            </section>
          </div>
        </main>
      </div>

      {/* Floating All Chats Search Modal */}
      {allChatsOpen && (
        <dialog
          ref={dialogRef}
          onCancel={() => setAllChatsOpen(false)}
          id="all-chats-modal"
          aria-modal="true"
          aria-labelledby="all-chats-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setAllChatsOpen(false);
            }
          }}
          className="fixed inset-0 m-auto flex h-dvh max-h-none w-full max-w-none items-center justify-center bg-transparent p-4 backdrop:bg-[#111827]/20 backdrop:backdrop-blur-[2px]"
        >
          <div className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-[10px] border border-[#E5E7EB] bg-white shadow-[0_16px_48px_rgba(0,0,0,0.14)]">
            <div className="flex items-center gap-2 border-b border-[#E5E7EB] px-4 py-3">
              <Search
                className="h-[18px] w-[18px] shrink-0 text-[#6B7280]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h2 id="all-chats-modal-title" className="sr-only">
                Semua percakapan
              </h2>
              <input
                type="search"
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    setAllChatsOpen(false);
                  }
                }}
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari percakapan..."
                aria-label="Cari percakapan"
                className="w-full border-0 bg-transparent p-0 text-[14px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-0"
              />
              <button
                type="button"
                aria-label="Tutup pencarian"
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
                  Tidak ada percakapan yang cocok.
                </p>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2">
              <span className="text-[12px] leading-[14px] font-medium text-[#6B7280] tabular-nums">
                {filteredSessions.length} percakapan
              </span>
              <span className="text-[12px] leading-[14px] font-medium text-[#6B7280]">
                Esc untuk menutup
              </span>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
