"use client";

import { useRouter } from "next/navigation";
import { LogOut, Save } from "lucide-react";
import { logoutAction } from "@/app/auth/actions";
import { AthenaBrandMenu } from "./AthenaBrandMenu";
import { useWorkspace } from "./WorkspaceContext";

export function WorkspaceHeader() {
  const router = useRouter();
  const {
    sidebarOpen,
    setSidebarOpen,
    syncStatus,
    snapshot,
    auditOpen,
    setAuditOpen,
    seedDemo,
    usageSummary,
    userRole,
    accountActive,
  } = useWorkspace();

  const frameCount = snapshot?.canvases.length ?? 0;
  const auditCount = snapshot?.auditLogs.length ?? 0;
  const canSeed = accountActive && (snapshot?.files.length ?? 0) === 0;

  const syncLabel =
    syncStatus === "tersinkron"
      ? "Saved"
      : syncStatus === "memuat"
        ? "Saving..."
        : syncStatus === "gagal"
          ? "Sync failed"
          : "Demo";

  const syncIconColor =
    syncStatus === "tersinkron"
      ? "text-[#10B981]"
      : syncStatus === "gagal"
        ? "text-rose-600"
        : "text-[#F59E0B]";

  function handleImportData() {
    if (!sidebarOpen) {
      setSidebarOpen(true);
      window.setTimeout(() => {
        document.getElementById("sidebar-upload-toggle")?.click();
      }, 120);
      return;
    }
    document.getElementById("sidebar-upload-toggle")?.click();
  }

  return (
    <header className="pointer-events-none fixed top-0 right-0 left-0 z-50 flex h-[56px] w-full items-center justify-between gap-3 px-4 pt-2">
      {/* Left: Floating Brand Menu Trigger */}
      <div className="pointer-events-auto shrink-0">
        <AthenaBrandMenu
          userRole={userRole}
          onNewChat={() => router.push("/workspace")}
          onImportData={accountActive ? handleImportData : undefined}
          onToggleAudit={() => setAuditOpen(!auditOpen)}
          onSeedDemo={canSeed ? () => void seedDemo() : undefined}
          auditCount={auditCount}
          auditOpen={auditOpen}
        />
      </div>

      {/* Center: Floating Canvas Status & Token Pills */}
      <div className="pointer-events-auto flex min-w-0 items-center gap-2">
        <div className="flex h-8 items-center gap-2 rounded-[10px] border border-[#E5E7EB] bg-white px-3 py-1 shadow-[0_2px_8px_rgba(0,0,0,0.05)]">
          <span className="truncate text-[13px] leading-[18px] font-medium text-[#111827]">
            Athena Canvas
          </span>
          <span className="hidden text-[#9CA3AF] sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden text-[12px] leading-4 font-medium text-[#374151] tabular-nums sm:inline">
            {frameCount} {frameCount === 1 ? "frame" : "frames"}
          </span>
          <span className="text-[#9CA3AF]" aria-hidden="true">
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
            <span>{syncLabel}</span>
          </span>
        </div>

        {usageSummary && (
          <span
            role="status"
            className="hidden h-8 items-center rounded-[10px] border border-[#E5E7EB] bg-white px-3 py-1 text-[12px] leading-4 font-medium text-[#374151] tabular-nums shadow-[0_2px_8px_rgba(0,0,0,0.05)] md:inline-flex"
          >
            {usageSummary.dailyTokensRemaining.toLocaleString("en-US")} tokens left
          </span>
        )}
      </div>

      {/* Right: Floating Sign out */}
      <div className="pointer-events-auto flex shrink-0 items-center gap-2">
        <form action={logoutAction}>
          <button
            type="submit"
            aria-label="Sign out"
            title="Sign out"
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-[#E5E7EB] bg-white px-3 py-1 text-[12px] leading-4 font-medium text-[#111827] shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition-colors duration-150 ease-out hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
          >
            <LogOut
              className="h-[15px] w-[15px] text-[#6B7280]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </form>
      </div>
    </header>
  );
}