"use client";
import { slugifyProjectName } from "@/lib/workspace-sessions";
import type { Followup } from "@/lib/db/repositories/runs";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  getSalesPerformanceSyntheticTree,
  resolveSnapshotToCanvasTree,
} from "@/lib/ai-ui/resolver";
import type {
  ActionDecisionHandler,
  CanvasTree,
  InputFieldValue,
  ResolvedCanvasComponent,
  TemplateKey,
  WorkspaceSnapshotData,
} from "@/lib/ai-ui/schemas";
import type { PlanTask } from "@/lib/agent/state";
import type { ToolTraceEntry } from "./ToolTracePanel";
import {
  normalizeChatAttachments,
  uploadChatFile,
  type ChatAttachment,
  type PendingChatFile,
} from "@/lib/chat-attachments";
import { streamAgentSse, type AgentStreamPayload } from "@/lib/sse";
import type { ChatMessage, SidebarThread } from "@/lib/type/sidebar-types";
import type { ApprovalInterruptData } from "./ApprovalCard";
import type { QuestionInterruptData } from "./QuestionCard";

export type AgentStatus = "siap" | "berjalan" | "menunggu_input" | "error";
export type SyncStatus = "memuat" | "tersinkron" | "demo" | "gagal";
export type CanvasViewMode = "tree" | "template";
export type CanvasTool = "select" | "hand";

export type CanvasNoteItem = {
  id: string;
  x: number;
  y: number;
  content: string;
};

export type UsageSummaryState = {
  dailyTokensRemaining: number;
  dailyTokensLimit: number;
  dailyRunsUsed: number;
  dailyRunsLimit: number;
  isActive: boolean;
};

type LayoutHistoryEntry =
  | { canvasId: string; before: Point; after: Point }
  | {
      canvasId: string;
      prevOrder: string[];
      nextOrder: string[];
    };

type Point = { x: number; y: number };

export type WorkspaceContextValue = {
  workspaceId: string;
  userEmail: string;
  userRole: "user" | "admin";
  accountActive: boolean;
  usageSummary: UsageSummaryState | null;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  threads: SidebarThread[];
  activeThread: SidebarThread;
  activeThreadId: string;
  agentStatus: AgentStatus;
  phaseState: "thinking" | "working" | "done";
  phaseLabel?: string | null;
  phaseElapsedMs?: number;
  sentTargets?: string[];
  tokenRuns?: TokenRuns;
  selection?: string[];
  selectTargets?: (ids: string[]) => void;
  moveFrame?: (
    canvasId: string,
    before: Point,
    after: Point,
  ) => Promise<boolean>;
  syncStatus: SyncStatus;
  agentError: string | null;
  canvasLoading: boolean;
  canvasError: string | null;
  snapshot: WorkspaceSnapshotData | null;
  canvasTree: CanvasTree | null;
  activeTemplateKey: TemplateKey;
  viewMode: CanvasViewMode;
  setViewMode: (mode: CanvasViewMode) => void;
  activeTool: CanvasTool;
  setActiveTool: (tool: CanvasTool) => void;
  selectedCardId: string | null;
  setSelectedCardId: (id: string | null) => void;
  cardPositions: Record<string, Point>;
  moveCard: (id: string, pos: Point) => void;
  resetCardPositions: () => void;
  notes: CanvasNoteItem[];
  addNote: () => void;
  updateNote: (id: string, content: string) => void;
  deleteNote: (id: string) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  auditOpen: boolean;
  setAuditOpen: (open: boolean) => void;
  planSteps: PlanTask[];
  traces: ToolTraceEntry[];
  followup?: Followup | null;
  resolveRun?: (dismiss: boolean) => Promise<void>;
  pendingQuestion: QuestionInterruptData | null;
  pendingApproval: ApprovalInterruptData | null;
  busyActionId: string | null;
  canUndoLayout: boolean;
  canRedoLayout: boolean;
  reorderComponent: (
    canvasId: string,
    componentId: string,
    delta: -1 | 1,
  ) => Promise<void>;
  undoLayout: () => Promise<void>;
  redoLayout: () => Promise<void>;
  setInputValue: (
    componentId: string,
    value: InputFieldValue,
  ) => Promise<{ ok: boolean; error?: string }>;
  submitForm: (params: {
    canvasId: string;
    formId: string;
    values: Record<string, InputFieldValue>;
  }) => Promise<{
    ok: boolean;
    error?: string;
    successMessage?: string;
    fieldErrors?: Array<{
      input_component_id: string;
      code?: string;
      message: string;
    }>;
  }>;
  createThread: () => void;
  selectThread: (threadId: string) => void;
  deleteThread: (threadId: string) => void;
  sendMessage: (
    message: string,
    options?: {
      attachments?: ChatAttachment[];
      uploads?: PendingChatFile[];
      selection?: string[];
    },
  ) => Promise<void>;
  answerQuestion: (answer: string) => Promise<void>;
  decideApprovalInterrupt: (payload: {
    decision: "setuju" | "ubah" | "tolak";
    parameter_final?: Record<string, string | number>;
    catatan?: string;
  }) => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  switchTemplate: (key: TemplateKey) => Promise<void>;
  decideAction: ActionDecisionHandler;
  undoAudit: (auditId: string) => Promise<void>;
};

const INITIAL_THREADS: SidebarThread[] = [
  {
    id: "thread-athena-1",
    title: "Analisis profit dan rekonsiliasi",
    updatedAt: "Siap",
    dateLabel: "Hari ini · 09:00",
    messages: [
      {
        id: "msg-welcome-1",
        role: "assistant",
        content:
          "Halo, saya Athena. Lampirkan CSV/XLSX penjualan atau income lewat kolom chat, lalu tanyakan analisis profit, rekonsiliasi dana, atau strategi harga.",
        timestamp: "09:00",
      },
    ],
  },
];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RunPayload =
  | { kind: "followup"; followup: Followup }
  | {
      kind: "message";
      selection?: string[];
      workspaceId: string;
      message: string;
      attachments?: ChatAttachment[];
    }
  | { kind: "resume"; resume: unknown };

