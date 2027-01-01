"use client";

import { APP_NAME } from "@/lib/brand";
import { useRouter } from "next/navigation";
import { Plus, Check, LoaderCircle, RefreshCw } from "lucide-react";

import { AthenaBrandMenu } from "./AthenaBrandMenu";
import { useWorkspace } from "./WorkspaceContext";

export function WorkspaceHeader() {
  const router = useRouter();
  const {
    userEmail,
    refreshWorkspace,
    syncStatus,
    snapshot,
    auditOpen,
    setAuditOpen,

    userRole,
  } = useWorkspace();

  const frameCount = snapshot?.canvases.length ?? 0;
  const auditCount = snapshot?.auditLogs.length ?? 0;

  const Save =
    syncStatus === "memuat"
      ? LoaderCircle
      : syncStatus === "gagal"
        ? RefreshCw
        : Check;
  const syncLabel =
    syncStatus === "tersinkron"
      ? "Sukses"
      : syncStatus === "memuat"
        ? "Loading"
        : syncStatus === "gagal"
          ? "Gagal sinkron"
          : "Mode lokal";

  const syncIconColor =
    syncStatus === "tersinkron"
      ? "text-[#047857]"
      : syncStatus === "gagal"
        ? "text-rose-600"
        : "animate-spin text-blue-600";

  const newChat = () => router.push("/workspace");

  return (
    <header className="pointer-events-none fixed top-0 right-0 left-0 z-50 flex h-[56px] w-full items-center justify-between gap-3 px-4 pt-2">
      {/* Left: Floating Brand Menu Trigger */}
      <div className="pointer-events-auto shrink-0">
        <AthenaBrandMenu
          userRole={userRole}
          userEmail={userEmail}
          onNewChat={newChat}
          onToggleAudit={() => setAuditOpen(!auditOpen)}
          auditCount={auditCount}
          auditOpen={auditOpen}
        />
      </div>

      {/* Canvas status */}
      <div className="pointer-events-auto flex min-w-0 items-center gap-2">
        <div className="flex h-8 items-center gap-2 rounded-[10px] border border-[#E5E7EB] bg-white px-3 py-1 shadow-[0_2px_8px_rgba(0,0,0,0.05)]">
          <span className="hidden sm:block truncate text-[13px] leading-[18px] font-medium text-[#111827]">
            Kanvas {APP_NAME}
          </span>
          <span className="hidden text-[#9CA3AF] sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden text-[12px] leading-4 font-medium text-[#374151] tabular-nums sm:inline">
            {frameCount} kanvas
          </span>
          <span className="hidden sm:inline text-[#9CA3AF]" aria-hidden="true">
            ·
          </span>
          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1 text-[12px] leading-4 font-medium text-[#374151]"
          >
            <Save
              className={`h-[14px] w-[14px] ${syncIconColor}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            {syncStatus === "gagal" ? (
              <button
                type="button"
                onClick={() => void refreshWorkspace()}
                title="Coba lagi"
              >
                {syncLabel}
              </button>
            ) : (
              <span>{syncLabel}</span>
            )}
          </span>
        </div>
      </div>

      {/* Right: Floating New Chat */}
      <div className="pointer-events-auto flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={newChat}
          aria-label="New Chat"
          title="New Chat"
          className="inline-flex h-8 min-h-8 min-w-8 items-center gap-1.5 rounded-[10px] border border-[#E5E7EB] bg-white px-3 py-1 text-[12px] leading-4 font-medium text-[#111827] shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition-colors duration-150 ease-out hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] max-md:min-h-11 max-md:min-w-11"
        >
          <Plus
            className="h-[15px] w-[15px] text-[#6B7280]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">New Chat</span>
        </button>
      </div>
    </header>
  );
}
