"use client";

import { useState } from "react";
import { PlusIcon, SparkleIcon } from "@/components/Sidebar/sidebar-icons";
import { APP_NAME } from "@/lib/brand";
import { ApprovalCard } from "./ApprovalCard";
import { ChatComposer } from "./ChatComposer";
import { MessageList } from "./MessageList";
import { PlanPanel } from "./PlanPanel";
import { QuestionCard } from "./QuestionCard";
import { ThreadList } from "./ThreadList";
import { ToolTracePanel } from "./ToolTracePanel";
import { UploadDropzone } from "./UploadDropzone";
import { useWorkspace } from "./WorkspaceContext";

export function ChatSidebar() {
  const {
    threads,
    activeThread,
    activeThreadId,
    agentStatus,
    agentError,
    snapshot,
    planSteps,
    traces,
    pendingQuestion,
    pendingApproval,
    createThread,
    selectThread,
    deleteThread,
    sendMessage,
    answerQuestion,
    decideApprovalInterrupt,
    uploadFile,
  } = useWorkspace();

  const [uploadOpen, setUploadOpen] = useState(false);
  const isRunning = agentStatus === "berjalan";

  return (
    <div className="flex h-full min-h-0 flex-col bg-white/85 backdrop-blur-md">
      <div className="flex flex-none items-center justify-between gap-2 border-b border-[#e5e8ed]/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <SparkleIcon className="h-3.5 w-3.5 text-[#4285f4]" />
          <span className="text-[12px] font-bold tracking-[-0.01em] text-[#17191c]">
            Asisten {APP_NAME}
          </span>
        </div>
        <button
          type="button"
          onClick={createThread}
          className="inline-flex items-center gap-1 rounded-[9px] border border-[#e5e8ed] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#4d5865] transition hover:bg-[#f5f7fa]"
        >
          <PlusIcon className="h-3 w-3" />
          <span>Sesi baru</span>
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 [scrollbar-color:rgba(148,163,184,0.35)_transparent] [scrollbar-width:thin]">
        <ThreadList
          threads={threads}
          activeThreadId={activeThreadId}
          onSelectThread={selectThread}
          onDeleteThread={deleteThread}
        />

        {uploadOpen && (
          <UploadDropzone
            files={snapshot?.files ?? []}
            onUpload={uploadFile}
          />
        )}

        <PlanPanel steps={planSteps} />
        <ToolTracePanel traces={traces} />

        {pendingQuestion && (
          <QuestionCard
            question={pendingQuestion}
            disabled={isRunning}
            onAnswer={answerQuestion}
          />
        )}

        {pendingApproval && (
          <ApprovalCard
            approval={pendingApproval}
            disabled={isRunning}
            onDecide={decideApprovalInterrupt}
          />
        )}

        <MessageList thread={activeThread} isAgentRunning={isRunning} />
      </div>

      <ChatComposer
        disabled={isRunning}
        error={agentError}
        onSend={sendMessage}
        uploadOpen={uploadOpen}
        onToggleUpload={() => setUploadOpen((prev) => !prev)}
      />
    </div>
  );
}
