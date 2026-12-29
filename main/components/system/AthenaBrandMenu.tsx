"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ChevronDown,
  Database,
  FileText,
  History,
  Plus,
  Shield,
  SlidersHorizontal,
} from "lucide-react";
import { APP_NAME } from "@/lib/brand";

export type AthenaBrandMenuProps = {
  onNewChat?: () => void;
  onImportData?: () => void;
  onCanvasSettings?: () => void;
  onToggleAudit?: () => void;
  onSeedDemo?: () => void;
  auditCount?: number;
  auditOpen?: boolean;
  userRole?: "user" | "admin";
};

export function AthenaBrandMenu({
  onNewChat,
  onImportData,
  onCanvasSettings,
  onToggleAudit,
  onSeedDemo,
  auditCount = 0,
  auditOpen = false,
  userRole = "user",
}: AthenaBrandMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-8 items-center gap-2 rounded-[10px] border border-[#E5E7EB] bg-white px-3 py-1 shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition-colors duration-150 ease-out hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
      >
        <span
          className="flex h-5 w-5 shrink-0 items-center justify-center"
          aria-hidden="true"
        >
          <Image
            src="/Logo/Logo-Black-WithoutText.png"
            alt=""
            width={20}
            height={20}
            className="h-5 w-5 object-contain"
            priority
          />
        </span>
        <span className="text-[14px] leading-5 font-semibold tracking-[-0.005em] text-[#111827]">
          {APP_NAME}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[#6B7280] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute top-full left-0 z-50 mt-2 flex w-48 flex-col gap-1 rounded-[10px] border border-[#E5E7EB] bg-white p-1 shadow-[0_8px_24px_rgba(0,0,0,0.10)]"
        >
          {onNewChat && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNewChat();
              }}
              className="flex w-full items-center gap-2 rounded-[6px] px-3 py-2 text-left text-[13px] leading-[18px] font-medium text-[#111827] transition-colors duration-150 hover:bg-[#F3F4F6]"
            >
              <Plus className="h-4 w-4 text-[#0066FF]" aria-hidden="true" />
              <span>New chat</span>
            </button>
          )}

          {onImportData && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onImportData();
              }}
              className="flex w-full items-center gap-2 rounded-[6px] px-3 py-2 text-left text-[13px] leading-[18px] font-medium text-[#374151] transition-colors duration-150 hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <FileText className="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
              <span>Import data</span>
            </button>
          )}

          {onCanvasSettings && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onCanvasSettings();
              }}
              className="flex w-full items-center gap-2 rounded-[6px] px-3 py-2 text-left text-[13px] leading-[18px] font-medium text-[#374151] transition-colors duration-150 hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <SlidersHorizontal
                className="h-4 w-4 text-[#6B7280]"
                aria-hidden="true"
              />
              <span>Canvas settings</span>
            </button>
          )}

          {onToggleAudit && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onToggleAudit();
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-[6px] px-3 py-2 text-left text-[13px] leading-[18px] font-medium transition-colors duration-150 ${
                auditOpen
                  ? "bg-[#EFF6FF] text-[#0052CC]"
                  : "text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827]"
              }`}
            >
              <span className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
                <span>Audit log</span>
              </span>
              {auditCount > 0 && (
                <span className="rounded-full bg-[#F3F4F6] px-1.5 py-0.5 text-[11px] font-medium text-[#374151] tabular-nums">
                  {auditCount}
                </span>
              )}
            </button>
          )}

          {onSeedDemo && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSeedDemo();
              }}
              className="flex w-full items-center gap-2 rounded-[6px] px-3 py-2 text-left text-[13px] leading-[18px] font-medium text-[#374151] transition-colors duration-150 hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Database className="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
              <span>Load demo data</span>
            </button>
          )}

          {userRole === "admin" && (
            <Link
              href="/admin"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 rounded-[6px] px-3 py-2 text-left text-[13px] leading-[18px] font-medium text-[#374151] transition-colors duration-150 hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <Shield className="h-4 w-4 text-[#6B7280]" aria-hidden="true" />
              <span>Admin</span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}