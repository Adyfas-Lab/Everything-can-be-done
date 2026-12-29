"use client";

import { useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { SidebarComposer } from "@/components/Sidebar/SidebarComposer";
import { SidebarMessageList } from "@/components/Sidebar/SidebarMessageList";
import { ApprovalCard } from "./ApprovalCard";
import { PlanPanel } from "./PlanPanel";
import { QuestionCard } from "./QuestionCard";
import { ToolTracePanel } from "./ToolTracePanel";
import { UploadDropzone } from "./UploadDropzone";
import { useWorkspace } from "./WorkspaceContext";

export function CanvasChatSidebar() {
  const {
    sidebarOpen,
    setSidebarOpen,
    threads,
    activeThread,
    agentStatus,
    selectThread,
    deleteThread,
    sendMessage,
    answerQuestion,
    decideApprovalInterrupt,
    planSteps,
    traces,
    pendingQuestion,
    pendingApproval,
    uploadFile,
    snapshot,
    accountActive,
    usageSummary,
  } = useWorkspace();
  const [prompt, setPrompt] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const isRunning = agentStatus === "berjalan";

  function handleSend() {
    const clean = prompt.trim();
    if (!clean || isRunning || !accountActive) return;
    setPrompt("");
    void sendMessage(clean);
  }

  const hasExtras =
    !accountActive ||
    planSteps.length > 0 ||
    traces.length > 0 ||
    Boolean(pendingQuestion) ||
    Boolean(pendingApproval) ||
    uploadOpen;

  const runsLabel = usageSummary
    ? `${usageSummary.dailyRunsUsed}/${usageSummary.dailyRunsLimit} runs`
    : undefined;

  return (
    <>
      {!sidebarOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open sidebar"
          title="Open sidebar"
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
        aria-label="Sidebar percakapan"
        className={`fixed top-[68px] bottom-4 left-4 z-40 flex w-[min(90vw,296px)] flex-col justify-between overflow-hidden rounded-[10px] border border-[#E5E7EB] bg-white shadow-[0_4px_12px_rgba(0,0,0,0.06)] transition-all duration-200 ease-out md:w-[296px] ${
          sidebarOpen
            ? "translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-[calc(100%+24px)] opacity-0"
        }`}
      >
        {/* Sidebar Header with Toggle */}
        <div className="flex flex-none items-center justify-between gap-2 px-3 pt-3 pb-2">
          <span
            title={activeThread.title || "Analysis Bisnis"}
            className="truncate px-1 text-[12px] leading-[14px] font-medium tracking-wider text-[#6B7280] uppercase"
          >
            {activeThread.title || "Analysis Bisnis"}
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[#E5E7EB] bg-white text-[#6B7280] transition-colors duration-150 ease-out hover:bg-[#F3F4F6] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
          >
            <PanelLeftClose
              className="h-[15px] w-[15px]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        </div>

        <SidebarMessageList
          threads={threads}
          activeThread={activeThread}
          onSelectThread={selectThread}
          onDeleteThread={deleteThread}
        />

        {hasExtras && (
          <div className="max-h-60 space-y-2.5 overflow-y-auto border-t border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2.5">
            {!accountActive && (
              <div
                role="alert"
                className="rounded-[8px] border border-danger/30 bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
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

            {planSteps.length > 0 && <PlanPanel steps={planSteps} />}
            {traces.length > 0 && <ToolTracePanel traces={traces} />}
            {uploadOpen && accountActive && (
              <UploadDropzone
                files={snapshot?.files ?? []}
                onUpload={uploadFile}
              />
            )}
          </div>
        )}

        <SidebarComposer
          prompt={prompt}
          onPromptChange={setPrompt}
          onSend={handleSend}
          disabled={isRunning || !accountActive}
          runsLabel={runsLabel}
          uploadOpen={uploadOpen}
          onToggleUpload={
            accountActive ? () => setUploadOpen((prev) => !prev) : undefined
          }
          disabledReason={
            !accountActive
              ? "Akun nonaktif. Pengiriman pesan dimatikan."
              : isRunning
                ? "Agen sedang memproses..."
                : undefined
          }
        />
      </aside>
    </>
  );
}