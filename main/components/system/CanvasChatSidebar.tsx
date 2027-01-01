"use client";

import { useContext } from "react";
import { PagesContext, BoardCard } from "./WorkspacePages";
import { compactTokens, formatUsage } from "@/lib/token-label";
import { useRouter } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { SidebarComposer } from "@/components/Sidebar/SidebarComposer";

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
  const view = useContext(PagesContext);
  const {
    sidebarOpen: desktopOpen,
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
    tokenRuns = {},
    sentTargets,
    selection = [],
    selectTargets,
    snapshot,
  } = useWorkspace();
  const sidebarOpen = view?.mobile || desktopOpen;
  const values = Object.values(tokenRuns);
  const input = values.reduce((a, b) => a + b.input_tokens, 0),
    output = values.reduce((a, b) => a + b.output_tokens, 0);
  const isRunning = agentStatus === "berjalan";

  const targets = selection.flatMap((id) => {
    const name =
      snapshot?.canvases.find((f) => f.id === id)?.nama ??
      snapshot?.components.find((w) => w.id === id)?.title;
    return name ? [{ id, name }] : [];
  });
  function handleSend(message: string, files: PendingChatFile[]) {
    void sendMessage(message, {
      uploads: files,
      selection: targets.map((t) => t.id),
    });
  }

  const hasExtras =
    !accountActive || Boolean(pendingQuestion) || Boolean(pendingApproval);

  return (
    <>
      {!sidebarOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Buka percakapan"
          title="Buka percakapan"
          className="fixed top-[68px] left-4 z-40 inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-[#E5E7EB] bg-white px-3 text-[12px] font-medium text-[#111827] shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition-colors duration-150 hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
        >
          <PanelLeftOpen
            className="h-4 w-4 text-[#6B7280]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Chat</span>
        </button>
      )}

      <aside
        inert={!sidebarOpen}
        aria-label="Sidebar percakapan"
        className={`fixed top-[68px] bottom-4 left-4 z-40 flex w-[min(90vw,336px)] flex-col justify-between overflow-hidden rounded-[10px] border border-[#E5E7EB] bg-white shadow-[0_4px_12px_rgba(0,0,0,0.06)] transition-[transform,opacity] duration-200 ease-out md:w-[336px] ${
          sidebarOpen
            ? "translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-[calc(100%+24px)] opacity-0"
        }`}
      >
        {/* Sidebar Header with Toggle */}
        <div className="flex flex-none items-center justify-between gap-2 px-3 pt-3 pb-2">
          <span
            title={activeThread.title || "Analisis bisnis"}
            className="min-w-0 flex-1 truncate px-1 text-xs leading-4 font-medium text-ink-secondary"
          >
            {activeThread.title || "Analisis bisnis"}
          </span>
          <button
            type="button"
            aria-label="Chat baru"
            title="Chat baru"
            className="grid min-h-6 min-w-6 place-items-center rounded-md p-1 text-ink-secondary hover:bg-surface-hover max-md:min-h-11 max-md:min-w-11"
            onClick={onNewChat ?? (() => router.push("/workspace"))}
          >
            <Plus size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            data-collapse-chat
            aria-label="Tutup percakapan"
            title="Tutup percakapan"
            className="inline-flex h-7 w-7 min-h-6 min-w-6 shrink-0 items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#6B7280] transition-colors duration-150 ease-out hover:bg-[#F3F4F6] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] max-md:min-h-11 max-md:min-w-11"
          >
            <PanelLeftClose
              className="h-[15px] w-[15px]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        </div>

        {view?.mobile && <BoardCard view={view} />}
        <SidebarMessageList
          threads={threads}
          activeThread={activeThread}
          onSelectThread={selectThread}
          onDeleteThread={deleteThread}
          autoScroll={autoScroll}
          agentRunning={isRunning}
          phaseState={phaseState}
          phaseLabel={phaseLabel}
          sentTargets={sentTargets}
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
                type="button"
                disabled={isRunning || !accountActive}
                className="rounded-lg bg-blue-600 px-3 py-2 text-white disabled:opacity-50"
                onClick={() => void resolveRun(false)}
              >
                {followup.action === "continue" ? "Lanjutkan" : "Coba lagi"}
              </button>
              <button
                type="button"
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
        {targets.length > 0 && (
          <div className="flex max-h-[min(14dvh,112px)] shrink-0 flex-wrap gap-1 overflow-auto px-3 pt-2">
            {targets.map((t) => (
              <button
                type="button"
                key={t.id}
                className="max-w-full truncate rounded-md bg-blue-50 px-2 py-1 text-xs text-blue-700"
                title={"Lepas " + t.name}
                onClick={() =>
                  selectTargets?.(selection.filter((id) => id !== t.id))
                }
              >
                {t.name} ×
              </button>
            ))}
          </div>
        )}
        <SidebarComposer
          uploadId="sidebar-upload"
          usageLabel={compactTokens(input + output) + " token"}
          usageTitle={formatUsage(input, output)}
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
