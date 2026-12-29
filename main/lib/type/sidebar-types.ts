import type { ChatAttachment } from "@/lib/chat-attachments";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
  attachments?: ChatAttachment[];
  isError?: boolean;
  plan?: Array<{
    id: string;
    judul: string;
    status: "pending" | "in_progress" | "done" | "blocked";
  }>;
};

export type SidebarThread = {
    id: string;
    title: string;
    updatedAt: string;
    dateLabel: string;
    messages: ChatMessage[];
};

export type WorkspaceSidebarProps = {
    initialThreads?: SidebarThread[];
    initialOpen?: boolean;
    isOpen?: boolean;
    onToggleOpen?: (open: boolean) => void;
    className?: string;
    autoScroll?: boolean;
};
