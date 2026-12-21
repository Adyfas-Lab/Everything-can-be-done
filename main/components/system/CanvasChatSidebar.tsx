"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Menu, Upload } from "lucide-react";
import { SidebarComposer } from "@/components/Sidebar/SidebarComposer";
import { SidebarHeader } from "@/components/Sidebar/SidebarHeader";
import { SidebarMessageList } from "@/components/Sidebar/SidebarMessageList";
import { ApprovalCard } from "./ApprovalCard";
import { PlanPanel } from "./PlanPanel";
import { QuestionCard } from "./QuestionCard";
import { ToolTracePanel } from "./ToolTracePanel";
import { UploadDropzone } from "./UploadDropzone";
import { useWorkspace } from "./WorkspaceContext";

export function CanvasChatSidebar() {
  const router = useRouter();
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
    userEmail,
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
          onNewChat={() => router.push("/workspace")}
          onCollapse={() => setSidebarOpen(false)}
        />

        <SidebarMessageList
          threads={threads}
          activeThread={activeThread}
          onSelectThread={selectThread}
          onDeleteThread={deleteThread}
        />

        {hasExtras && (
          <div className="max-h-60 space-y-2.5 overflow-y-auto border-t border-line bg-surface-warm/70 px-3 py-2.5">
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

        <div className="flex items-center justify-between gap-2 border-t border-line bg-white/80 px-3 py-1.5 text-[11px] text-ink-secondary">
          <button
            type="button"
            disabled={!accountActive}
            aria-expanded={uploadOpen}
            onClick={() => setUploadOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-45"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{uploadOpen ? "Tutup unggah" : "Unggah CSV/XLSX"}</span>
          </button>
          <span className="truncate tabular-nums" title={userEmail}>
            {usageSummary
              ? `${usageSummary.dailyRunsUsed}/${usageSummary.dailyRunsLimit} run`
              : userEmail}
          </span>
        </div>

        <SidebarComposer
          prompt={prompt}
          onPromptChange={setPrompt}
          onSend={handleSend}
          disabled={isRunning || !accountActive}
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
