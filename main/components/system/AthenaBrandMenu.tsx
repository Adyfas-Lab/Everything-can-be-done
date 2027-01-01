"use client";

import { useEffect, useRef, useState } from "react";
import { AccountDialog } from "./AccountDialog";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown, UserRound, History, Plus, Shield } from "lucide-react";
import { APP_NAME } from "@/lib/brand";

export type AthenaBrandMenuProps = {
  onNewChat?: () => void;
  userEmail?: string;
  onToggleAudit?: () => void;
  auditCount?: number;
  auditOpen?: boolean;
  userRole?: "user" | "admin";
};

export function AthenaBrandMenu({
  onNewChat,
  userEmail,
  onToggleAudit,
  auditCount = 0,
  auditOpen = false,
  userRole = "user",
}: AthenaBrandMenuProps) {
  const [open, setOpen] = useState(false);
  const [settings, show] = useState(false);
  const [name, setName] = useState("");
  const nameLoadedRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || nameLoadedRef.current) return;
    const controller = new AbortController();
    fetch("/api/me/account", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (controller.signal.aborted) return;
        nameLoadedRef.current = true;
        setName(d?.name ?? "");
      })
      .catch(() => {});
    return () => controller.abort();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const items = () =>
      Array.from(
        menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
      );
    items()[0]?.focus();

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
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      const list = items();
      if (list.length === 0) return;
      const current = list.indexOf(document.activeElement as HTMLElement);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        list[(current + 1) % list.length]?.focus();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        list[(current - 1 + list.length) % list.length]?.focus();
      } else if (event.key === "Home") {
        event.preventDefault();
        list[0]?.focus();
      } else if (event.key === "End") {
        event.preventDefault();
        list[list.length - 1]?.focus();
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
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-8 min-h-8 min-w-8 items-center gap-2 rounded-[10px] border border-[#E5E7EB] bg-white px-3 py-1 shadow-[0_2px_8px_rgba(0,0,0,0.05)] transition-colors duration-150 ease-out hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] max-md:min-h-11 max-md:min-w-11"
      >
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center"
          aria-hidden="true"
        >
          <Image
            src="/Logo/Logo-Black-WithoutText.png"
            alt=""
            width={24}
            height={24}
            className="h-6 w-6 object-contain"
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

      {settings && (
        <AccountDialog
          close={() => {
            show(false);
            triggerRef.current?.focus();
          }}
        />
      )}
      {open && (
        <div
          ref={menuRef}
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
              <span>Chat baru</span>
            </button>
          )}

          {userEmail && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                show(true);
              }}
              className="flex w-full items-center gap-2 rounded-[6px] px-3 py-2 text-left text-[13px] leading-[18px] font-medium text-[#374151] transition-colors duration-150 hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <UserRound
                className="h-4 w-4 text-[#6B7280]"
                aria-hidden="true"
              />
              <span className="truncate">
                {name || userEmail.split("@")[0]}
              </span>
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
                <History
                  className="h-4 w-4 text-[#6B7280]"
                  aria-hidden="true"
                />
                <span>Riwayat audit</span>
              </span>
              {auditCount > 0 && (
                <span className="rounded-full bg-[#F3F4F6] px-1.5 py-0.5 text-[11px] font-medium text-[#374151] tabular-nums">
                  {auditCount}
                </span>
              )}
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
