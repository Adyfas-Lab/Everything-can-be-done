export type ChatMessage = {
    id: string;
    role: "user" | "assistant" | "system";
    content: string;
    timestamp: string;
    isError?: boolean;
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
};
