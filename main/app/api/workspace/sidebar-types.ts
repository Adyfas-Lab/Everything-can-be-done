import type {
    AnalysisTemplateId,
    PendingAction,
    ResolvedCanvasWidget,
    UploadedFileSummary,
} from "@/lib/analysis";
import type { PlanTask, ToolTraceEntry } from "@/lib/agent";

export type SidebarFeaturePanel =
    | "none"
    | "context"
    | "files"
    | "prompts"
    | "activity";

export type ContextScope = {
    includeSales: boolean;
    includeIncome: boolean;
    includeFeeRule: boolean;
};

export type MessageSuggestion = {
    heading: string;
    items: string[];
    buttonLabel: string;
    templateId?: AnalysisTemplateId;
};

export type AgentQuestionInterrupt = {
    type: "question";
    pertanyaan: string;
    pilihan?: string[];
    wajib?: boolean;
    resolvedAnswer?: string;
};

export type AgentApprovalInterrupt = {
    type: "approval";
    actionId?: string;
    judul: string;
    ringkasan: string;
    target?: string;
    parameter?: Record<string, string | number>;
    decision?: "setuju" | "ubah" | "tolak";
};

export type ChatMessage = {
    id: string;
    role: "user" | "assistant" | "system";
    content: string;
    timestamp: string;
    suggestion?: MessageSuggestion;
    question?: AgentQuestionInterrupt;
    approval?: AgentApprovalInterrupt;
    isError?: boolean;
};

export type SidebarThread = {
    id: string;
    title: string;
    updatedAt: string;
    dateLabel: string;
    messages: ChatMessage[];
};

export type QuickPromptTemplate = {
    id: string;
    label: string;
    description: string;
    prompt: string;
    tag: string;
};

export type WorkspaceTemplateOption = {
    id: AnalysisTemplateId;
    nama: string;
    deskripsi: string;
    fokus: string;
};

export type WorkspaceMeta = {
    activeTemplateId: AnalysisTemplateId;
    templates: WorkspaceTemplateOption[];
    files: UploadedFileSummary[];
    pendingActions: PendingAction[];
    agentMode: "llm" | "mock" | "checking";
};

export type WorkspaceSidebarProps = {
    workspaceId?: string;
    initialOpen?: boolean;
    isOpen?: boolean;
    onToggleOpen?: (open: boolean) => void;
    onReviewOnCanvas?: (suggestion: MessageSuggestion) => void;
    onCanvasUpdated?: (payload: {
        activeTemplateId: AnalysisTemplateId;
        canvas: ResolvedCanvasWidget[];
    }) => void;
    onPendingActionsUpdated?: (actions: PendingAction[]) => void;
    className?: string;
};

export type { PlanTask, ToolTraceEntry, UploadedFileSummary };
