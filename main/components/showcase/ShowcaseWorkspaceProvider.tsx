"use client";

import {
  useCallback,
  useEffect,
  useMemo,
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
import type { ToolTraceEntry } from "@/lib/agent/trace";
import type {
  AuditLogEntry,
  PendingAction,
} from "@/lib/analysis/types";
import type { SidebarThread } from "@/lib/type/sidebar-types";
import {
  WorkspaceContext,
  type AgentStatus,
  type CanvasNoteItem,
  type CanvasTool,
  type CanvasViewMode,
  type SyncStatus,
  type UsageSummaryState,
  type WorkspaceContextValue,
} from "@/components/system/WorkspaceContext";
import type { ApprovalInterruptData } from "@/components/system/ApprovalCard";
import type { QuestionInterruptData } from "@/components/system/QuestionCard";
import {
  sampleApproval,
  sampleAuditLogs,
  sampleCanvases,
  sampleComponents,
  sampleEmptySnapshot,
  sampleFiles,
  sampleLinks,
  samplePendingActions,
  samplePlanSteps,
  sampleQuestion,
  sampleSelfCheck,
  sampleSnapshot,
  sampleThreads,
  sampleTraces,
  sampleUsageSummary,
} from "./fixtures";

export type ShowcaseScenario =
  | "default"
  | "pending"
  | "running"
  | "empty"
  | "loading"
  | "error"
  | "inactive"
  | "admin";

type ScenarioConfig = {
  snapshot: WorkspaceSnapshotData | null;
  threads: SidebarThread[];
  accountActive: boolean;
  userRole: "user" | "admin";
  agentStatus: AgentStatus;
  syncStatus: SyncStatus;
  canvasLoading: boolean;
  canvasError: string | null;
  planSteps: PlanTask[];
  traces: ToolTraceEntry[];
  pendingQuestion: QuestionInterruptData | null;
  pendingApproval: ApprovalInterruptData | null;
  usageSummary: UsageSummaryState | null;
};

function getScenarioConfig(scenario: ShowcaseScenario): ScenarioConfig {
  switch (scenario) {
    case "pending":
      return {
        snapshot: sampleSnapshot,
        threads: sampleThreads,
        accountActive: true,
        userRole: "user",
        agentStatus: "menunggu_input",
        syncStatus: "tersinkron",
        canvasLoading: false,
        canvasError: null,
        planSteps: samplePlanSteps,
        traces: sampleTraces,
        pendingQuestion: sampleQuestion,
        pendingApproval: sampleApproval,
        usageSummary: sampleUsageSummary,
      };
    case "running":
      return {
        snapshot: sampleSnapshot,
        threads: sampleThreads,
        accountActive: true,
        userRole: "user",
        agentStatus: "berjalan",
        syncStatus: "tersinkron",
        canvasLoading: false,
        canvasError: null,
        planSteps: samplePlanSteps,
        traces: sampleTraces.slice(0, 2),
        pendingQuestion: null,
        pendingApproval: null,
        usageSummary: sampleUsageSummary,
      };
    case "empty":
      return {
        snapshot: sampleEmptySnapshot,
        threads: sampleThreads,
        accountActive: true,
        userRole: "user",
        agentStatus: "siap",
        syncStatus: "demo",
        canvasLoading: false,
        canvasError: null,
        planSteps: [],
        traces: [],
        pendingQuestion: null,
        pendingApproval: null,
        usageSummary: sampleUsageSummary,
      };
    case "loading":
      return {
        snapshot: null,
        threads: sampleThreads,
        accountActive: true,
        userRole: "user",
        agentStatus: "siap",
        syncStatus: "memuat",
        canvasLoading: true,
        canvasError: null,
        planSteps: [],
        traces: [],
        pendingQuestion: null,
        pendingApproval: null,
        usageSummary: sampleUsageSummary,
      };
    case "error":
      return {
        snapshot: null,
        threads: sampleThreads,
        accountActive: true,
        userRole: "user",
        agentStatus: "error",
        syncStatus: "gagal",
        canvasLoading: false,
        canvasError:
          "Snapshot workspace gagal dimuat karena layanan analisis tidak merespons.",
        planSteps: [],
        traces: [],
        pendingQuestion: null,
        pendingApproval: null,
        usageSummary: null,
      };
    case "inactive":
      return {
        snapshot: sampleSnapshot,
        threads: sampleThreads,
        accountActive: false,
        userRole: "user",
        agentStatus: "siap",
        syncStatus: "tersinkron",
        canvasLoading: false,
        canvasError: null,
        planSteps: [],
        traces: [],
        pendingQuestion: null,
        pendingApproval: null,
        usageSummary: sampleUsageSummary,
      };
    case "admin":
      return {
        snapshot: sampleSnapshot,
        threads: sampleThreads,
        accountActive: true,
        userRole: "admin",
        agentStatus: "siap",
        syncStatus: "tersinkron",
        canvasLoading: false,
        canvasError: null,
        planSteps: samplePlanSteps,
        traces: sampleTraces,
        pendingQuestion: null,
        pendingApproval: null,
        usageSummary: sampleUsageSummary,
      };
    default:
      return {
        snapshot: sampleSnapshot,
        threads: sampleThreads,
        accountActive: true,
        userRole: "user",
        agentStatus: "siap",
        syncStatus: "tersinkron",
        canvasLoading: false,
        canvasError: null,
        planSteps: samplePlanSteps,
        traces: sampleTraces,
        pendingQuestion: null,
        pendingApproval: null,
        usageSummary: sampleUsageSummary,
      };
  }
}

function cloneSnapshot(
  snapshot: WorkspaceSnapshotData | null,
): WorkspaceSnapshotData | null {
  if (!snapshot) return null;
  return {
    ...snapshot,
    canvases: snapshot.canvases.map((canvas) => ({ ...canvas })),
    components: snapshot.components.map((component) => ({ ...component })),
    links: snapshot.links.map((link) => ({ ...link })),
    files: snapshot.files.map((file) => ({ ...file })),
    pendingActions: snapshot.pendingActions.map((action) => ({
      ...action,
      parameter: { ...action.parameter },
      bukti: { ...action.bukti },
    })),
    auditLogs: snapshot.auditLogs.map((log) => ({ ...log })),
    feeRule: { ...snapshot.feeRule },
    selfCheck: snapshot.selfCheck
      ? {
          ...snapshot.selfCheck,
          pemeriksaan: snapshot.selfCheck.pemeriksaan.map((item) => ({
            ...item,
          })),
        }
      : null,
  };
}

function cloneThreads(threads: SidebarThread[]): SidebarThread[] {
  return threads.map((thread) => ({
    ...thread,
    messages: thread.messages.map((message) => ({ ...message })),
  }));
}

function applyOrderLocally(
  components: ResolvedCanvasComponent[],
  canvasId: string,
  order: string[],
): ResolvedCanvasComponent[] {
  const rank = new Map(order.map((id, index) => [id, index]));
  return components.map((component) => {
    if (component.canvas_id !== canvasId) return component;
    const nextUrutan = rank.get(component.id);
    return nextUrutan === undefined
      ? component
      : { ...component, urutan: nextUrutan };
  });
}

function withActionItems(
  components: ResolvedCanvasComponent[],
  actions: PendingAction[],
): ResolvedCanvasComponent[] {
  return components.map((component) =>
    component.component_type === "action_proposal"
      ? { ...component, data: { items: actions } }
      : component,
  );
}

function layoutOrderFor(
  snapshot: WorkspaceSnapshotData,
  canvasId: string,
): string[] {
  return snapshot.components
    .filter((component) => component.canvas_id === canvasId)
    .sort((a, b) => a.urutan - b.urutan)
    .map((component) => component.id);
}

export function ShowcaseWorkspaceProvider({
  scenario = "default",
  sidebarOpen: initialSidebarOpen = true,
  auditOpen: initialAuditOpen = false,
  templateKey: initialTemplateKey = "executive_summary",
  children,
}: {
  scenario?: ShowcaseScenario;
  sidebarOpen?: boolean;
  auditOpen?: boolean;
  templateKey?: TemplateKey;
  children: ReactNode;
}) {
  const config = getScenarioConfig(scenario);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshotData | null>(() =>
    cloneSnapshot(config.snapshot),
  );
  const [threads, setThreads] = useState<SidebarThread[]>(() =>
    cloneThreads(config.threads),
  );
  const [activeThreadId, setActiveThreadId] = useState<string>(
    config.threads[0]?.id ?? "thread-showcase",
  );
  const [sidebarOpen, setSidebarOpen] = useState(initialSidebarOpen);
  const [auditOpen, setAuditOpen] = useState(initialAuditOpen);
  const [agentStatus, setAgentStatus] = useState<AgentStatus>(
    config.agentStatus,
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(config.syncStatus);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [canvasLoading, setCanvasLoading] = useState(config.canvasLoading);
  const [canvasError, setCanvasError] = useState<string | null>(
    config.canvasError,
  );
  const [activeTemplateKey, setActiveTemplateKey] =
    useState<TemplateKey>(initialTemplateKey);
  const [viewMode, setViewMode] = useState<CanvasViewMode>("tree");
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const [activeTool, setActiveTool] = useState<CanvasTool>("select");
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [cardPositions, setCardPositions] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [notes, setNotes] = useState<CanvasNoteItem[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [planSteps, setPlanSteps] = useState<PlanTask[]>(() => [
    ...config.planSteps,
  ]);
  const [traces, setTraces] = useState<ToolTraceEntry[]>(() => [
    ...config.traces,
  ]);
  const [pendingQuestion, setPendingQuestion] =
    useState<QuestionInterruptData | null>(() =>
      config.pendingQuestion ? { ...config.pendingQuestion } : null,
    );
  const [pendingApproval, setPendingApproval] =
    useState<ApprovalInterruptData | null>(() =>
      config.pendingApproval ? { ...config.pendingApproval } : null,
    );
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<
    Array<{ canvasId: string; prevOrder: string[]; nextOrder: string[] }>
  >([]);
  const [redoStack, setRedoStack] = useState<
    Array<{ canvasId: string; prevOrder: string[]; nextOrder: string[] }>
  >([]);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const counterRef = useRef(1);

  const nextId = useCallback((prefix: string) => {
    const id = `${prefix}-showcase-${counterRef.current}`;
    counterRef.current += 1;
    return id;
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const appendMessage = useCallback(
    (
      threadId: string,
      role: "user" | "assistant" | "system",
      content: string,
      isError = false,
    ) => {
      const timestamp = new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      });
      const messageId = nextId("msg");
      setThreads((prev) =>
        prev.map((thread) => {
          if (thread.id !== threadId) return thread;
          const shouldRetitle =
            role === "user" &&
            (thread.title.startsWith("Sesi") ||
              thread.title.startsWith("Percakapan") ||
              thread.title.toLowerCase().includes("new chat") ||
              thread.messages.length <= 1);
          return {
            ...thread,
            title: shouldRetitle
              ? `${content.slice(0, 34)}${content.length > 34 ? "…" : ""}`
              : thread.title,
            updatedAt: timestamp,
            dateLabel: `Hari ini · ${timestamp}`,
            messages: [
              ...thread.messages,
              {
                id: messageId,
                role,
                content,
                timestamp,
                ...(isError ? { isError: true } : {}),
              },
            ],
          };
        }),
      );
    },
    [nextId],
  );

  const activeThread =
    threads.find((thread) => thread.id === activeThreadId) ??
    threads[0] ?? {
      id: "thread-showcase",
      title: "Percakapan contoh",
      updatedAt: "09:00",
      dateLabel: "Hari ini · 09:00",
      messages: [],
    };

  const setCamera = useCallback(
    (next: { scale?: number; tx?: number; ty?: number }) => {
      if (next.scale !== undefined) setScale(next.scale);
      if (next.tx !== undefined) setTx(next.tx);
      if (next.ty !== undefined) setTy(next.ty);
    },
    [],
  );

  const zoomBy = useCallback((delta: number) => {
    setScale((prev) =>
      Math.max(0.5, Math.min(1.6, Number((prev + delta).toFixed(2)))),
    );
  }, []);

  const fitCanvas = useCallback(() => {
    setScale(1);
    setTx(0);
    setTy(0);
  }, []);

  const moveCard = useCallback((id: string, pos: { x: number; y: number }) => {
    setCardPositions((prev) => ({ ...prev, [id]: pos }));
  }, []);

  const resetCardPositions = useCallback(() => {
    setCardPositions({});
  }, []);

  const addNote = useCallback(() => {
    showToast("Catatan kanvas hanya tersedia di workspace aktif.");
  }, [showToast]);

  const updateNote = useCallback((id: string, content: string) => {
    setNotes((prev) =>
      prev.map((note) => (note.id === id ? { ...note, content } : note)),
    );
  }, []);

  const deleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((note) => note.id !== id));
    setSelectedCardId((prev) => (prev === id ? null : prev));
  }, []);

  const reorderComponent = useCallback(
    async (canvasId: string, componentId: string, delta: -1 | 1) => {
      if (!snapshot) return;
      const prevOrder = layoutOrderFor(snapshot, canvasId);
      const currentIndex = prevOrder.indexOf(componentId);
      const targetIndex = currentIndex + delta;
      if (
        currentIndex === -1 ||
        targetIndex < 0 ||
        targetIndex >= prevOrder.length
      ) {
        return;
      }
      const nextOrder = [...prevOrder];
      const [moved] = nextOrder.splice(currentIndex, 1);
      nextOrder.splice(targetIndex, 0, moved);
      setSnapshot({
        ...snapshot,
        components: applyOrderLocally(
          snapshot.components,
          canvasId,
          nextOrder,
        ),
      });
      setUndoStack((prev) => [
        ...prev,
        { canvasId, prevOrder, nextOrder },
      ]);
      setRedoStack([]);
      showToast("Urutan komponen diperbarui (demo)");
    },
    [showToast, snapshot],
  );

  const undoLayout = useCallback(async () => {
    if (!snapshot || undoStack.length === 0) return;
    const entry = undoStack[undoStack.length - 1];
    setSnapshot({
      ...snapshot,
      components: applyOrderLocally(
        snapshot.components,
        entry.canvasId,
        entry.prevOrder,
      ),
    });
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, entry]);
    showToast("Urutan layout dibatalkan (demo)");
  }, [showToast, snapshot, undoStack]);

  const redoLayout = useCallback(async () => {
    if (!snapshot || redoStack.length === 0) return;
    const entry = redoStack[redoStack.length - 1];
    setSnapshot({
      ...snapshot,
      components: applyOrderLocally(
        snapshot.components,
        entry.canvasId,
        entry.nextOrder,
      ),
    });
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, entry]);
    showToast("Urutan layout diterapkan kembali (demo)");
  }, [redoStack, showToast, snapshot]);

  const setInputValue = useCallback(
    async (componentId: string, value: InputFieldValue) => {
      if (!snapshot) {
        return { ok: false, error: "Snapshot workspace belum tersedia." };
      }
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              components: prev.components.map((component) => {
                if (component.id !== componentId) return component;
                const nextData =
                  component.data && typeof component.data === "object"
                    ? {
                        ...(component.data as Record<string, unknown>),
                        value,
                      }
                    : component.data;
                return { ...component, input_value: value, data: nextData };
              }),
            }
          : prev,
      );
      showToast("Nilai input disimpan (demo)");
      return { ok: true };
    },
    [showToast, snapshot],
  );

  const createThread = useCallback(() => {
    const timestamp = new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const threadId = nextId("thread");
    const messageId = nextId("msg");
    const newThread: SidebarThread = {
      id: threadId,
      title: `Percakapan baru ${threads.length + 1}`,
      updatedAt: timestamp,
      dateLabel: `Hari ini · ${timestamp}`,
      messages: [
        {
          id: messageId,
          role: "assistant",
          content:
            "Sesi analisis baru siap. Tulis instruksi Anda untuk memulai.",
          timestamp,
        },
      ],
    };
    setThreads((prev) => [newThread, ...prev]);
    setActiveThreadId(threadId);
    setPlanSteps([]);
    setTraces([]);
    setPendingQuestion(null);
    setPendingApproval(null);
    showToast("Sesi percakapan baru dibuat (demo)");
  }, [nextId, showToast, threads.length]);

  const selectThread = useCallback((threadId: string) => {
    setActiveThreadId(threadId);
  }, []);

  const deleteThread = useCallback(
    (threadId: string) => {
      if (threads.length <= 1) return;
      const remaining = threads.filter((thread) => thread.id !== threadId);
      setThreads(remaining);
      if (activeThreadId === threadId) {
        setActiveThreadId(remaining[0].id);
      }
    },
    [activeThreadId, threads],
  );

  const sendMessage = useCallback(
    async (message: string) => {
      if (!config.accountActive) return;
      const targetThreadId = activeThread.id;
      appendMessage(targetThreadId, "user", message);
      setAgentError(null);
      setPendingQuestion(null);
      setPendingApproval(null);
      setAgentStatus("berjalan");
      await new Promise((resolve) => setTimeout(resolve, 350));
      appendMessage(
        targetThreadId,
        "assistant",
        "Mode showcase: pesan diterima secara lokal. Tidak ada permintaan ke agen atau server.",
      );
      setAgentStatus("siap");
    },
    [activeThread.id, appendMessage, config.accountActive],
  );

  const answerQuestion = useCallback(
    async (answer: string) => {
      setPendingQuestion(null);
      appendMessage(activeThread.id, "user", answer);
      setAgentStatus("siap");
      showToast(`Jawaban terkirim: ${answer}`);
    },
    [activeThread.id, appendMessage, showToast],
  );

  const decideApprovalInterrupt = useCallback(
    async (payload: {
      decision: "setuju" | "ubah" | "tolak";
      parameter_final?: Record<string, string | number>;
      catatan?: string;
    }) => {
      setPendingApproval(null);
      appendMessage(
        activeThread.id,
        "system",
        `Keputusan pengguna: ${payload.decision}${payload.catatan ? ` · ${payload.catatan}` : ""}`,
      );
      setAgentStatus("siap");
      showToast(`Keputusan ${payload.decision} dikirim (demo)`);
    },
    [activeThread.id, appendMessage, showToast],
  );

  const refreshWorkspace = useCallback(async () => {
    setCanvasLoading(true);
    setCanvasError(null);
    await new Promise((resolve) => setTimeout(resolve, 280));
    setSnapshot(cloneSnapshot(config.snapshot ?? sampleSnapshot));
    setCanvasLoading(false);
    setCanvasError(null);
    setSyncStatus("tersinkron");
    showToast("Kanvas diperbarui (demo)");
  }, [config.snapshot, showToast]);

  const switchTemplate = useCallback(
    async (key: TemplateKey) => {
      setActiveTemplateKey(key);
      showToast(`Template ${key.replaceAll("_", " ")} dipilih (demo)`);
    },
    [showToast],
  );

  const decideAction: ActionDecisionHandler = useCallback(
    async (
      actionId,
      decision,
      parameterFinal,
      catatan,
    ) => {
      if (!snapshot) return;
      const target = snapshot.pendingActions.find(
        (action) => action.id === actionId,
      );
      if (!target) return;
      setBusyActionId(actionId);
      const now = new Date().toISOString();
      const nextStatus: PendingAction["status"] =
        decision === "tolak" ? "ditolak" : "diterapkan";
      const updatedActions = snapshot.pendingActions.map((action) =>
        action.id === actionId
          ? {
              ...action,
              status: nextStatus,
              parameterFinal:
                decision === "ubah" ? parameterFinal : action.parameterFinal,
              appliedAt: decision === "tolak" ? undefined : now,
              catatan:
                catatan ??
                (decision === "tolak"
                  ? "Ditolak pengguna"
                  : decision === "ubah"
                    ? "Diubah pengguna"
                    : "Disetujui pengguna"),
            }
          : action,
      );
      const log: AuditLogEntry = {
        id: nextId("audit-showcase"),
        actor: "user",
        aksi:
          decision === "setuju"
            ? "Setujui usulan tindakan"
            : decision === "ubah"
              ? "Ubah usulan tindakan"
              : "Tolak usulan tindakan",
        target: target.target,
        sebelum: { status: target.status, parameter: target.parameter },
        sesudah: {
          status: nextStatus,
          parameter: parameterFinal ?? target.parameter,
        },
        refActionId: actionId,
        createdAt: now,
      };
      setSnapshot({
        ...snapshot,
        pendingActions: updatedActions,
        components: withActionItems(snapshot.components, updatedActions),
        auditLogs: [log, ...snapshot.auditLogs],
      });
      setBusyActionId(null);
      showToast(`Keputusan ${decision} diterapkan (demo)`);
    },
    [nextId, showToast, snapshot],
  );

  const undoAudit = useCallback(
    async (auditId: string) => {
      if (!snapshot) return;
      const now = new Date().toISOString();
      setSnapshot((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          auditLogs: prev.auditLogs.map((log) =>
            log.id === auditId ? { ...log, undoneAt: now } : log,
          ),
        };
      });
      showToast("Perubahan dibatalkan (demo)");
    },
    [showToast, snapshot],
  );

  const canvasTree: CanvasTree | null = useMemo(() => {
    if (activeTemplateKey === "sales_performance") {
      return getSalesPerformanceSyntheticTree();
    }
    return snapshot ? resolveSnapshotToCanvasTree(snapshot) : null;
  }, [activeTemplateKey, snapshot]);

  const value: WorkspaceContextValue = {
    workspaceId: "ws-showcase",
    userEmail:
      config.userRole === "admin"
        ? "admin@athena.id"
        : "pemilik@athena.id",
    userRole: config.userRole,
    accountActive: config.accountActive,
    usageSummary: config.usageSummary,
    sidebarOpen,
    setSidebarOpen,
    threads,
    activeThread,
    activeThreadId: activeThread.id,
    agentStatus,
    phaseState: agentStatus === "berjalan" ? "working" : "done",
    phaseLabel: agentStatus === "berjalan" ? "Memproses analisis" : null,
    phaseElapsedMs: 0,
    syncStatus,
    agentError,
    canvasLoading,
    canvasError,
    snapshot,
    canvasTree,
    activeTemplateKey,
    viewMode,
    setViewMode,
    scale,
    tx,
    ty,
    setCamera,
    zoomBy,
    fitCanvas,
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
    createThread,
    selectThread,
    deleteThread,
    sendMessage,
    answerQuestion,
    decideApprovalInterrupt,
    refreshWorkspace,
    switchTemplate,
    decideAction,
    undoAudit,
  };

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}
