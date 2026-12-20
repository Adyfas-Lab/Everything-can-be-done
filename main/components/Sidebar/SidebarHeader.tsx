"use client";

import { APP_NAME } from "@/lib/brand";
import { PlusIcon, SidebarCollapseIcon, SparkleIcon } from "./sidebar-icons";

type SidebarHeaderProps = {
  onNewChat: () => void;
  onCollapse: () => void;
};

export function SidebarHeader({ onNewChat, onCollapse }: SidebarHeaderProps) {
  return (
    <div className="flex-none border-b border-[#e5e8ed]/80 px-[18px] pt-[18px] pb-[13px]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="grid h-6 w-6 place-items-center rounded-[8px] bg-[#17191c] text-white">
            <SparkleIcon className="h-3.5 w-3.5" />
          </div>
          <h1 className="m-0 text-[14px] font-bold tracking-[-0.02em] text-[#17191c]">
            {APP_NAME}
          </h1>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onNewChat}
            className="flex items-center gap-1 rounded-[10px] border border-[#e5e8ed] bg-white px-2.5 py-1.5 text-[10px] font-semibold text-[#4d5865] transition hover:bg-[#f5f7fa]"
          >
            <PlusIcon className="h-3 w-3" />
            <span>New chat</span>
          </button>

          <button
            type="button"
            onClick={onCollapse}
            aria-label="Tutup sidebar"
            title="Collapse sidebar"
            className="grid h-7 w-7 place-items-center rounded-[9px] border border-transparent text-[#68717d] transition hover:border-[#e5e8ed] hover:bg-white hover:text-[#17191c]"
          >
            <SidebarCollapseIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