function titleFromProject(projectName: string | undefined): string {
  const words = (projectName ?? "").replace(/-+/g, " ").trim();
  if (!words) return "Percakapan baru";
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function applyOrderLocally(
  components: ResolvedCanvasComponent[],
  canvasId: string,
  order: string[],
): ResolvedCanvasComponent[] {
  const rank = new Map(order.map((id, idx) => [id, idx]));
  return components.map((comp) => {
    if (comp.canvas_id !== canvasId) return comp;
    const nextUrutan = rank.get(comp.id);
    return nextUrutan === undefined ? comp : { ...comp, urutan: nextUrutan };
  });
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(
  null,
);

function currentTimeLabel(): string {
  return new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function timeLabelFromIso(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return currentTimeLabel();
  return date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

type TokenRuns = Record<
  string,
  { input_tokens: number; output_tokens: number }
>;
export function WorkspaceProvider({
  workspaceId = "default",
  threadId,
  projectName,
  initialPrompt = null,
  initialAttachments = null,
  userEmail = "",
  userRole = "user",
  accountActive = true,
  children,
}: {
  workspaceId?: string;
  threadId?: string;
  projectName?: string;
  initialPrompt?: string | null;
  initialAttachments?: ChatAttachment[] | null;
  userEmail?: string;
  userRole?: "user" | "admin";
  accountActive?: boolean;
  children: ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [threads, setThreads] = useState<SidebarThread[]>(() =>
    threadId
      ? [
          {
            id: threadId,
            title: titleFromProject(projectName),
            updatedAt: "Baru saja",
            dateLabel: "Hari ini",
            messages: [],
          },
        ]
      : INITIAL_THREADS,
  );
  const [activeThreadId, setActiveThreadId] = useState<string>(
    threadId ?? INITIAL_THREADS[0].id,
  );
  const [cards, setCards] = useState<Record<string, Followup | null>>({});
  const [agentStatus, setAgentStatus] = useState<AgentStatus>("siap");
  const [phaseState, setPhaseState] = useState<"thinking" | "working" | "done">(
    "done",
  );
  const [phaseLabel, setPhaseLabel] = useState<string | null>(null);
  const [phaseElapsedMs, setPhaseElapsedMs] = useState<number>(0);
  const [sentTargets, setSentTargets] = useState<string[]>([]);
  const [selection, selectTargets] = useState<string[]>([]);
  const [tokens, setTokens] = useState<Record<string, TokenRuns>>({});
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("memuat");
  const [agentError, setAgentError] = useState<string | null>(null);
  const [canvasLoading, setCanvasLoading] = useState(true);
  const [canvasError, setCanvasError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshotData | null>(null);
  const [activeTemplateKey, setActiveTemplateKey] =
    useState<TemplateKey>("executive_summary");
  const [viewMode, setViewMode] = useState<CanvasViewMode>("tree");
  const [usageSummary, setUsageSummary] = useState<UsageSummaryState | null>(
    null,
  );
  const [resolvedActive, setResolvedActive] = useState<boolean>(accountActive);

  const [activeTool, setActiveTool] = useState<CanvasTool>("select");
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [cardPositions, setCardPositions] = useState<Record<string, Point>>({});
  const [notes, setNotes] = useState<CanvasNoteItem[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [auditOpen, setAuditOpen] = useState<boolean>(false);
  const [planSteps, setPlanSteps] = useState<PlanTask[]>([]);
  const [traces, setTraces] = useState<ToolTraceEntry[]>([]);
  const [pendingQuestion, setPendingQuestion] =
    useState<QuestionInterruptData | null>(null);
  const [pendingApproval, setPendingApproval] =
    useState<ApprovalInterruptData | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<LayoutHistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<LayoutHistoryEntry[]>([]);

  const counterRef = useRef(1);
  const streamSeqRef = useRef(0);
  const streamAbortRef = useRef<AbortController | null>(null);
  const historySeqRef = useRef(0);
  const backendThreadIdsRef = useRef<Record<string, string>>({});
  const snapshotCacheRef = useRef<Map<string, WorkspaceSnapshotData>>(
    new Map(),
  );
  const pendingUploadRefreshRef = useRef(false);
  const canvasDirtyRef = useRef(false);
  const activeThreadIdRef = useRef(activeThreadId);
  useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
  }, [activeThreadId]);
  const nextId = (prefix: string) => {
    const id = `${prefix}-${counterRef.current}`;
    counterRef.current += 1;
    return id;
  };

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
      streamAbortRef.current = null;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const fetchUsage = useCallback(async () => {
    try {
      const res = await fetch("/api/me/usage");
      if (!res.ok) return;
      const body = (await res.json()) as {
        limits?: {
          daily_tokens?: number;
          daily_runs?: number;
          is_active?: boolean;
        };
        usage?: {
          today?: { runs?: number };
        };
        remaining?: {
          daily_tokens?: number;
        };
      };
      if (body.limits) {
        setResolvedActive(Boolean(body.limits.is_active));
        setUsageSummary({
          dailyTokensRemaining: Number(body.remaining?.daily_tokens ?? 0),
          dailyTokensLimit: Number(body.limits.daily_tokens ?? 0),
          dailyRunsUsed: Number(body.usage?.today?.runs ?? 0),
          dailyRunsLimit: Number(body.limits.daily_runs ?? 0),
          isActive: Boolean(body.limits.is_active),
        });
      }
    } catch {
      // Usage badge is supplementary and should not block workspace load.
    }
  }, []);

  const snapshotSeqRef = useRef(0);

  const fetchSnapshot = useCallback(
    async (targetThreadId?: string) => {
      const threadKey = targetThreadId ?? activeThreadIdRef.current;
      const backendId = backendThreadIdsRef.current[threadKey] ?? threadKey;
      const seq = snapshotSeqRef.current + 1;
      snapshotSeqRef.current = seq;
      const cached = snapshotCacheRef.current.get(threadKey);
      if (cached) setSnapshot(cached);
      setCanvasLoading(true);
      setSyncStatus("memuat");
      setCanvasError(null);
      try {
        const url = `/api/workspace?workspaceId=${encodeURIComponent(
          workspaceId,
        )}&threadId=${encodeURIComponent(backendId)}`;
        const res = await fetch(url, { cache: "no-store" });
        if (res.status === 401) {
          throw new Error(
            "Sesi tidak ditemukan atau sudah berakhir. Silakan login kembali.",
          );
        }
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            errBody.error ?? "Gagal mengambil snapshot workspace.",
          );
        }
        const data = (await res.json()) as WorkspaceSnapshotData;
        if (seq !== snapshotSeqRef.current) return;
        snapshotCacheRef.current.set(threadKey, data);
        setSnapshot(data);
        setSyncStatus("tersinkron");
      } catch (err) {
        if (seq !== snapshotSeqRef.current) return;
        setCanvasError(
          err instanceof Error ? err.message : "Gagal memuat ruang kerja.",
        );
        setSyncStatus("gagal");
      } finally {
        if (seq === snapshotSeqRef.current) setCanvasLoading(false);
      }
    },
    [workspaceId],
  );

  const applyThreadRows = useCallback(
    (rows: Array<{ id: string; title: string; updatedAt: string }>) => {
      setThreads((prev) => {
        const prevMap = new Map(prev.map((t) => [t.id, t]));
        const mapped: SidebarThread[] = rows.map((row) => {
          const existing = prevMap.get(row.id);
          return {
            id: row.id,
            title: row.title || "Percakapan baru",
            updatedAt: timeLabelFromIso(row.updatedAt),
            dateLabel: existing?.dateLabel ?? "Hari ini",
            messages: existing?.messages ?? [],
          };
        });
        const currentId = activeThreadIdRef.current;
        const activeExisting = prev.find((t) => t.id === currentId);
        if (activeExisting && !mapped.some((t) => t.id === currentId)) {
          return [activeExisting, ...mapped];
        }
        return mapped.length > 0 ? mapped : prev;
      });
    },
    [],
  );

  const fetchThreads = useCallback(async () => {
    try {
      const res = await fetch("/api/threads", { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as {
        threads?: Array<{ id: string; title: string; updatedAt: string }>;
      };
      if (Array.isArray(body.threads)) {
        applyThreadRows(body.threads);
      }
    } catch {
      // Daftar thread bersifat pelengkap; kegagalan tidak memblokir kanvas.
    }
  }, [applyThreadRows]);

  const loadThreadHistory = useCallback(
    async (targetId: string) => {
      const backendId =
        backendThreadIdsRef.current[targetId] ??
        (UUID_RE.test(targetId) ? targetId : null);
      if (!backendId) return;
      const seq = ++historySeqRef.current;
      try {
        const res = await fetch(
          `/api/threads/${encodeURIComponent(backendId)}`,
          {
            cache: "no-store",
          },
        );
        if (!res.ok) throw new Error("Riwayat tidak tersedia");
        const body = (await res.json()) as {
          sentTargets?: string[];
          tokenRuns?: TokenRuns;
          recordDecision?:
            | (QuestionInterruptData & ApprovalInterruptData)
            | null;
          followup?: Followup | null;
          messages?: Array<{
            id: string;
            role: string;
            content: string;
            plan?: PlanTask[];
            attachments?: unknown[];
            createdAt: string;
          }>;
        };
        // A newer stream or thread selection supersedes this history response.
        if (
          seq !== historySeqRef.current ||
          activeThreadIdRef.current !== targetId
        )
          return;
        setTokens((t) => ({ ...t, [targetId]: body.tokenRuns ?? {} }));
        const pending = body.recordDecision;
        setPendingApproval(pending?.kind === "approval" ? pending : null);
        setPendingQuestion(
          pending && pending.kind !== "approval" ? pending : null,
        );
        setAgentStatus(pending ? "menunggu_input" : "siap");
        setCards((prev) => ({
          ...prev,
          [targetId]: pending ? null : (body.followup ?? null),
        }));
        if (!Array.isArray(body.messages)) return;
        const rows = body.messages;
        const mapped: ChatMessage[] = rows.map((row) => ({
          id: row.id,
          role:
            row.role === "user" || row.role === "decision"
              ? "user"
              : row.role === "assistant"
                ? "assistant"
                : "system",
          plan: row.plan,
          content: row.content,
          timestamp: timeLabelFromIso(row.createdAt),
          ...(() => {
            const attachments = normalizeChatAttachments(row.attachments);
            return attachments.length > 0 ? { attachments } : {};
          })(),
        }));
        setThreads((prev) =>
          prev.map((thread) => {
            if (thread.id !== targetId) return thread;
            return { ...thread, messages: mapped };
          }),
        );
      } catch {
        if (
          seq === historySeqRef.current &&
          activeThreadIdRef.current === targetId
        )
          showToast("Riwayat belum dapat dimuat. Coba muat ulang percakapan.");
      }
    },
    [showToast],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchSnapshot();
      void fetchUsage();
      void fetchThreads();
      if (!streamSeqRef.current)
        void loadThreadHistory(activeThreadIdRef.current);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchSnapshot, fetchThreads, fetchUsage, loadThreadHistory]);

  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted || agentStatus === "berjalan") return;
      void loadThreadHistory(activeThreadIdRef.current);
      void fetchSnapshot();
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, [agentStatus, fetchSnapshot, loadThreadHistory]);

  const moveCard = useCallback((id: string, pos: Point) => {
    setCardPositions((prev) => ({ ...prev, [id]: pos }));
  }, []);

  const resetCardPositions = useCallback(() => {
    setCardPositions({});
  }, []);

  const addNote = useCallback(() => {
    showToast("Gunakan percakapan sidebar untuk menambah komponen kanvas");
  }, [showToast]);

  const updateNote = useCallback((id: string, content: string) => {
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, content } : n)));
  }, []);

  const deleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    setSelectedCardId((prev) => (prev === id ? null : prev));
  }, []);

  const activeThread =
    threads.find((t) => t.id === activeThreadId) ?? threads[0];

  const appendMessage = useCallback(
    (
      threadIdToAppend: string,
      role: "user" | "assistant" | "system",
      content: string,
      isError = false,
      attachments?: ChatAttachment[],
    ) => {
      const timestamp = currentTimeLabel();
      const msgId = nextId("msg");
      setThreads((prev) =>
        prev.map((thread) => {
          if (thread.id !== threadIdToAppend) return thread;
          const shouldRetitle =
            role === "user" &&
            (thread.title.startsWith("Percakapan baru") ||
              thread.title.startsWith("Sesi baru") ||
              thread.title.startsWith("Percakapan Baru") ||
              thread.messages.length <= 1);
          return {
            ...thread,
            title: shouldRetitle
              ? `${content.slice(0, 34)}${content.length > 34 ? "..." : ""}`
              : thread.title,
            updatedAt: timestamp,
            messages: [
              ...thread.messages,
              {
                id: msgId,
                role,
                content,
                timestamp,
                isError,
                ...(attachments && attachments.length > 0
                  ? { attachments }
                  : {}),
              },
            ],
          };
        }),
      );
    },
    [],
  );

  const runStream = useCallback(
    async (targetThreadId: string, payload: RunPayload) => {
      const backendId =
        backendThreadIdsRef.current[targetThreadId] ??
        (UUID_RE.test(targetThreadId) ? targetThreadId : undefined);
      ++historySeqRef.current;
      const streamSeq = ++streamSeqRef.current;
      streamAbortRef.current?.abort();
      const controller = new AbortController();
      streamAbortRef.current = controller;
      const ssePayload: AgentStreamPayload =
        payload.kind === "message"
          ? {
              workspaceId: payload.workspaceId,
              message: payload.message,
              selection: payload.selection,
              ...(backendId ? { threadId: backendId } : {}),
              ...(payload.attachments && payload.attachments.length > 0
                ? { attachments: payload.attachments }
                : {}),
            }
          : payload.kind === "followup"
            ? {
                threadId: backendId ?? targetThreadId,
                workspaceId,
                followup: payload.followup,
              }
            : { threadId: backendId ?? targetThreadId, resume: payload.resume };

      setAgentStatus("berjalan");
      setAgentError(null);
      setPhaseState("thinking");
      setPhaseLabel("Memulai analisis");
      setPhaseElapsedMs(0);
      setTraces([]);
      canvasDirtyRef.current = false;

      let planId = nextId("plan");
      let interrupted = false;
      let refreshHistory = false;
      let streamedAssistantId: string | null = null;

      const appendAssistantDelta = (text: string) => {
        const timestamp = currentTimeLabel();
        if (!streamedAssistantId) {
          const id = nextId("msg");
          streamedAssistantId = id;
          setThreads((prev) =>
            prev.map((thread) =>
              thread.id === targetThreadId
                ? {
                    ...thread,
                    updatedAt: timestamp,
                    messages: [
                      ...thread.messages,
                      {
                        id,
                        role: "assistant",
                        content: text,
                        timestamp,
                      },
                    ],
                  }
                : thread,
            ),
          );
          return;
        }
        const activeId = streamedAssistantId;
        setThreads((prev) =>
          prev.map((thread) =>
            thread.id === targetThreadId
              ? {
                  ...thread,
                  updatedAt: timestamp,
                  messages: thread.messages.map((msg) =>
                    msg.id === activeId
                      ? { ...msg, content: msg.content + text }
                      : msg,
                  ),
                }
              : thread,
          ),
        );
      };

      try {
        await streamAgentSse(
          ssePayload,
          (ev) => {
            if (streamSeq !== streamSeqRef.current) return;
          if (ev.event === "run_completed") {
            const { followup, run_id, usage } = ev.data;
            if (run_id && usage)
              setTokens((t) => ({
                ...t,
                [targetThreadId]: { ...t[targetThreadId], [run_id]: usage },
              }));
            if (run_id && followup)
              setCards((prev) => ({
                ...prev,
                [targetThreadId]: { runId: run_id, action: followup },
              }));
          } else if (ev.event === "run_started") {
            planId = "plan-" + ev.data.run_id;
            setPendingApproval(null);
            setPlanSteps([]);
            if (payload.kind === "resume") {
              const choice = payload.resume as { decision?: string };
              if (choice.decision)
                appendMessage(
                  targetThreadId,
                  "user",
                  choice.decision === "setuju"
                    ? "Saya setuju."
                    : choice.decision === "ubah"
                      ? "Saya mengubah usulan."
                      : "Saya membatalkan usulan.",
                );
            }
            setPendingQuestion(null);
            setCards((prev) => ({ ...prev, [targetThreadId]: null }));
            if (ev.data.thread_id) {
              backendThreadIdsRef.current[targetThreadId] = ev.data.thread_id;
            }
          } else if (ev.event === "plan_updated") {
            const steps = ev.data.steps;
            setPlanSteps(steps);
            const timestamp = currentTimeLabel();
            setThreads((prev) =>
              prev.map((thread) => {
                if (thread.id !== targetThreadId) return thread;
                const item: ChatMessage = {
                  id: planId,
                  role: "assistant",
                  content: "",
                  timestamp,
                  plan: steps,
                };
                return {
                  ...thread,
                  messages: thread.messages.some((m) => m.id === planId)
                    ? thread.messages.map((m) => (m.id === planId ? item : m))
                    : [...thread.messages, item],
                };
              }),
            );
          } else if (ev.event === "phase") {
            if (typeof ev.data.elapsed_ms === "number") {
              setPhaseElapsedMs(ev.data.elapsed_ms);
            }
            if (ev.data.heartbeat) return;
            if (
              ev.data.state === "thinking" ||
              ev.data.state === "working" ||
              ev.data.state === "done"
            ) {
              setPhaseState(ev.data.state);
            }
            if (ev.data.label) {
              setPhaseLabel(ev.data.label);
            }
            const toolEv = ev.data.tool;
            if (toolEv) {
              setTraces((prev) => {
                const idx = prev.findIndex(
                  (item) => item.traceId === toolEv.trace_id,
                );
                if (idx === -1) {
                  return [
                    ...prev,
                    {
                      traceId: toolEv.trace_id,
                      tool: toolEv.name,
                      argsRingkas: toolEv.args_ringkas ?? "",
                      status: toolEv.status,
                      durasiMs: toolEv.duration_ms,
                      ringkasan: toolEv.ringkasan,
                      startedAt: currentTimeLabel(),
                    },
                  ];
                }
                const next = [...prev];
                const existing = prev[idx];
                next[idx] = {
                  ...existing,
                  tool: toolEv.name,
                  argsRingkas: toolEv.args_ringkas ?? existing.argsRingkas,
                  status: toolEv.status,
                  durasiMs: toolEv.duration_ms ?? existing.durasiMs,
                  ringkasan: toolEv.ringkasan ?? existing.ringkasan,
                };
                return next;
              });
            }
            if (ev.data.state === "done") {
              setAgentStatus((prev) =>
                prev === "error" || prev === "menunggu_input" ? prev : "siap",
              );
            } else {
              if (ev.data.state === "thinking") {
                streamedAssistantId = null;
              }
              setAgentStatus("berjalan");
            }
          } else if (ev.event === "canvas_updated") {
            canvasDirtyRef.current = true;
            setSyncStatus("memuat");
            setCanvasLoading(true);
            setUndoStack([]);
            setRedoStack([]);
          } else if (ev.event === "usage_updated") {
            const { run_id, run_total } = ev.data;
            setTokens((t) => ({
              ...t,
              [targetThreadId]: { ...t[targetThreadId], [run_id]: run_total },
            }));
            if (!ev.data.quota) return;
            const q = ev.data.quota;
            setUsageSummary((prev) => ({
              dailyTokensRemaining: q.remaining_daily_tokens,
              dailyTokensLimit: q.daily_tokens_limit,
              dailyRunsUsed: prev?.dailyRunsUsed ?? 0,
              dailyRunsLimit: prev?.dailyRunsLimit ?? 0,
              isActive: resolvedActive,
            }));
          } else if (ev.event === "message_delta") {
            if (ev.data.teks) {
              appendAssistantDelta(ev.data.teks);
            }
          } else if (ev.event === "decision_required") {
            interrupted = true;
            if (ev.data.kind === "approval") {
              setPendingApproval({
                decision_id: ev.data.decision_id,
                kind: ev.data.kind,
                question: ev.data.question,
                reason: ev.data.reason,
                target: ev.data.target,
                impact: ev.data.impact,
                options: ev.data.options,
              });
            } else {
              setPendingQuestion({
                decision_id: ev.data.decision_id,
                kind: ev.data.kind,
                question: ev.data.question,
                reason: ev.data.reason,
                options: ev.data.options,
                impact: ev.data.impact,
              });
            }
            setAgentStatus("menunggu_input");
          } else if (ev.event === "error") {
            const stale =
              payload.kind === "resume" &&
              ["THREAD_NOT_INTERRUPTED", "ACTION_ALREADY_DECIDED"].includes(
                ev.data.kode,
              );
            if (stale || ev.data.kode === "APPROVAL_REQUIRED") {
              // Reconcile with the server once. Never replay a decision automatically.
              refreshHistory = true;
              if (stale) {
                setPendingQuestion(null);
                setPendingApproval(null);
              }
              showToast(ev.data.pesan);
              return;
            }
            setAgentError(ev.data.pesan);
            appendMessage(targetThreadId, "assistant", ev.data.pesan, true);
            setAgentStatus("error");
          }
        },
        { signal: controller.signal },
        );

        if (streamSeq !== streamSeqRef.current) return;
        if (refreshHistory) {
          setAgentStatus("siap");
          await Promise.all([
            loadThreadHistory(targetThreadId),
            fetchSnapshot(targetThreadId),
          ]);
          return;
        }
        const background: Promise<void>[] = [fetchUsage()];
        if (canvasDirtyRef.current || pendingUploadRefreshRef.current) {
          canvasDirtyRef.current = false;
          pendingUploadRefreshRef.current = false;
          background.push(fetchSnapshot());
        }
        await Promise.all(background);
        if (streamSeq === streamSeqRef.current && !interrupted) {
          setAgentStatus((prev) => (prev === "error" ? "error" : "siap"));
        }
      } catch (err) {
        if (controller.signal.aborted || streamSeq !== streamSeqRef.current) {
          return;
        }
        const message =
          err instanceof Error ? err.message : "Gagal terhubung ke agen.";
        setAgentError(message);
        appendMessage(targetThreadId, "assistant", message, true);
        setAgentStatus("error");
      } finally {
        if (streamAbortRef.current === controller) {
          streamAbortRef.current = null;
        }
        if (streamSeq === streamSeqRef.current) {
          if (canvasDirtyRef.current) {
            canvasDirtyRef.current = false;
            void fetchSnapshot(targetThreadId);
          }
          setPhaseLabel(null);
          setPhaseElapsedMs(0);
          setPhaseState("done");
        }
      }
    },
    [
      appendMessage,
      fetchSnapshot,
      fetchUsage,
      loadThreadHistory,
      resolvedActive,
      showToast,
      workspaceId,
    ],
  );

  const sendMessage = useCallback(
    async (
      message: string,
      options?: {
        attachments?: ChatAttachment[];
        uploads?: PendingChatFile[];
        selection?: string[];
      },
    ) => {
      if (!resolvedActive) return;
      ++historySeqRef.current;
      const targetThreadId = activeThread.id;
      setSentTargets(
        (options?.selection ?? []).flatMap((id) => {
          const frame = snapshot?.canvases.find((f) => f.id === id);
          if (frame) return ["Kanvas · " + frame.nama];
          const widget = snapshot?.components.find((c) => c.id === id);
          const parent = snapshot?.canvases.find(
            (f) => f.id === widget?.canvas_id,
          );
          return widget
            ? [
                "Komponen · " +
                  widget.title +
                  (parent ? " · " + parent.nama : ""),
              ]
            : [];
        }),
      );
      const uploads = options?.uploads ?? [];
      const presetAttachments = options?.attachments ?? [];
      const optimisticAttachments: ChatAttachment[] =
        uploads.length > 0
          ? uploads.map((item) => ({
              name: item.file.name,
              jenis: item.jenis,
              sizeBytes: item.file.size,
            }))
          : presetAttachments;

      appendMessage(
        targetThreadId,
        "user",
        message,
        false,
        optimisticAttachments.length > 0 ? optimisticAttachments : undefined,
      );
      setPendingQuestion(null);
      setPendingApproval(null);

      let attachments = presetAttachments;
      if (uploads.length > 0) {
        setAgentStatus("berjalan");
        setAgentError(null);
        setPhaseState("thinking");
        setPhaseLabel("Mengunggah lampiran");
        setPhaseElapsedMs(0);
        const uploaded: ChatAttachment[] = [];
        for (const item of uploads) {
          const backendId =
            backendThreadIdsRef.current[targetThreadId] ??
            (UUID_RE.test(targetThreadId) ? targetThreadId : undefined);
          const result = await uploadChatFile({
            file: item.file,
            jenis: item.jenis,
            workspaceId,
            threadId: backendId,
          });
          if (!result.ok) {
            setAgentError(result.error);
            setAgentStatus("error");
            setPhaseState("done");
            setPhaseLabel(null);
            appendMessage(targetThreadId, "assistant", result.error, true);
            return;
          }
          uploaded.push(result.attachment);
        }
        attachments = uploaded;
        pendingUploadRefreshRef.current = true;
      }

      await runStream(targetThreadId, {
        kind: "message",
        selection: options?.selection,
        workspaceId,
        message,
        ...(attachments.length > 0 ? { attachments } : {}),
      });
    },
    [
      activeThread.id,
      appendMessage,
      resolvedActive,
      runStream,
      workspaceId,
      snapshot,
    ],
  );

  const initialPromptSentRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialPrompt || !resolvedActive) return;
    if (initialPromptSentRef.current === initialPrompt) return;
    initialPromptSentRef.current = initialPrompt;
    void sendMessage(initialPrompt, {
      attachments: initialAttachments ?? undefined,
    });
  }, [initialAttachments, initialPrompt, resolvedActive, sendMessage]);

  const answerQuestion = useCallback(
    async (answer: string) => {
      const targetThreadId = activeThread.id;
      const decisionId =
        pendingQuestion?.decision_id ?? pendingQuestion?.question_id;
      appendMessage(
        targetThreadId,
        "user",
        pendingQuestion?.options?.find((o) => o.value === answer)?.label ??
          answer,
      );
      await runStream(targetThreadId, {
        kind: "resume",
        resume: {
          kind: "decision",
          ...(decisionId ? { decision_id: decisionId } : {}),
          answer,
        },
      });
    },
    [activeThread.id, appendMessage, pendingQuestion, runStream],
  );

  const decideApprovalInterrupt = useCallback(
    async (payload: {
      decision: "setuju" | "ubah" | "tolak";
      parameter_final?: Record<string, string | number>;
      catatan?: string;
    }) => {
      const decisionId = pendingApproval?.decision_id;
      const actionId = pendingApproval?.action_id;
      if (!decisionId && !actionId) return;
      const targetThreadId = activeThread.id;

      await runStream(targetThreadId, {
        kind: "resume",
        resume: {
          kind: "approval",
          ...(decisionId ? { decision_id: decisionId } : {}),
          ...(actionId ? { action_id: actionId } : {}),
          ...payload,
        },
      });
    },
    [
      activeThread.id,
      pendingApproval?.action_id,
      pendingApproval?.decision_id,
      runStream,
    ],
  );

  const postWorkspaceAction = useCallback(
    async (payload: Record<string, unknown>) => {
      const threadKey = activeThreadIdRef.current;
      const threadId = backendThreadIdsRef.current[threadKey] ?? threadKey;
      const seq = ++snapshotSeqRef.current;
      setSyncStatus("memuat");
      try {
        const res = await fetch("/api/workspace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workspaceId, threadId, ...payload }),
        });
        const body = (await res.json()) as WorkspaceSnapshotData & {
          error?: string;
          code?: string;
          details?: unknown;
          submission?: { replayed?: boolean; result?: unknown };
        };
        if (!res.ok) {
          const err = new Error(
            body.error ?? "Gagal memperbarui workspace.",
          ) as Error & { code?: string; details?: unknown };
          err.code = body.code;
          err.details = body.details;
          throw err;
        }
        if (
          threadKey !== activeThreadIdRef.current ||
          snapshotSeqRef.current !== seq
        )
          return body;
        setCanvasLoading(false);
        snapshotCacheRef.current.set(threadKey, body);
        setSnapshot(body);
        setSyncStatus("tersinkron");
        return body;
      } catch (error) {
        if (seq === snapshotSeqRef.current) {
          setSyncStatus("gagal");
          setCanvasLoading(false);
        }
        throw error;
      }
    },
    [workspaceId],
  );

  const savePoint = useCallback(
    async (canvasId: string, point: Point) => {
      setSyncStatus("memuat");
      try {
        await postWorkspaceAction({ action: "move_frame", canvasId, ...point });
        return true;
      } catch {
        setSyncStatus("gagal");
        showToast("Posisi gagal disimpan");
        return false;
      }
    },
    [postWorkspaceAction, showToast],
  );
  async function moveFrame(canvasId: string, before: Point, after: Point) {
    if (await savePoint(canvasId, after)) {
      setUndoStack((prev) => [...prev, { canvasId, before, after }]);
      setRedoStack([]);
      return true;
    }
    return false;
  }
  const persistOrder = useCallback(
    async (
      canvasId: string,
      order: string[],
      rollbackSnapshot: WorkspaceSnapshotData,
    ) => {
      try {
        await postWorkspaceAction({
          action: "save_layout",
          canvasId,
          order,
        });
        return true;
      } catch (err) {
        setSnapshot(rollbackSnapshot);
        showToast(
          err instanceof Error ? err.message : "Gagal menyimpan urutan layout.",
        );
        return false;
      }
    },
    [postWorkspaceAction, showToast],
  );

  const reorderComponent = useCallback(
    async (canvasId: string, componentId: string, delta: -1 | 1) => {
      if (!snapshot) return;
      const frameComps = snapshot.components
        .filter((c) => c.canvas_id === canvasId)
        .sort((a, b) => a.urutan - b.urutan);
      const prevOrder = frameComps.map((c) => c.id);
      const currentIdx = prevOrder.indexOf(componentId);
      const targetIdx = currentIdx + delta;
      if (currentIdx === -1 || targetIdx < 0 || targetIdx >= prevOrder.length) {
        return;
      }

      const nextOrder = [...prevOrder];
      const [moved] = nextOrder.splice(currentIdx, 1);
      nextOrder.splice(targetIdx, 0, moved);

      const rollbackSnapshot = snapshot;
      setSnapshot({
        ...snapshot,
        components: applyOrderLocally(snapshot.components, canvasId, nextOrder),
      });

      const ok = await persistOrder(canvasId, nextOrder, rollbackSnapshot);
      if (ok) {
        setUndoStack((prev) => [...prev, { canvasId, prevOrder, nextOrder }]);
        setRedoStack([]);
      }
    },
    [persistOrder, snapshot],
  );

  const undoLayout = useCallback(async () => {
    if (!snapshot || undoStack.length === 0) return;
    const entry = undoStack[undoStack.length - 1];
    if ("before" in entry) {
      if (await savePoint(entry.canvasId, entry.before)) {
        setUndoStack((p) => p.slice(0, -1));
        setRedoStack((p) => [...p, entry]);
      }
      return;
    }
    const rollbackSnapshot = snapshot;
    setSnapshot({
      ...snapshot,
      components: applyOrderLocally(
        snapshot.components,
        entry.canvasId,
        entry.prevOrder,
      ),
    });
    const ok = await persistOrder(
      entry.canvasId,
      entry.prevOrder,
      rollbackSnapshot,
    );
    if (ok) {
      setUndoStack((prev) => prev.slice(0, -1));
      setRedoStack((prev) => [...prev, entry]);
      showToast("Urutan layout dibatalkan");
    }
  }, [savePoint, persistOrder, showToast, snapshot, undoStack]);

  const redoLayout = useCallback(async () => {
    if (!snapshot || redoStack.length === 0) return;
    const entry = redoStack[redoStack.length - 1];
    if ("before" in entry) {
      if (await savePoint(entry.canvasId, entry.after)) {
        setRedoStack((p) => p.slice(0, -1));
        setUndoStack((p) => [...p, entry]);
      }
      return;
    }
    const rollbackSnapshot = snapshot;
    setSnapshot({
      ...snapshot,
      components: applyOrderLocally(
        snapshot.components,
        entry.canvasId,
        entry.nextOrder,
      ),
    });
    const ok = await persistOrder(
      entry.canvasId,
      entry.nextOrder,
      rollbackSnapshot,
    );
    if (ok) {
      setRedoStack((prev) => prev.slice(0, -1));
      setUndoStack((prev) => [...prev, entry]);
      showToast("Urutan layout diterapkan kembali");
    }
  }, [savePoint, persistOrder, redoStack, showToast, snapshot]);

  const setInputValue = useCallback(
    async (componentId: string, value: InputFieldValue) => {
      try {
        await postWorkspaceAction({
          action: "set_input_value",
          componentId,
          value,
        });
        showToast("Nilai input disimpan");
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Gagal menyimpan nilai input.",
        };
      }
    },
    [postWorkspaceAction, showToast],
  );

  const submitForm = useCallback(
    async (params: {
      canvasId: string;
      formId: string;
      values: Record<string, InputFieldValue>;
    }) => {
      try {
        const body = await postWorkspaceAction({
          action: "submit_form",
          canvasId: params.canvasId,
          formId: params.formId,
          idempotencyKey: crypto.randomUUID(),
          values: params.values,
        });
        const report = (
          body.submission?.result as {
            analysis?: { stale: string[]; updated: string[] };
          }
        )?.analysis;
        showToast(
          report?.stale.length
            ? "Tersimpan. Perlu diperbarui: " + report.stale.join(", ")
            : report?.updated.length
              ? "Tersimpan. Diperbarui: " + report.updated.join(", ")
              : "Data form tersimpan",
        );
        return {
          ok: true,
          successMessage: body.submission?.replayed
            ? "Data ini sudah tersimpan sebelumnya."
            : "Data berhasil disimpan.",
        };
      } catch (err) {
        const error = err as Error & { details?: unknown };
        const details = error.details as
          | {
              fieldErrors?: Array<{
                input_component_id: string;
                code?: string;
                message: string;
              }>;
            }
          | undefined;
        return {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Gagal menyimpan data form.",
          fieldErrors: Array.isArray(details?.fieldErrors)
            ? details.fieldErrors
            : undefined,
        };
      }
    },
    [postWorkspaceAction, showToast],
  );

  const switchTemplate = useCallback(async (key: TemplateKey) => {
    setActiveTemplateKey(key);
  }, []);

  const decideAction: ActionDecisionHandler = useCallback(
    async (actionId, decision, parameterFinal, catatan) => {
      setBusyActionId(actionId);
      try {
        await postWorkspaceAction({
          action: "decide_action",
          actionId,
          decision,
          parameterFinal,
          catatan,
        });
        showToast(`Keputusan ${decision} diterapkan`);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Gagal memproses keputusan.",
        );
      } finally {
        setBusyActionId(null);
      }
    },
    [postWorkspaceAction, showToast],
  );

  const undoAudit = useCallback(
    async (auditId: string) => {
      try {
        await postWorkspaceAction({
          action: "undo_audit",
          auditId,
        });
        showToast("Perubahan berhasil dibatalkan");
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Gagal melakukan undo.");
      }
    },
    [postWorkspaceAction, showToast],
  );

  const createThread = useCallback(() => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    ++streamSeqRef.current;
    setAgentStatus("siap");
    const timeLabel = currentTimeLabel();
    const newThread: SidebarThread = {
      id: nextId("thread"),
      title: `Percakapan baru ${threads.length + 1}`,
      updatedAt: timeLabel,
      dateLabel: `Hari ini · ${timeLabel}`,
      messages: [
        {
          id: nextId("msg"),
          role: "assistant",
          content:
            "Sesi analisis baru siap. Tulis instruksi Anda untuk memulai.",
          timestamp: timeLabel,
        },
      ],
    };
    setThreads((prev) => [newThread, ...prev]);
    setSentTargets([]);
    selectTargets([]);
    setUndoStack([]);
    setRedoStack([]);
    setActiveThreadId(newThread.id);
    activeThreadIdRef.current = newThread.id;
    setPlanSteps([]);
    setTraces([]);
    setPendingQuestion(null);
    setPendingApproval(null);
    setSnapshot(null);
    void fetchSnapshot(newThread.id);
  }, [fetchSnapshot, threads.length]);

  const selectThread = useCallback(
    (nextThreadId: string) => {
      if (
        activeThreadIdRef.current === nextThreadId &&
        agentStatus === "berjalan"
      )
        return;
      ++streamSeqRef.current;
      streamAbortRef.current?.abort();
      streamAbortRef.current = null;
      setAgentStatus("siap");
      setSentTargets([]);
      selectTargets([]);
      setUndoStack([]);
      setRedoStack([]);
      setActiveThreadId(nextThreadId);
      activeThreadIdRef.current = nextThreadId;
      if (
        UUID_RE.test(nextThreadId) &&
        window.location.pathname.startsWith("/workspace/")
      ) {
        const title =
          threads.find((thread) => thread.id === nextThreadId)?.title ?? "";
        window.history.replaceState(
          null,
          "",
          `/workspace/${nextThreadId}/${slugifyProjectName(title)}`,
        );
      }
      setPlanSteps([]);
      setTraces([]);
      setPendingQuestion(null);
      setPendingApproval(null);
      setAgentError(null);
      setSnapshot(null);
      void fetchSnapshot(nextThreadId);
      void loadThreadHistory(nextThreadId);
    },
    [agentStatus, fetchSnapshot, loadThreadHistory, threads],
  );

  const deleteThread = useCallback(
    (targetId: string) => {
      if (threads.length <= 1) return;
      const backendId =
        backendThreadIdsRef.current[targetId] ??
        (UUID_RE.test(targetId) ? targetId : null);
      const remaining = threads.filter((t) => t.id !== targetId);
      snapshotCacheRef.current.delete(targetId);
      setThreads(remaining);
      if (backendId) {
        void fetch(`/api/threads/${encodeURIComponent(backendId)}`, {
          method: "DELETE",
        })
          .then((res) => {
            if (!res.ok) {
              showToast("Gagal menghapus percakapan di server");
              void fetchThreads();
            }
          })
          .catch(() => {
            showToast("Gagal menghapus percakapan di server");
            void fetchThreads();
          });
      }
      if (activeThreadIdRef.current === targetId) {
        selectThread(remaining[0].id);
      }
    },
    [fetchThreads, selectThread, showToast, threads],
  );

  const canvasTree: CanvasTree | null =
    activeTemplateKey === "sales_performance"
      ? getSalesPerformanceSyntheticTree()
      : snapshot
        ? resolveSnapshotToCanvasTree(snapshot)
        : null;

  return (
    <WorkspaceContext.Provider
      value={{
        workspaceId,
        userEmail,
        userRole,
        accountActive: resolvedActive,
        usageSummary,
        sidebarOpen,
        setSidebarOpen,
        threads,
        activeThread,
        activeThreadId,
        followup: cards[activeThreadId],
        resolveRun: async (dismiss) => {
          const card = cards[activeThreadId];
          if (!card || agentStatus === "berjalan") return;
          if (!dismiss)
            return runStream(activeThreadId, {
              kind: "followup",
              followup: card,
            });
          const threadId =
            backendThreadIdsRef.current[activeThreadId] ?? activeThreadId;
          const res = await fetch("/api/workspace", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "dismiss_run",
              workspaceId,
              threadId,
              runId: card.runId,
            }),
          }).catch(() => null);
          if (res?.ok)
            setCards((prev) => ({ ...prev, [activeThreadId]: null }));
          else showToast("Keputusan belum tersimpan. Muat ulang percakapan.");
        },
        agentStatus,
        phaseState,
        phaseLabel,
        phaseElapsedMs,
        sentTargets,
        selection,
        selectTargets,
        moveFrame,
        tokenRuns: tokens[activeThreadId] ?? {},
        syncStatus,
        agentError,
        canvasLoading,
        canvasError,
        snapshot,
        canvasTree,
        activeTemplateKey,
        viewMode,
        setViewMode,
        activeTool,
        setActiveTool,
        selectedCardId,
        setSelectedCardId,
        cardPositions,
        moveCard,
        resetCardPositions,
        notes,
        addNote,
        updateNote,
        deleteNote,
        toastMessage,
        showToast,
        auditOpen,
        setAuditOpen,
        planSteps,
        traces,
        pendingQuestion,
        pendingApproval,
        busyActionId,
        canUndoLayout: undoStack.length > 0,
        canRedoLayout: redoStack.length > 0,
        reorderComponent,
        undoLayout,
        redoLayout,
        setInputValue,
        submitForm,
        createThread,
        selectThread,
        deleteThread,
        sendMessage,
        answerQuestion,
        decideApprovalInterrupt,
        refreshWorkspace: fetchSnapshot,
        switchTemplate,
        decideAction,
        undoAudit,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
