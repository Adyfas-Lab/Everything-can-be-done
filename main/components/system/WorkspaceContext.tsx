"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  getSalesPerformanceSyntheticTree,
  resolveSnapshotToCanvasTree,
} from "@/lib/ai-ui/resolver";
import type {
  ActionDecisionHandler,
  CanvasTree,
  ResolvedCanvasComponent,
  TemplateKey,
  WorkspaceSnapshotData,
} from "@/lib/ai-ui/schemas";
import type { PlanTask } from "@/lib/agent/state";
import type { ToolTraceEntry } from "@/lib/agent/trace";
import type { FileJenis } from "@/lib/analysis/types";
import { streamAgentSse, type AgentStreamPayload } from "@/lib/sse";
import type { SidebarThread } from "@/lib/type/sidebar-types";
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

type LayoutHistoryEntry = {
  canvasId: string;
  prevOrder: string[];
  nextOrder: string[];
};

type Point = { x: number; y: number };

type WorkspaceContextValue = {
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
  syncStatus: SyncStatus;
  agentError: string | null;
  canvasLoading: boolean;
  canvasError: string | null;
  snapshot: WorkspaceSnapshotData | null;
  canvasTree: CanvasTree | null;
  activeTemplateKey: TemplateKey;
  viewMode: CanvasViewMode;
  setViewMode: (mode: CanvasViewMode) => void;
  scale: number;
  tx: number;
  ty: number;
  setCamera: (next: { scale?: number; tx?: number; ty?: number }) => void;
  zoomBy: (delta: number) => void;
  fitCanvas: () => void;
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
    value: number | string | null,
  ) => Promise<{ ok: boolean; error?: string }>;
  createThread: () => void;
  selectThread: (threadId: string) => void;
  deleteThread: (threadId: string) => void;
  sendMessage: (message: string) => Promise<void>;
  answerQuestion: (answer: string) => Promise<void>;
  decideApprovalInterrupt: (payload: {
    decision: "setuju" | "ubah" | "tolak";
    parameter_final?: Record<string, string | number>;
    catatan?: string;
  }) => Promise<void>;
  uploadFile: (
    file: File,
    jenis: FileJenis,
  ) => Promise<{ ok: boolean; error?: string }>;
  refreshWorkspace: () => Promise<void>;
  seedDemo: () => Promise<void>;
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
          "Halo, saya Athena. Unggah CSV/XLSX penjualan dan income atau tanyakan analisis profit, rekonsiliasi dana, atau strategi harga.",
        timestamp: "09:00",
      },
    ],
  },
];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RunPayload =
  | { kind: "message"; workspaceId: string; message: string }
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

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function currentTimeLabel(): string {
  return new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function WorkspaceProvider({
  workspaceId = "default",
  threadId,
  projectName,
  initialPrompt = null,
  userEmail = "",
  userRole = "user",
  accountActive = true,
  children,
}: {
  workspaceId?: string;
  threadId?: string;
  projectName?: string;
  initialPrompt?: string | null;
  userEmail?: string;
  userRole?: "user" | "admin";
  accountActive?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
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
  const [agentStatus, setAgentStatus] = useState<AgentStatus>("siap");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("memuat");
  const [agentError, setAgentError] = useState<string | null>(null);
  const [canvasLoading, setCanvasLoading] = useState(true);
  const [canvasError, setCanvasError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshotData | null>(null);
  const [activeTemplateKey, setActiveTemplateKey] =
    useState<TemplateKey>("executive_summary");
  const [viewMode, setViewMode] = useState<CanvasViewMode>("tree");
  const [usageSummary, setUsageSummary] = useState<UsageSummaryState | null>(null);
  const [resolvedActive, setResolvedActive] = useState<boolean>(accountActive);

  const [scale, setScale] = useState<number>(1);
  const [tx, setTx] = useState<number>(0);
  const [ty, setTy] = useState<number>(0);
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
  const backendThreadIdsRef = useRef<Record<string, string>>({});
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

  const fetchSnapshot = useCallback(async () => {
    setCanvasLoading(true);
    setCanvasError(null);
    try {
      const url = `/api/workspace?workspaceId=${encodeURIComponent(workspaceId)}`;
      const res = await fetch(url);
      if (res.status === 401) {
        router.push("/auth/login?next=/workspace");
        return;
      }
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errBody.error ?? "Gagal mengambil snapshot workspace.");
      }
      const data = (await res.json()) as WorkspaceSnapshotData;
      setSnapshot(data);
      setSyncStatus("tersinkron");
    } catch (err) {
      setCanvasError(
        err instanceof Error ? err.message : "Gagal memuat ruang kerja.",
      );
      setSyncStatus("gagal");
    } finally {
      setCanvasLoading(false);
    }
  }, [router, workspaceId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchSnapshot();
      void fetchUsage();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchSnapshot, fetchUsage]);

  const setCamera = useCallback(
    (next: { scale?: number; tx?: number; ty?: number }) => {
      if (next.scale !== undefined) setScale(next.scale);
      if (next.tx !== undefined) setTx(next.tx);
      if (next.ty !== undefined) setTy(next.ty);
    },
    [],
  );

  const zoomBy = useCallback((delta: number) => {
    setScale((prev) => Math.max(0.5, Math.min(1.6, Number((prev + delta).toFixed(2)))));
  }, []);

  const fitCanvas = useCallback(() => {
    setScale(1);
    setTx(0);
    setTy(0);
  }, []);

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
              thread.messages.length <= 1);
          return {
            ...thread,
            title: shouldRetitle
              ? `${content.slice(0, 34)}${content.length > 34 ? "..." : ""}`
              : thread.title,
            updatedAt: timestamp,
            messages: [
              ...thread.messages,
              { id: msgId, role, content, timestamp, isError },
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
      const ssePayload: AgentStreamPayload =
        payload.kind === "message"
          ? {
              workspaceId: payload.workspaceId,
              message: payload.message,
              ...(backendId ? { threadId: backendId } : {}),
            }
          : { threadId: backendId ?? targetThreadId, resume: payload.resume };

      setAgentStatus("berjalan");
      setAgentError(null);
      setTraces([]);

      let interrupted = false;

      try {
        await streamAgentSse(ssePayload, (ev) => {
          if (ev.event === "run_started") {
            if (ev.data.thread_id) {
              backendThreadIdsRef.current[targetThreadId] = ev.data.thread_id;
            }
          } else if (ev.event === "plan_updated") {
            setPlanSteps(ev.data.steps);
          } else if (ev.event === "tool_started") {
            setTraces((prev) => [
              ...prev,
              {
                traceId: ev.data.trace_id,
                tool: ev.data.tool,
                argsRingkas: ev.data.args_ringkas,
                status: "running",
                startedAt: ev.data.started_at,
              },
            ]);
          } else if (ev.event === "tool_finished") {
            setTraces((prev) =>
              prev.map((t) =>
                t.traceId === ev.data.trace_id
                  ? {
                      ...t,
                      status: ev.data.status,
                      durasiMs: ev.data.durasi_ms,
                      ringkasan: ev.data.ringkasan,
                    }
                  : t,
              ),
            );
          } else if (ev.event === "canvas_updated") {
            setSnapshot((prev) =>
              prev
                ? {
                    ...prev,
                    canvases: ev.data.canvases,
                    components: ev.data.components,
                    links: ev.data.links,
                  }
                : prev,
            );
            setUndoStack([]);
            setRedoStack([]);
          } else if (ev.event === "usage_updated" && ev.data.quota) {
            const q = ev.data.quota;
            setUsageSummary((prev) => ({
              dailyTokensRemaining: q.remaining_daily_tokens,
              dailyTokensLimit: q.daily_tokens_limit,
              dailyRunsUsed: prev?.dailyRunsUsed ?? 0,
              dailyRunsLimit: prev?.dailyRunsLimit ?? 0,
              isActive: resolvedActive,
            }));
          } else if (ev.event === "message_delta") {
            if (ev.data.teks.trim()) {
              appendMessage(targetThreadId, "assistant", ev.data.teks);
            }
          } else if (ev.event === "input_required") {
            interrupted = true;
            setPendingQuestion(ev.data as QuestionInterruptData);
            setAgentStatus("menunggu_input");
          } else if (ev.event === "approval_required") {
            interrupted = true;
            setPendingApproval(ev.data as ApprovalInterruptData);
            setAgentStatus("menunggu_input");
          } else if (ev.event === "error") {
            setAgentError(ev.data.pesan);
            appendMessage(targetThreadId, "assistant", ev.data.pesan, true);
            setAgentStatus("error");
          }
        });

        await Promise.all([fetchSnapshot(), fetchUsage()]);
        if (!interrupted) {
          setAgentStatus((prev) => (prev === "error" ? "error" : "siap"));
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Gagal terhubung ke agen.";
        setAgentError(message);
        appendMessage(targetThreadId, "assistant", message, true);
        setAgentStatus("error");
      }
    },
    [appendMessage, fetchSnapshot, fetchUsage, resolvedActive],
  );

  const sendMessage = useCallback(
    async (message: string) => {
      if (!resolvedActive) return;
      const targetThreadId = activeThread.id;
      appendMessage(targetThreadId, "user", message);
      setPendingQuestion(null);
      setPendingApproval(null);
      await runStream(targetThreadId, {
        kind: "message",
        workspaceId,
        message,
      });
    },
    [activeThread.id, appendMessage, resolvedActive, runStream, workspaceId],
  );

  const initialPromptSentRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialPrompt || !resolvedActive) return;
    if (initialPromptSentRef.current === initialPrompt) return;
    initialPromptSentRef.current = initialPrompt;
    void sendMessage(initialPrompt);
  }, [initialPrompt, resolvedActive, sendMessage]);

  const answerQuestion = useCallback(
    async (answer: string) => {
      const targetThreadId = activeThread.id;
      const questionId = pendingQuestion?.question_id;
      setPendingQuestion(null);
      appendMessage(targetThreadId, "user", answer);
      await runStream(targetThreadId, {
        kind: "resume",
        resume: {
          kind: "question",
          ...(questionId ? { question_id: questionId } : {}),
          answer,
        },
      });
    },
    [activeThread.id, appendMessage, pendingQuestion?.question_id, runStream],
  );

  const decideApprovalInterrupt = useCallback(
    async (payload: {
      decision: "setuju" | "ubah" | "tolak";
      parameter_final?: Record<string, string | number>;
      catatan?: string;
    }) => {
      const actionId = pendingApproval?.action_id;
      if (!actionId) return;
      const targetThreadId = activeThread.id;
      setPendingApproval(null);
      appendMessage(
        targetThreadId,
        "system",
        `Keputusan dikirim: ${payload.decision}`,
      );
      await runStream(targetThreadId, {
        kind: "resume",
        resume: {
          kind: "approval",
          action_id: actionId,
          ...payload,
        },
      });
    },
    [activeThread.id, appendMessage, pendingApproval?.action_id, runStream],
  );

  const uploadFile = useCallback(
    async (file: File, jenis: FileJenis) => {
      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("jenis", jenis);
        formData.append("workspaceId", workspaceId);

        const res = await fetch("/api/files", {
          method: "POST",
          body: formData,
        });
        const body = (await res.json()) as {
          error?: string;
          file?: { nama: string; rowCount: number };
        };
        if (!res.ok) {
          return { ok: false, error: body.error ?? "Gagal mengunggah file." };
        }
        showToast(`File ${body.file?.nama ?? file.name} berhasil diunggah`);
        await fetchSnapshot();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Gagal mengunggah file.",
        };
      }
    },
    [fetchSnapshot, showToast, workspaceId],
  );

  const postWorkspaceAction = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, ...payload }),
      });
      const body = (await res.json()) as WorkspaceSnapshotData & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.error ?? "Gagal memperbarui workspace.");
      }
      setSnapshot(body);
      setSyncStatus("tersinkron");
      return body;
    },
    [workspaceId],
  );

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
    const rollbackSnapshot = snapshot;
    setSnapshot({
      ...snapshot,
      components: applyOrderLocally(
        snapshot.components,
        entry.canvasId,
        entry.prevOrder,
      ),
    });
    const ok = await persistOrder(entry.canvasId, entry.prevOrder, rollbackSnapshot);
    if (ok) {
      setUndoStack((prev) => prev.slice(0, -1));
      setRedoStack((prev) => [...prev, entry]);
      showToast("Urutan layout dibatalkan");
    }
  }, [persistOrder, showToast, snapshot, undoStack]);

  const redoLayout = useCallback(async () => {
    if (!snapshot || redoStack.length === 0) return;
    const entry = redoStack[redoStack.length - 1];
    const rollbackSnapshot = snapshot;
    setSnapshot({
      ...snapshot,
      components: applyOrderLocally(
        snapshot.components,
        entry.canvasId,
        entry.nextOrder,
      ),
    });
    const ok = await persistOrder(entry.canvasId, entry.nextOrder, rollbackSnapshot);
    if (ok) {
      setRedoStack((prev) => prev.slice(0, -1));
      setUndoStack((prev) => [...prev, entry]);
      showToast("Urutan layout diterapkan kembali");
    }
  }, [persistOrder, redoStack, showToast, snapshot]);

  const setInputValue = useCallback(
    async (componentId: string, value: number | string | null) => {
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

  const seedDemo = useCallback(async () => {
    setCanvasLoading(true);
    setCanvasError(null);
    try {
      await postWorkspaceAction({ action: "seed_demo" });
      showToast("Data demo berhasil dimuat");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal memuat data demo.",
      );
    } finally {
      setCanvasLoading(false);
    }
  }, [postWorkspaceAction, showToast]);

  const switchTemplate = useCallback(
    async (key: TemplateKey) => {
      setActiveTemplateKey(key);
    },
    [],
  );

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
        showToast(
          err instanceof Error ? err.message : "Gagal melakukan undo.",
        );
      }
    },
    [postWorkspaceAction, showToast],
  );

  const createThread = useCallback(() => {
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
          content: "Sesi analisis baru siap. Tulis instruksi Anda untuk memulai.",
          timestamp: timeLabel,
        },
      ],
    };
    setThreads((prev) => [newThread, ...prev]);
    setActiveThreadId(newThread.id);
    setPlanSteps([]);
    setTraces([]);
    setPendingQuestion(null);
    setPendingApproval(null);
  }, [threads.length]);

  const selectThread = useCallback((nextThreadId: string) => {
    setActiveThreadId(nextThreadId);
  }, []);

  const deleteThread = useCallback(
    (targetId: string) => {
      if (threads.length <= 1) return;
      const remaining = threads.filter((t) => t.id !== targetId);
      setThreads(remaining);
      if (activeThreadId === targetId) {
        setActiveThreadId(remaining[0].id);
      }
    },
    [activeThreadId, threads],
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
        agentStatus,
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
        uploadFile,
        refreshWorkspace: fetchSnapshot,
        seedDemo,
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
