"use client";

import { APP_NAME } from "@/lib/brand";
import { PanelLeftClose, Plus } from "lucide-react";

type SidebarHeaderProps = {
  onNewChat: () => void;
  onCollapse: () => void;
};

export function SidebarHeader({ onNewChat, onCollapse }: SidebarHeaderProps) {
  return (
    <div className="flex-none border-b border-line px-4 py-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="m-0 text-base leading-none font-semibold tracking-tight text-ink">
          {APP_NAME}
        </h1>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onNewChat}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Baru</span>
          </button>

          <button
            type="button"
            onClick={onCollapse}
            aria-label="Tutup sidebar"
            title="Tutup sidebar"
            className="grid h-8 w-8 place-items-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <PanelLeftClose
              className="h-4 w-4"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </div>
  );
}
