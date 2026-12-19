"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnalysisTemplateId, FileJenis } from "@/lib/analysis";
import { streamAgentSse } from "@/lib/sse";
import { SidebarFeaturePanels } from "./sidebarFeaturePanels";
import {
  ActivityIcon,
  BoltIcon,
  ChevronDownIcon,
  MenuIcon,
  PaperclipIcon,
  PlusIcon,
  SendArrowIcon,
  SidebarCollapseIcon,
  SparkleIcon,
  TrashIcon,
} from "./sidebar-icons";
import type {
  ChatMessage,
  ContextScope,
  MessageSuggestion,
  PlanTask,
  SidebarFeaturePanel,
  SidebarThread,
  ToolTraceEntry,
  WorkspaceMeta,
  WorkspaceSidebarProps,
} from "./sidebar-types";

type SidebarMessageListProps = {
  threads: SidebarThread[];
  activeThread: SidebarThread;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onReviewSuggestion: (suggestion: MessageSuggestion) => void;
  onAnswerQuestion: (messageId: string, answer: string) => void;
  onDecideApproval: (
    messageId: string,
    decision: "setuju" | "tolak",
    actionId?: string,
  ) => void;
  isStreaming: boolean;
  streamingText: string;
};

export function SidebarMessageList({
  threads,
  activeThread,
  onSelectThread,
  onDeleteThread,
  onReviewSuggestion,
  onAnswerQuestion,
  onDecideApproval,
  isStreaming,
  streamingText,
}: SidebarMessageListProps) {
  const [recentOpen, setRecentOpen] = useState(true);
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>(
    {},
  );
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeThread.id, activeThread.messages.length, streamingText]);

  function submitCustomAnswer(message: ChatMessage) {
    const val = (customAnswers[message.id] ?? "").trim();
    if (!val) return;
    onAnswerQuestion(message.id, val);
    setCustomAnswers((prev) => ({ ...prev, [message.id]: "" }));
  }

  return (
    <section
      className="min-h-0 flex-1 overflow-y-auto px-4 pt-3.5 pb-2 [scrollbar-color:rgba(148,163,184,0.35)_transparent] [scrollbar-width:thin]"
      aria-label="Riwayat percakapan dan chat AI"
    >
      <div>
        <button
          type="button"
          onClick={() => setRecentOpen((prev) => !prev)}
          className="mb-2 flex w-full items-center justify-between text-left"
        >
          <span className="text-[9px] font-extrabold tracking-[0.1em] text-[#929aa5] uppercase">
            RECENT CONVERSATIONS ({threads.length})
          </span>
          <ChevronDownIcon
            className={`h-3 w-3 text-[#929aa5] transition-transform ${
              recentOpen ? "rotate-0" : "-rotate-90"
            }`}
          />
        </button>

        {recentOpen && (
          <div className="space-y-1">
            {threads.map((thread) => {
              const isActive = thread.id === activeThread.id;
              return (
                <div
                  key={thread.id}
                  className={`group flex items-center justify-between rounded-[9px] px-2.5 py-2 text-[11px] transition ${
                    isActive
                      ? "bg-[#edf4ff] font-bold text-[#315f9d]"
                      : "text-[#69727d] hover:bg-[#f5f7fa]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectThread(thread.id)}
                    className="min-w-0 flex-1 truncate text-left"
                  >
                    {thread.title}
                  </button>
                  {threads.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteThread(thread.id);
                      }}
                      aria-label={`Hapus percakapan ${thread.title}`}
                      className="ml-1.5 rounded p-0.5 text-[#9aa2ad] opacity-0 transition group-hover:opacity-100 hover:bg-white hover:text-rose-600"
                    >
                      <TrashIcon className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="my-5 text-center text-[9px] font-bold tracking-[0.08em] text-[#9aa2ad] uppercase">
        {activeThread.dateLabel}
      </div>

      <div className="space-y-3">
        {activeThread.messages.map((msg) => {
          if (msg.role === "user") {
            return (
              <div
                key={msg.id}
                className="rounded-[12px] bg-[#f5f7fa] px-3.5 py-3 text-[11px] leading-[1.65] text-[#5b6571]"
              >
                {msg.content}
              </div>
            );
          }

          return (
            <div key={msg.id} className="space-y-2.5">
              <div
                className={`text-[11px] leading-[1.7] ${
                  msg.isError ? "text-rose-600" : "text-[#606b77]"
                }`}
              >
                <div className="mb-1.5 flex items-center gap-1.5 font-extrabold text-[#4285f4]">
                  <SparkleIcon className="h-3 w-3" />
                  <span>AI Assistant</span>
                </div>
                <p className="whitespace-pre-line">{msg.content}</p>
              </div>

              {msg.suggestion && (
                <div className="rounded-[12px] border border-[#e5e8ed] bg-white p-3 text-[10px] text-[#66717d]">
                  <strong className="mb-1 block text-[11px] text-[#252c35]">
                    {msg.suggestion.heading}
                  </strong>
                  <p>{msg.suggestion.items.join(" · ")}</p>
                  <button
                    type="button"
                    onClick={() => onReviewSuggestion(msg.suggestion!)}
                    className="mt-2.5 rounded-[8px] bg-[#4285f4] px-2.5 py-1.5 text-[10px] font-semibold text-white transition hover:bg-[#2868d7]"
                  >
                    {msg.suggestion.buttonLabel}
                  </button>
                </div>
              )}

              {msg.question && (
                <div className="rounded-[12px] border border-[#cbdcf8] bg-[#f5f8fc] p-3 text-[10px] text-[#303944]">
                  <p className="font-bold text-[#17191c]">
                    {msg.question.pertanyaan}
                  </p>
                  {msg.question.resolvedAnswer ? (
                    <p className="mt-1.5 font-semibold text-[#18865b]">
                      Dijawab: {msg.question.resolvedAnswer}
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {msg.question.pilihan && msg.question.pilihan.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {msg.question.pilihan.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              disabled={isStreaming}
                              onClick={() => onAnswerQuestion(msg.id, opt)}
                              className="rounded-full border border-[#cbdcf8] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#2868d7] transition hover:bg-[#eaf2ff] disabled:opacity-50"
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={customAnswers[msg.id] ?? ""}
                          onChange={(e) =>
                            setCustomAnswers((prev) => ({
                              ...prev,
                              [msg.id]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              submitCustomAnswer(msg);
                            }
                          }}
                          placeholder="Tulis jawaban..."
                          className="min-w-0 flex-1 rounded-lg border border-[#e1e6ed] bg-white px-2 py-1 text-[10px] text-[#17191c] outline-none focus:border-[#4285f4]"
                        />
                        <button
                          type="button"
                          disabled={isStreaming}
                          onClick={() => submitCustomAnswer(msg)}
                          className="rounded-lg bg-[#4285f4] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#2868d7] disabled:opacity-50"
                        >
                          Kirim
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {msg.approval && (
                <div className="rounded-[12px] border border-[#e5e8ed] bg-white p-3 text-[10px] text-[#596371] shadow-2xs">
                  <strong className="block text-[11px] text-[#17191c]">
                    {msg.approval.judul}
                  </strong>
                  <p className="mt-1 leading-relaxed">{msg.approval.ringkasan}</p>
                  {msg.approval.decision ? (
                    <span
                      className={`mt-2 inline-block rounded-full px-2 py-0.5 text-[9px] font-bold ${
                        msg.approval.decision === "setuju"
                          ? "bg-emerald-50 text-[#18865b]"
                          : "bg-rose-50 text-rose-600"
                      }`}
                    >
                      Keputusan: {msg.approval.decision}
                    </span>
                  ) : (
                    <div className="mt-2.5 flex gap-1.5">
                      <button
                        type="button"
                        disabled={isStreaming}
                        onClick={() =>
                          onDecideApproval(
                            msg.id,
                            "setuju",
                            msg.approval?.actionId,
                          )
                        }
                        className="rounded-lg bg-[#18865b] px-2.5 py-1 text-[10px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        Setuju
                      </button>
                      <button
                        type="button"
                        disabled={isStreaming}
                        onClick={() =>
                          onDecideApproval(
                            msg.id,
                            "tolak",
                            msg.approval?.actionId,
                          )
                        }
                        className="rounded-lg border border-[#e5e8ed] bg-[#f5f7fa] px-2.5 py-1 text-[10px] font-semibold text-[#4d5865] hover:bg-[#edf0f4] disabled:opacity-50"
                      >
                        Tolak
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {isStreaming && (
          <div className="space-y-1.5 text-[11px] leading-[1.7] text-[#606b77]">
            <div className="flex items-center gap-1.5 font-extrabold text-[#4285f4]">
              <SparkleIcon className="h-3 w-3 animate-spin" />
              <span>AI Assistant</span>
            </div>
            <p className="whitespace-pre-line text-[#4d5865]">
              {streamingText || "Sedang menganalisis workspace..."}
            </p>
          </div>
        )}
        <div ref={bottomAnchorRef} />
      </div>
    </section>
  );
}

const INITIAL_THREADS: SidebarThread[] = [
  {
    id: "thread-explore-monthly",
    title: "Explore monthly performance",
    updatedAt: "10:42 AM",
    dateLabel: "TODAY · 10:42 AM",
    messages: [
      {
        id: "msg-u1",
        role: "user",
        content:
          "Analyze this sample dataset and create a visual summary on the canvas.",
        timestamp: "10:42 AM",
      },
      {
        id: "msg-a1",
        role: "assistant",
        content:
          "I found three useful views: a key metric, a trend chart, and a short insight. You can review the proposed objects before adding them to your canvas.",
        timestamp: "10:42 AM",
        suggestion: {
          heading: "3 objects ready to add",
          items: ["Key metric", "Performance trend", "AI insight"],
          buttonLabel: "Review on canvas",
          templateId: "ringkasan_eksekutif",
        },
      },
    ],
  },
  {
    id: "thread-summarize-research",
    title: "Summarize uploaded research",
    updatedAt: "Yesterday",
    dateLabel: "YESTERDAY · 04:15 PM",
    messages: [
      {
        id: "msg-u2",
        role: "user",
        content:
          "Ringkas temuan utama dari file penjualan dan pencairan dana bulan ini.",
        timestamp: "04:15 PM",
      },
      {
        id: "msg-a2",
        role: "assistant",
        content:
          "Silakan unggah file CSV/XLSX lewat tombol lampiran atau muat data demo melalui Workspace context agar saya bisa membuat ringkasannya.",
        timestamp: "04:15 PM",
      },
    ],
  },
  {
    id: "thread-comparison-chart",
    title: "Build a comparison chart",
    updatedAt: "Yesterday",
    dateLabel: "YESTERDAY · 11:20 AM",
    messages: [
      {
        id: "msg-u3",
        role: "user",
        content: "Bandingkan estimasi laba vs laba pasti per kategori produk.",
        timestamp: "11:20 AM",
      },
      {
        id: "msg-a3",
        role: "assistant",
        content:
          "Siap. Gunakan perintah cepat atau ketik detail produk/file yang ingin dibandingkan.",
        timestamp: "11:20 AM",
      },
    ],
  },
];

function formatTimeNow(): string {
  return new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Floating glassmorphism AI Assistant sidebar matching the Workspace UI prototype.
 * Exported from this file so all sidebar modules stay inside `app/api/workspace`.
 */
export function WorkspaceSidebar({
  workspaceId = "default",
  initialOpen = true,
  isOpen: controlledOpen,
  onToggleOpen,
  onReviewOnCanvas,
  onCanvasUpdated,
  onPendingActionsUpdated,
  className = "",
}: WorkspaceSidebarProps) {
  const [internalOpen, setInternalOpen] = useState(initialOpen);
  const open = controlledOpen ?? internalOpen;

  const [threads, setThreads] = useState<SidebarThread[]>(INITIAL_THREADS);
  const [activeThreadId, setActiveThreadId] = useState<string>(
    INITIAL_THREADS[0].id,
  );
  const [activePanel, setActivePanel] = useState<SidebarFeaturePanel>("none");
  const [contextScope, setContextScope] = useState<ContextScope>({
    includeSales: true,
    includeIncome: true,
    includeFeeRule: true,
  });

  const [workspaceMeta, setWorkspaceMeta] = useState<WorkspaceMeta>({
    activeTemplateId: "ringkasan_eksekutif",
    templates: [],
    files: [],
    pendingActions: [],
    agentMode: "checking",
  });

  const [prompt, setPrompt] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [isMutatingWorkspace, setIsMutatingWorkspace] = useState(false);
  const [plan, setPlan] = useState<PlanTask[]>([]);
  const [traces, setTraces] = useState<ToolTraceEntry[]>([]);
  const [toastText, setToastText] = useState<string | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idCounterRef = useRef(1);

  const nextId = useCallback((prefix: string) => {
    idCounterRef.current += 1;
    return `${prefix}-${idCounterRef.current}`;
  }, []);

  const showToast = useCallback((message: string) => {
    setToastText(message);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastText(null);
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const refreshWorkspace = useCallback(async () => {
    try {
      const [wsRes, agentRes] = await Promise.all([
        fetch(`/api/workspace?workspaceId=${encodeURIComponent(workspaceId)}`),
        fetch("/api/agent"),
      ]);

      if (wsRes.ok) {
        const wsJson = (await wsRes.json()) as {
          activeTemplateId: AnalysisTemplateId;
          templates: WorkspaceMeta["templates"];
          files: WorkspaceMeta["files"];
          pendingActions: WorkspaceMeta["pendingActions"];
        };
        setWorkspaceMeta((prev) => ({
          ...prev,
          activeTemplateId: wsJson.activeTemplateId,
          templates: wsJson.templates ?? [],
          files: wsJson.files ?? [],
          pendingActions: wsJson.pendingActions ?? [],
        }));
        onPendingActionsUpdated?.(wsJson.pendingActions ?? []);
      }

      if (agentRes.ok) {
        const agentJson = (await agentRes.json()) as { mode?: "llm" | "mock" };
        setWorkspaceMeta((prev) => ({
          ...prev,
          agentMode: agentJson.mode ?? "mock",
        }));
      }
    } catch {
      setWorkspaceMeta((prev) => ({ ...prev, agentMode: "mock" }));
    }
  }, [workspaceId, onPendingActionsUpdated]);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  const activeThread =
    threads.find((t) => t.id === activeThreadId) ?? threads[0];

  function handleSetOpen(nextOpen: boolean) {
    if (controlledOpen === undefined) {
      setInternalOpen(nextOpen);
    }
    onToggleOpen?.(nextOpen);
  }

  function togglePanel(panel: Exclude<SidebarFeaturePanel, "none">) {
    setActivePanel((prev) => (prev === panel ? "none" : panel));
  }

  function handleNewChat() {
    const newThreadId = nextId("thread");
    const timeLabel = formatTimeNow();
    const newThread: SidebarThread = {
      id: newThreadId,
      title: `New chat ${threads.length + 1}`,
      updatedAt: timeLabel,
      dateLabel: `TODAY · ${timeLabel.toUpperCase()}`,
      messages: [
        {
          id: nextId("msg"),
          role: "assistant",
          content:
            "Halo! Saya AI Assistant untuk workspace Anda. Unggah file data atau tanyakan analisis yang ingin dibuat.",
          timestamp: timeLabel,
        },
      ],
    };
    setThreads((prev) => [newThread, ...prev]);
    setActiveThreadId(newThreadId);
    setPlan([]);
    setTraces([]);
    setActivePanel("none");
    showToast("New conversation started");
  }

  function handleDeleteThread(threadId: string) {
    setThreads((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((t) => t.id !== threadId);
      if (activeThreadId === threadId && filtered[0]) {
        setActiveThreadId(filtered[0].id);
      }
      return filtered;
    });
    showToast("Conversation removed");
  }

  const appendMessageToThread = useCallback(
    (threadId: string, msg: ChatMessage) => {
      setThreads((prev) =>
        prev.map((thread) => {
          if (thread.id !== threadId) return thread;
          const shouldRetitle =
            msg.role === "user" &&
            (thread.title.startsWith("New chat") ||
              thread.messages.length <= 1);
          return {
            ...thread,
            title: shouldRetitle
              ? msg.content.slice(0, 34) +
                (msg.content.length > 34 ? "…" : "")
              : thread.title,
            updatedAt: msg.timestamp,
            messages: [...thread.messages, msg],
          };
        }),
      );
    },
    [],
  );

  const runAgentTurn = useCallback(
    async (
      threadId: string,
      payload:
        | { threadId: string; workspaceId: string; message: string }
        | { threadId: string; resume: unknown },
    ) => {
      setIsStreaming(true);
      setStreamingText("");
      let accumulatedText = "";
      let latestSuggestion: MessageSuggestion | undefined;
      let latestQuestion: ChatMessage["question"];
      let latestApproval: ChatMessage["approval"];
      let runError: string | null = null;

      try {
        await streamAgentSse(payload, (ev) => {
          switch (ev.event) {
            case "plan_updated": {
              setPlan(ev.data.steps ?? []);
              break;
            }
            case "tool_started": {
              const entry: ToolTraceEntry = {
                traceId: ev.data.trace_id,
                tool: ev.data.tool,
                argsRingkas: ev.data.args_ringkas,
                status: "running",
                startedAt: ev.data.started_at,
              };
              setTraces((prev) => [...prev, entry]);
              break;
            }
            case "tool_finished": {
              setTraces((prev) =>
                prev.map((item) =>
                  item.traceId === ev.data.trace_id
                    ? {
                        ...item,
                        status: ev.data.status,
                        durasiMs: ev.data.durasi_ms,
                        ringkasan: ev.data.ringkasan,
                      }
                    : item,
                ),
              );
              break;
            }
            case "canvas_updated": {
              const titles = ev.data.canvas
                .slice(0, 3)
                .map((widget) => widget.judul);
              latestSuggestion = {
                heading: `${ev.data.canvas.length} objects ready on canvas`,
                items:
                  titles.length > 0 ? titles : ["Summary", "Metrics", "Chart"],
                buttonLabel: "Review on canvas",
                templateId: ev.data.active_template_id,
              };
              onCanvasUpdated?.({
                activeTemplateId: ev.data.active_template_id,
                canvas: ev.data.canvas,
              });
              break;
            }
            case "message_delta": {
              accumulatedText += ev.data.teks;
              setStreamingText(accumulatedText);
              break;
            }
            case "input_required": {
              const data = ev.data;
              latestQuestion = {
                type: "question",
                pertanyaan:
                  typeof data.pertanyaan === "string"
                    ? data.pertanyaan
                    : "AI membutuhkan informasi tambahan:",
                pilihan: Array.isArray(data.pilihan)
                  ? data.pilihan.filter(
                      (x): x is string => typeof x === "string",
                    )
                  : undefined,
                wajib: Boolean(data.wajib),
              };
              break;
            }
            case "approval_required": {
              const data = ev.data;
              const actionId =
                typeof data.action_id === "string"
                  ? data.action_id
                  : typeof data.actionId === "string"
                    ? data.actionId
                    : undefined;
              const target =
                typeof data.target === "string" ? data.target : undefined;
              const jenisLabel =
                typeof data.jenis === "string"
                  ? data.jenis.replaceAll("_", " ")
                  : undefined;
              const judul =
                typeof data.judul === "string"
                  ? data.judul
                  : target
                    ? `Usulan: ${target}`
                    : jenisLabel
                      ? `Usulan ${jenisLabel}`
                      : "Usulan tindakan AI";
              const ringkasan =
                typeof data.preview === "string"
                  ? data.preview
                  : typeof data.alasan === "string"
                    ? data.alasan
                    : typeof data.ringkasan === "string"
                      ? data.ringkasan
                      : "Tinjau perubahan sebelum diterapkan ke workspace.";
              latestApproval = {
                type: "approval",
                actionId,
                judul,
                ringkasan,
                target,
              };
              break;
            }
            case "error": {
              runError = ev.data.pesan;
              break;
            }
            case "run_completed": {
              if (Array.isArray(ev.data.traces) && ev.data.traces.length > 0) {
                setTraces(ev.data.traces);
              }
              break;
            }
          }
        });
      } catch (err) {
        runError =
          err instanceof Error
            ? err.message
            : "Tidak dapat terhubung ke layanan AI.";
      } finally {
        setIsStreaming(false);
        setStreamingText("");
      }

      const timestamp = formatTimeNow();
      if (runError) {
        appendMessageToThread(threadId, {
          id: nextId("msg"),
          role: "assistant",
          content: runError,
          timestamp,
          isError: true,
        });
        return;
      }

      const finalText =
        accumulatedText.trim() ||
        (latestQuestion
          ? "Saya butuh konfirmasi singkat sebelum melanjutkan."
          : latestApproval
            ? "Saya menyiapkan usulan tindakan untuk Anda setujui."
            : "Analisis selesai diproses.");

      appendMessageToThread(threadId, {
        id: nextId("msg"),
        role: "assistant",
        content: finalText,
        timestamp,
        suggestion: latestSuggestion,
        question: latestQuestion,
        approval: latestApproval,
      });

      void refreshWorkspace();
    },
    [appendMessageToThread, nextId, onCanvasUpdated, refreshWorkspace],
  );

  async function sendPromptText(rawText: string) {
    const clean = rawText.trim();
    if (!clean || isStreaming) return;

    const targetThreadId = activeThread.id;
    const timestamp = formatTimeNow();

    appendMessageToThread(targetThreadId, {
      id: nextId("msg"),
      role: "user",
      content: clean,
      timestamp,
    });

    setPrompt("");
    setActivePanel("none");

    const activeScopes = [
      contextScope.includeSales ? "penjualan" : null,
      contextScope.includeIncome ? "income" : null,
      contextScope.includeFeeRule ? "potongan" : null,
    ].filter(Boolean);

    const contextualMessage =
      activeScopes.length === 3
        ? clean
        : `${clean}\n[Fokus konteks: ${activeScopes.join(", ") || "umum"}]`;

    await runAgentTurn(targetThreadId, {
      threadId: targetThreadId,
      workspaceId,
      message: contextualMessage,
    });
  }

  async function handleSeedDemo() {
    setIsMutatingWorkspace(true);
    try {
      const res = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, action: "seed_demo" }),
      });
      if (!res.ok) {
        showToast("Gagal memuat data demo");
        return;
      }
      await refreshWorkspace();
      showToast("Data demo bisnis berhasil dimuat");
    } catch {
      showToast("Gagal menghubungi API workspace");
    } finally {
      setIsMutatingWorkspace(false);
    }
  }

  async function handleSelectTemplate(templateId: AnalysisTemplateId) {
    setIsMutatingWorkspace(true);
    try {
      const res = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          action: "apply_template",
          templateId,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          activeTemplateId: AnalysisTemplateId;
          canvas: Parameters<
            NonNullable<WorkspaceSidebarProps["onCanvasUpdated"]>
          >[0]["canvas"];
        };
        setWorkspaceMeta((prev) => ({
          ...prev,
          activeTemplateId: json.activeTemplateId,
        }));
        onCanvasUpdated?.({
          activeTemplateId: json.activeTemplateId,
          canvas: json.canvas,
        });
        showToast("Fokus analisis diperbarui");
      }
    } finally {
      setIsMutatingWorkspace(false);
    }
  }

  async function handleUploadFile(file: File, jenis: FileJenis) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("jenis", jenis);
    formData.append("workspaceId", workspaceId);

    try {
      const res = await fetch("/api/files", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(json.error ?? "Gagal mengunggah file");
        return;
      }
      await refreshWorkspace();
      showToast(`File ${file.name} berhasil diunggah`);
    } catch {
      showToast("Gagal mengunggah file");
    }
  }

  async function handleAnswerQuestion(messageId: string, answer: string) {
    setThreads((prev) =>
      prev.map((thread) =>
        thread.id !== activeThread.id
          ? thread
          : {
              ...thread,
              messages: thread.messages.map((m) =>
                m.id === messageId && m.question
                  ? {
                      ...m,
                      question: { ...m.question, resolvedAnswer: answer },
                    }
                  : m,
              ),
            },
      ),
    );
    await runAgentTurn(activeThread.id, {
      threadId: activeThread.id,
      resume: answer,
    });
  }

  async function handleDecideApproval(
    messageId: string,
    decision: "setuju" | "tolak",
  ) {
    setThreads((prev) =>
      prev.map((thread) =>
        thread.id !== activeThread.id
          ? thread
          : {
              ...thread,
              messages: thread.messages.map((m) =>
                m.id === messageId && m.approval
                  ? { ...m, approval: { ...m.approval, decision } }
                  : m,
              ),
            },
      ),
    );

    await runAgentTurn(activeThread.id, {
      threadId: activeThread.id,
      resume: { decision },
    });
  }

  function handleReviewSuggestion(suggestion: MessageSuggestion) {
    if (onReviewOnCanvas) {
      onReviewOnCanvas(suggestion);
      return;
    }
    showToast("Canvas belum dihubungkan — siap review di canvas");
  }

  function handleSelectQuickPrompt(selectedPrompt: string, sendNow: boolean) {
    if (sendNow) {
      void sendPromptText(selectedPrompt);
      return;
    }
    setPrompt(selectedPrompt);
    setActivePanel("none");
  }

  const runningTracesCount = traces.filter(
    (t) => t.status === "running",
  ).length;

  return (
    <>
      {toastText && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#17191c] px-4 py-2 text-[11px] font-medium text-white shadow-lg"
        >
          {toastText}
        </div>
      )}

      {!open && (
        <button
          type="button"
          onClick={() => handleSetOpen(true)}
          className="fixed top-4 left-4 z-30 flex items-center gap-2 rounded-[12px] border border-[#e5e8ed] bg-white/85 px-3.5 py-2.5 text-[11px] font-semibold text-[#17191c] shadow-[0_12px_36px_rgba(24,35,52,0.10)] backdrop-blur-[18px] transition hover:bg-white"
        >
          <MenuIcon className="h-3.5 w-3.5 text-[#4d5865]" />
          <span>Open AI Assistant</span>
        </button>
      )}

      <aside
        aria-label="AI Assistant Sidebar"
        className={`fixed top-4 bottom-4 left-4 z-20 flex w-[min(88vw,344px)] flex-col overflow-hidden rounded-[20px] border border-white/85 bg-white/85 shadow-[0_12px_36px_rgba(24,35,52,0.10)] backdrop-blur-[18px] transition-all duration-300 ease-out md:w-[344px] ${
          open
            ? "translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-[calc(100%+24px)] opacity-0"
        } ${className}`}
      >
        <div className="flex-none border-b border-[#e5e8ed]/80 px-[18px] pt-[18px] pb-[13px]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="grid h-6 w-6 place-items-center rounded-[8px] bg-[#17191c] text-white">
                <SparkleIcon className="h-3.5 w-3.5" />
              </div>
              <h1 className="m-0 text-[14px] font-bold tracking-[-0.02em] text-[#17191c]">
                AI Assistant
              </h1>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleNewChat}
                className="flex items-center gap-1 rounded-[10px] border border-[#e5e8ed] bg-white px-2.5 py-1.5 text-[10px] font-semibold text-[#4d5865] transition hover:bg-[#f5f7fa]"
              >
                <PlusIcon className="h-3 w-3" />
                <span>New chat</span>
              </button>

              <button
                type="button"
                onClick={() => handleSetOpen(false)}
                aria-label="Tutup sidebar AI"
                title="Collapse sidebar"
                className="grid h-7 w-7 place-items-center rounded-[9px] border border-transparent text-[#68717d] transition hover:border-[#e5e8ed] hover:bg-white hover:text-[#17191c]"
              >
                <SidebarCollapseIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => togglePanel("context")}
            aria-expanded={activePanel === "context"}
            className={`mt-3.5 flex w-full items-center justify-between rounded-[10px] px-[11px] py-[10px] text-[11px] transition ${
              activePanel === "context"
                ? "bg-[#edf4ff] text-[#2868d7]"
                : "bg-[#f5f8fc] text-[#4d5865] hover:bg-[#edf4ff]/70"
            }`}
          >
            <span className="flex items-center gap-2 font-medium">
              <span className="inline-block h-2 w-2 rounded-full bg-[#18865b]" />
              <span>Workspace context</span>
              {workspaceMeta.files.length > 0 && (
                <span className="rounded-full bg-white/90 px-1.5 py-0.5 text-[9px] font-bold text-[#18865b]">
                  {workspaceMeta.files.length} file
                </span>
              )}
            </span>
            <ChevronDownIcon
              className={`h-3.5 w-3.5 transition-transform ${
                activePanel === "context" ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>

        <SidebarMessageList
          threads={threads}
          activeThread={activeThread}
          onSelectThread={(id) => setActiveThreadId(id)}
          onDeleteThread={handleDeleteThread}
          onReviewSuggestion={handleReviewSuggestion}
          onAnswerQuestion={handleAnswerQuestion}
          onDecideApproval={handleDecideApproval}
          isStreaming={isStreaming}
          streamingText={streamingText}
        />

        <SidebarFeaturePanels
          activePanel={activePanel}
          onClose={() => setActivePanel("none")}
          workspaceId={workspaceId}
          workspaceMeta={workspaceMeta}
          contextScope={contextScope}
          onChangeContextScope={setContextScope}
          onSelectTemplate={handleSelectTemplate}
          onSeedDemo={handleSeedDemo}
          onUploadFile={handleUploadFile}
          onSelectQuickPrompt={handleSelectQuickPrompt}
          plan={plan}
          traces={traces}
          isStreaming={isStreaming}
          isMutatingWorkspace={isMutatingWorkspace}
        />

        <div className="flex-none border-t border-[#e5e8ed]/85 bg-white/70 p-3">
          <div className="rounded-[13px] border border-[#e1e6ed] bg-white p-3 shadow-[0_3px_10px_rgba(20,30,45,0.04)]">
            <textarea
              id="workspace-ai-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendPromptText(prompt);
                }
              }}
              placeholder="Ask AI or describe what to create…"
              rows={2}
              className="min-h-[36px] w-full resize-none border-0 bg-transparent text-[11px] leading-relaxed text-[#17191c] placeholder-[#8c95a0] outline-none"
            />

            <div className="mt-1.5 flex items-center justify-between">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => togglePanel("files")}
                  title="Upload & File Data"
                  aria-label="Upload dan kelola file data"
                  aria-pressed={activePanel === "files"}
                  className={`grid h-7 w-7 place-items-center rounded-lg text-[12px] transition ${
                    activePanel === "files"
                      ? "bg-[#edf4ff] text-[#2868d7]"
                      : "text-[#8c95a0] hover:bg-[#f5f7fa] hover:text-[#4d5865]"
                  }`}
                >
                  <PaperclipIcon className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => togglePanel("prompts")}
                  title="Perintah Cepat AI"
                  aria-label="Buka perintah cepat AI"
                  aria-pressed={activePanel === "prompts"}
                  className={`grid h-7 w-7 place-items-center rounded-lg text-[12px] transition ${
                    activePanel === "prompts"
                      ? "bg-[#edf4ff] text-[#2868d7]"
                      : "text-[#8c95a0] hover:bg-[#f5f7fa] hover:text-[#4d5865]"
                  }`}
                >
                  <BoltIcon className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => togglePanel("activity")}
                  title="Rencana & Jejak Tool AI"
                  aria-label="Lihat rencana dan jejak aktivitas AI"
                  aria-pressed={activePanel === "activity"}
                  className={`relative grid h-7 w-7 place-items-center rounded-lg text-[12px] transition ${
                    activePanel === "activity"
                      ? "bg-[#edf4ff] text-[#2868d7]"
                      : "text-[#8c95a0] hover:bg-[#f5f7fa] hover:text-[#4d5865]"
                  }`}
                >
                  <ActivityIcon className="h-3.5 w-3.5" />
                  {(runningTracesCount > 0 || traces.length > 0) && (
                    <span
                      className={`absolute top-1 right-1 h-1.5 w-1.5 rounded-full ${
                        runningTracesCount > 0
                          ? "animate-pulse bg-[#4285f4]"
                          : "bg-[#18865b]"
                      }`}
                    />
                  )}
                </button>
              </div>

              <button
                type="button"
                disabled={!prompt.trim() || isStreaming}
                onClick={() => void sendPromptText(prompt)}
                aria-label="Kirim pesan ke AI"
                className="grid h-[31px] w-[31px] place-items-center rounded-[9px] bg-[#4285f4] text-white transition hover:bg-[#2868d7] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <SendArrowIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          <p className="mt-2 text-center text-[9px] text-[#a1a8b1]">
            AI output can be inaccurate. Review before using.
          </p>
        </div>
      </aside>
    </>
  );
}
