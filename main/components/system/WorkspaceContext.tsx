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
import {
  backendTemplateToKey,
  createFallbackDemoSnapshot,
  getSalesPerformanceSyntheticTree,
  resolveSnapshotToCanvasTree,
  templateKeyToBackendId,
} from "@/lib/ai-ui/resolver";
import type {
  ActionDecisionHandler,
  CanvasTree,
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

type Point = { x: number; y: number };

type WorkspaceContextValue = {
  workspaceId: string;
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
    title: "Analisis profit & rekonsiliasi",
    updatedAt: "Siap",
    dateLabel: "Hari ini · 09:00",
    messages: [
      {
        id: "msg-welcome-1",
        role: "assistant",
        content:
          "Halo, saya Athena. Unggah CSV/XLSX penjualan & income atau tanyakan analisis profit, rekonsiliasi dana, atau strategi harga.",
        timestamp: "09:00",
      },
    ],
  },
];

const MIN_SCALE = 0.45;
const MAX_SCALE = 1.8;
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
  children,
}: {
  workspaceId?: string;
  threadId?: string;
  projectName?: string;
  initialPrompt?: string | null;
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
  const [agentStatus, setAgentStatus] = useState<AgentStatus>("siap");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("memuat");
  const [agentError, setAgentError] = useState<string | null>(null);
  const [canvasLoading, setCanvasLoading] = useState(true);
  const [canvasError, setCanvasError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshotData | null>(null);
  const [activeTemplateKey, setActiveTemplateKey] =
    useState<TemplateKey>("executive_summary");
  const [viewMode, setViewMode] = useState<CanvasViewMode>("tree");

  // Infinite canvas camera & interaction state
  const [scale, setScale] = useState<number>(0.92);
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
    }, 1800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const setCamera = useCallback(
    (next: { scale?: number; tx?: number; ty?: number }) => {
      if (next.scale !== undefined) {
        setScale(Math.min(MAX_SCALE, Math.max(MIN_SCALE, next.scale)));
      }
      if (next.tx !== undefined) setTx(next.tx);
      if (next.ty !== undefined) setTy(next.ty);
    },
    [],
  );

  const zoomBy = useCallback((delta: number) => {
    setScale((prev) =>
      Math.min(MAX_SCALE, Math.max(MIN_SCALE, Number((prev + delta).toFixed(2)))),
    );
  }, []);

  const fitCanvas = useCallback(() => {
    setScale(0.92);
    setTx(0);
    setTy(0);
    showToast("Tampilan kanvas dipaskan");
  }, [showToast]);

  const moveCard = useCallback((id: string, pos: Point) => {
    setCardPositions((prev) => ({
      ...prev,
      [id]: pos,
    }));
  }, []);

  const resetCardPositions = useCallback(() => {
    setCardPositions({});
    setScale(0.92);
    setTx(0);
    setTy(0);
    showToast("Tata letak kartu dirapikan");
  }, [showToast]);

  const addNote = useCallback(() => {
    const id = nextId("note");
    const noteX = Math.round(960 - tx / scale);
    const noteY = Math.round(520 - ty / scale);
    setNotes((prev) => [
      ...prev,
      { id, x: noteX, y: noteY, content: "Tulis catatan analisis di sini..." },
    ]);
    setSelectedCardId(id);
    showToast("Catatan ditambahkan, klik untuk edit");
  }, [scale, showToast, tx, ty]);

  const updateNote = useCallback((id: string, content: string) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, content } : n)),
    );
  }, []);

  const deleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    setSelectedCardId((prev) => (prev === id ? null : prev));
  }, []);

  const activeThread =
    threads.find((t) => t.id === activeThreadId) ?? threads[0];

  const fetchSnapshot = useCallback(
    async (withSeed = false) => {
      setCanvasLoading(true);
      setCanvasError(null);
      try {
        const url = `/api/workspace?workspaceId=${encodeURIComponent(workspaceId)}${withSeed ? "&seed=1" : ""}`;
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error("Gagal mengambil snapshot workspace.");
        }
        const data = (await res.json()) as WorkspaceSnapshotData;
        setSnapshot(data);
        setActiveTemplateKey((prev) =>
          prev === "sales_performance"
            ? prev
            : backendTemplateToKey(data.activeTemplateId),
        );
        setSyncStatus(data.files.length > 0 ? "tersinkron" : "demo");
      } catch {
        setSnapshot((prev) =>
          prev ?? createFallbackDemoSnapshot("executive_summary", workspaceId),
        );
        setCanvasError(null);
        setSyncStatus("demo");
      } finally {
        setCanvasLoading(false);
      }
    },
    [workspaceId],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchSnapshot(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchSnapshot]);

  const appendMessage = useCallback(
    (
      threadId: string,
      role: "user" | "assistant" | "system",
      content: string,
      isError = false,
    ) => {
      const timestamp = currentTimeLabel();
      const msgId = nextId("msg");
      setThreads((prev) =>
        prev.map((thread) => {
          if (thread.id !== threadId) return thread;
          const shouldRetitle =
            role === "user" &&
            (thread.title.startsWith("Percakapan baru") ||
              thread.title.startsWith("Percakapan baru") ||
              thread.title.startsWith("Sesi baru") ||
              thread.messages.length <= 1);
          return {
            ...thread,
            title: shouldRetitle
              ? `${content.slice(0, 34)}${content.length > 34 ? "…" : ""}`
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
    async (threadId: string, payload: RunPayload) => {
      const backendId =
        backendThreadIdsRef.current[threadId] ??
        (UUID_RE.test(threadId) ? threadId : undefined);
      const ssePayload: AgentStreamPayload =
        payload.kind === "message"
          ? {
              workspaceId: payload.workspaceId,
              message: payload.message,
              ...(backendId ? { threadId: backendId } : {}),
            }
          : { threadId: backendId ?? threadId, resume: payload.resume };

      setAgentStatus("berjalan");
      setAgentError(null);
      setTraces([]);

      let interrupted = false;

      try {
        await streamAgentSse(ssePayload, (ev) => {
          if (ev.event === "run_started") {
            if (ev.data.thread_id) {
              backendThreadIdsRef.current[threadId] = ev.data.thread_id;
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
                    activeTemplateId: ev.data.active_template_id,
                    canvas: ev.data.canvas,
                  }
                : prev,
            );
            setActiveTemplateKey(
              backendTemplateToKey(ev.data.active_template_id),
            );
            setCardPositions({});
          } else if (ev.event === "message_delta") {
            if (ev.data.teks.trim()) {
              appendMessage(threadId, "assistant", ev.data.teks);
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
            appendMessage(threadId, "assistant", ev.data.pesan, true);
            setAgentStatus("error");
          }
        });

        await fetchSnapshot(false);
        if (!interrupted) {
          setAgentStatus((prev) => (prev === "error" ? "error" : "siap"));
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Gagal terhubung ke agen.";
        setAgentError(message);
        appendMessage(threadId, "assistant", message, true);
        setAgentStatus("error");
      }
    },
    [appendMessage, fetchSnapshot],
  );

  const sendMessage = useCallback(
    async (message: string) => {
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
    [activeThread.id, appendMessage, runStream, workspaceId],
  );

  const initialPromptSentRef = useRef<string | null>(null);
  useEffect(() => {
    if (!initialPrompt) return;
    if (initialPromptSentRef.current === initialPrompt) return;
    initialPromptSentRef.current = initialPrompt;
    void sendMessage(initialPrompt);
  }, [initialPrompt, sendMessage]);

  const answerQuestion = useCallback(
    async (answer: string) => {
      const targetThreadId = activeThread.id;
      setPendingQuestion(null);
      appendMessage(targetThreadId, "user", answer);
      await runStream(targetThreadId, {
        kind: "resume",
        resume: answer,
      });
    },
    [activeThread.id, appendMessage, runStream],
  );

  const decideApprovalInterrupt = useCallback(
    async (payload: {
      decision: "setuju" | "ubah" | "tolak";
      parameter_final?: Record<string, string | number>;
      catatan?: string;
    }) => {
      const targetThreadId = activeThread.id;
      setPendingApproval(null);
      appendMessage(
        targetThreadId,
        "system",
        `Keputusan dikirim: ${payload.decision}`,
      );
      await runStream(targetThreadId, {
        kind: "resume",
        resume: payload,
      });
    },
    [activeThread.id, appendMessage, runStream],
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
        await fetchSnapshot(false);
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
      setSyncStatus(body.files.length > 0 ? "tersinkron" : "demo");
      return body;
    },
    [workspaceId],
  );

  const seedDemo = useCallback(async () => {
    setCanvasLoading(true);
    setCanvasError(null);
    try {
      const data = await postWorkspaceAction({ action: "seed_demo" });
      setActiveTemplateKey(backendTemplateToKey(data.activeTemplateId));
      setCardPositions({});
      showToast("Data demo berhasil dimuat ulang");
    } catch {
      setSnapshot(createFallbackDemoSnapshot("executive_summary", workspaceId));
      setActiveTemplateKey("executive_summary");
      setCardPositions({});
      setCanvasError(null);
      setSyncStatus("demo");
      showToast("Data demo lokal dimuat ulang");
    } finally {
      setCanvasLoading(false);
    }
  }, [postWorkspaceAction, showToast, workspaceId]);

  const switchTemplate = useCallback(
    async (key: TemplateKey) => {
      setActiveTemplateKey(key);
      setCardPositions({});
      const backendId = templateKeyToBackendId(key);
      if (!backendId) {
        showToast("Template performa penjualan ditampilkan");
        return;
      }

      setCanvasLoading(true);
      setCanvasError(null);
      try {
        await postWorkspaceAction({
          action: "apply_template",
          templateId: backendId,
        });
        showToast("Template kanvas diperbarui");
      } catch {
        setSnapshot(createFallbackDemoSnapshot(key, workspaceId));
        setCanvasError(null);
        setSyncStatus("demo");
        showToast("Template demo ditampilkan");
      } finally {
        setCanvasLoading(false);
      }
    },
    [postWorkspaceAction, showToast, workspaceId],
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
        setCanvasError(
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
        setCanvasError(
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

  const selectThread = useCallback((threadId: string) => {
    setActiveThreadId(threadId);
  }, []);

  const deleteThread = useCallback(
    (threadId: string) => {
      if (threads.length <= 1) return;
      const remaining = threads.filter((t) => t.id !== threadId);
      setThreads(remaining);
      if (activeThreadId === threadId) {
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
        createThread,
        selectThread,
        deleteThread,
        sendMessage,
        answerQuestion,
        decideApprovalInterrupt,
        uploadFile,
        refreshWorkspace: () => fetchSnapshot(false),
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
    throw new Error("useWorkspace harus digunakan di dalam WorkspaceProvider.");
  }
  return ctx;
}
