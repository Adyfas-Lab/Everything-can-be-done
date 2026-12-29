"use client";

import { useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { SidebarComposer } from "@/components/Sidebar/SidebarComposer";
import { SidebarHeader } from "@/components/Sidebar/SidebarHeader";
import { SidebarMessageList } from "@/components/Sidebar/SidebarMessageList";
import type { PendingChatFile } from "@/lib/chat-attachments";
import { ApprovalCard } from "./ApprovalCard";

import { QuestionCard } from "./QuestionCard";
import { useWorkspace } from "./WorkspaceContext";

type CanvasChatSidebarProps = {
  autoScroll?: boolean;
  onNewChat?: () => void;
};

export function CanvasChatSidebar({
  autoScroll = true,
  onNewChat,
}: CanvasChatSidebarProps = {}) {
  const router = useRouter();
  const {
    sidebarOpen,
    setSidebarOpen,
    threads,
    activeThread,
    agentStatus,
    phaseState,
    phaseLabel,
    phaseElapsedMs,
    selectThread,
    deleteThread,
    sendMessage,
    answerQuestion,
    decideApprovalInterrupt,

    followup,
    resolveRun,
    pendingQuestion,
    pendingApproval,
    accountActive,
    userEmail,
    usageSummary,
  } = useWorkspace();
  const isRunning = agentStatus === "berjalan";

  function handleSend(message: string, files: PendingChatFile[]) {
    void sendMessage(message, files.length > 0 ? { uploads: files } : undefined);
  }

  const hasExtras =
    !accountActive ||

    Boolean(pendingQuestion) ||
    Boolean(pendingApproval);

  return (
    <>
      {!sidebarOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Buka sidebar"
          className="fixed top-4 left-4 z-[60] flex items-center gap-2 rounded-[12px] border border-[#e5e8ed] bg-white/95 px-3.5 py-2 text-xs font-semibold text-[#17191c] shadow-[0_8px_24px_rgba(24,35,52,0.08)] transition hover:bg-white"
        >
          <Menu className="h-3.5 w-3.5 text-[#4d5865]" aria-hidden="true" />
          <span>Sidebar</span>
        </button>
      )}

      <aside
        aria-label="Sidebar percakapan"
        className={`fixed top-4 bottom-4 left-4 z-[60] flex w-[min(90vw,344px)] flex-col overflow-hidden rounded-[20px] border border-white/85 bg-white/90 shadow-[0_12px_36px_rgba(24,35,52,0.10)] backdrop-blur-[18px] transition-all duration-300 ease-out md:w-[344px] ${
          sidebarOpen
            ? "translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-[calc(100%+24px)] opacity-0"
        }`}
      >
        <SidebarHeader
          onNewChat={onNewChat ?? (() => router.push("/workspace"))}
          onCollapse={() => setSidebarOpen(false)}
        />

        <SidebarMessageList
          threads={threads}
          activeThread={activeThread}
          onSelectThread={selectThread}
          onDeleteThread={deleteThread}
          autoScroll={autoScroll}
          agentRunning={isRunning}
          phaseState={phaseState}
          phaseLabel={phaseLabel}
          phaseElapsedMs={phaseElapsedMs}
          interactionKey={
            pendingQuestion?.decision_id ??
            pendingApproval?.decision_id ??
            followup?.runId
          }
        >
          {followup && resolveRun && (
            <div className="mb-2 py-2 text-xs">
              <p className="mb-2">
                {followup.action === "continue"
                  ? "Sebagian pekerjaan sudah selesai."
                  : "Proses terhenti."}{" "}
                Melanjutkan memakai satu kuota proses.
              </p>
              <button
                disabled={isRunning || !accountActive}
                className="rounded-lg bg-blue-600 px-3 py-2 text-white disabled:opacity-50"
                onClick={() => void resolveRun(false)}
              >
                {followup.action === "continue" ? "Lanjutkan" : "Coba lagi"}
              </button>
              <button
                disabled={isRunning}
                className="ml-2 px-2 py-2"
                onClick={() => void resolveRun(true)}
              >
                Sudah cukup
              </button>
            </div>
          )}
          {hasExtras && (
            <div className="space-y-2.5">
              {!accountActive && (
                <div
                  role="alert"
                  className="rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
                >
                  Akun nonaktif. Hubungi admin untuk mengaktifkan kembali.
                </div>
              )}

              {pendingQuestion && (
                <QuestionCard
                  question={pendingQuestion}
                  disabled={isRunning || !accountActive}
                  onAnswer={answerQuestion}
                />
              )}

              {pendingApproval && (
                <ApprovalCard
                  approval={pendingApproval}
                  disabled={isRunning || !accountActive}
                  onDecide={decideApprovalInterrupt}
                />
              )}
            </div>
          )}
        </SidebarMessageList>
        <div className="flex items-center justify-between gap-2 border-t border-line bg-white/80 px-3 py-1.5 text-[11px] text-ink-secondary">
          <span className="truncate">
            {!accountActive ? "Akun nonaktif" : "Siap membantu analisis"}
          </span>
          <span className="truncate tabular-nums" title={userEmail}>
            {usageSummary
              ? `${usageSummary.dailyRunsUsed}/${usageSummary.dailyRunsLimit} run`
              : userEmail}
          </span>
        </div>

        <SidebarComposer
          onSend={handleSend}
          disabled={
            isRunning ||
            !accountActive ||
            !!pendingApproval ||
            !!pendingQuestion
          }
          disabledReason={
            pendingApproval || pendingQuestion
              ? "Selesaikan pilihan di percakapan."
              : !accountActive
                ? "Akun nonaktif. Pengiriman pesan dimatikan."
                : isRunning
                  ? `${phaseState === "working" ? "Working" : "Thinking"}${
                      phaseLabel ? ` · ${phaseLabel}` : ""
                    }${
                      phaseElapsedMs
                        ? ` · ${Math.max(1, Math.round(phaseElapsedMs / 1000))}s`
                        : ""
                    }`
                  : undefined
          }
        />
      </aside>
    </>
  );
}
