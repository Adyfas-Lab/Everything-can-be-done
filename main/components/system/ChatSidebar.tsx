"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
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
    <div className="flex h-full min-h-0 flex-col bg-surface">
      <div className="flex flex-none items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          <span className="text-sm font-semibold tracking-tight text-ink">
            Asisten {APP_NAME}
          </span>
        </div>
        <button
          type="button"
          onClick={createThread}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
        >
          <Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Sesi baru</span>
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 [scrollbar-color:rgba(138,132,122,0.35)_transparent] [scrollbar-width:thin]">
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
