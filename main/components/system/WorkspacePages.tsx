"use client";

import { ArrowLeft, ChevronLeft, ChevronRight, Layers, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useWorkspace } from "./WorkspaceContext";

const mobileQuery = "(max-width: 767px)";
function subscribe(listener: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
type Page = { board: boolean; frame?: string; index?: number };
const chat: Page = { board: false };

export function resolvePage(
  page: Page,
  frames: readonly { id: string }[],
): Page {
  if (!frames.length) return chat;
  if (!page.frame) return page;
  const found = frames.findIndex((f) => f.id === page.frame);
  const index =
    found < 0 ? Math.min(page.index ?? 0, frames.length - 1) : found;
  return { ...page, frame: frames[index].id, index };
}

export function useWorkspacePages() {
  const { snapshot, activeThreadId, sidebarOpen, setSidebarOpen } =
    useWorkspace();
  const mobile = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(mobileQuery).matches,
    () => false,
  );
  const frames = snapshot?.canvases ?? [];
  const [entry, setEntry] = useState<Page>(chat);
  const page = resolvePage(entry, frames);
  const expanded = page.frame;
  const board = mobile && page.board;
  const scroll = useRef(new Map<string, number>());
  const opener = useRef("");
  const wasBoard = useRef(false);
  const lastFrame = useRef<string | null>(null);
  const [recent, setRecent] = useState("");
  const viewport = useRef<HTMLElement>(null);
  const back = useCallback(() => {
    if (window.history.state?.athenaPage?.thread === activeThreadId)
      window.history.back();
    else setEntry(chat);
  }, [activeThreadId]);
  function navigate(next: Page, replace = false) {
    const state = { athenaPage: { thread: activeThreadId, page: next } };
    if (replace) window.history.replaceState(state, "");
    else window.history.pushState(state, "");
    setEntry(next);
  }
  function expand(id: string) {
    if (!frames.some((frame) => frame.id === id)) return;
    if (!expanded) opener.current = id;
    setRecent(id);
    navigate(
      {
        board: page.board,
        frame: id,
        index: frames.findIndex((f) => f.id === id),
      },
      !!expanded,
    );
  }
  useEffect(() => {
    function onPop(event: PopStateEvent) {
      const marker = event.state?.athenaPage;
      setEntry(marker?.thread === activeThreadId ? marker.page : chat);
    }
    function onKey(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        (expanded || board) &&
        !event.defaultPrevented &&
        !event.repeat &&
        !document.querySelector("dialog[open]")
      ) {
        event.preventDefault();
        back();
      }
    }
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
    };
  }, [activeThreadId, back, board, expanded]);
  useEffect(() => {
    if (
      !snapshot ||
      (entry.frame === page.frame &&
        entry.index === page.index &&
        entry.board === page.board)
    )
      return;
    const timer = requestAnimationFrame(() => {
      if (!frames.length && (entry.board || entry.frame)) {
        back();
      } else navigate(page, true);
    });
    return () => cancelAnimationFrame(timer);
  });
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    el.scrollTop =
      board || expanded ? (scroll.current.get(expanded ?? "board") ?? 0) : 0;
    if (board && !expanded && !wasBoard.current)
      el.querySelector<HTMLElement>("[data-back-chat]")?.focus({
        preventScroll: true,
      });
    if (
      !board &&
      !expanded &&
      (wasBoard.current || lastFrame.current) &&
      mobile
    )
      el.closest(".athena-workspace")
        ?.querySelector<HTMLElement>("[data-open-board]")
        ?.focus({ preventScroll: true });
    if (expanded && !lastFrame.current)
      el.querySelector<HTMLElement>("[data-close-frame]")?.focus({
        preventScroll: true,
      });
    if (!expanded && lastFrame.current && (board || !mobile)) {
      const original = Array.from(
        el.querySelectorAll<HTMLElement>("[data-frame-id]"),
      ).find((section) => section.dataset.frameId === opener.current);
      const button =
        original?.querySelector<HTMLElement>("[data-expand]") ??
        el.querySelector<HTMLElement>("[data-back-chat]");
      button?.focus({ preventScroll: true });
    }
    wasBoard.current = board;
    lastFrame.current = expanded ?? null;
  }, [expanded, board, mobile]);
  return {
    mobile,
    board,
    expanded,
    frames,
    index: page.index ?? 0,
    expand,
    back,
    viewport,
    saveScroll: (top: number) => scroll.current.set(expanded ?? "board", top),
    openBoard: () => navigate({ board: true }),
    returnToChat: () => {
      if (board) back();
      else if (!sidebarOpen) setSidebarOpen(true);
    },
    lastName: frames.find((f) => f.id === recent)?.nama ?? frames.at(-1)?.nama,
  };
}

export type WorkspacePages = ReturnType<typeof useWorkspacePages>;
export const PagesContext = createContext<WorkspacePages | null>(null);

const iconButton =
  "inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-xl text-sm font-medium hover:bg-gray-100 disabled:opacity-30";
export function PageNavigation({ view }: { view: WorkspacePages }) {
  const { expanded, index, frames, expand, back } = view;
  const { syncStatus, refreshWorkspace } = useWorkspace();
  return (
    <nav
      aria-label="Navigasi kanvas"
      className="athena-page-nav sticky top-0 z-50 border-b border-gray-200 bg-white/95 backdrop-blur"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-1 px-2 py-1 sm:px-5">
        {expanded ? (
          <>
            <button
              type="button"
              data-close-frame
              className={iconButton + " px-2"}
              onClick={back}
              aria-label="Tutup tampilan penuh"
            >
              <X size={18} />
              Tutup
            </button>
            <div className="mx-auto flex min-w-0 items-center gap-1">
              <button
                type="button"
                aria-label="Sebelumnya"
                disabled={index === 0}
                className={iconButton}
                onClick={() => expand(frames[index - 1].id)}
              >
                <ChevronLeft size={19} />
              </button>
              <select
                className="min-w-0 max-w-full truncate rounded-lg bg-gray-100 px-2 py-2 text-base font-medium sm:text-sm"
                aria-label="Pilih kanvas"
                value={expanded}
                onChange={(e) => expand(e.target.value)}
              >
                {frames.map((frame, i) => (
                  <option key={frame.id} value={frame.id}>
                    {i + 1}. {frame.nama}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Berikutnya"
                disabled={index === frames.length - 1}
                className={iconButton}
                onClick={() => expand(frames[index + 1].id)}
              >
                <ChevronRight size={19} />
              </button>
            </div>
            <span className="hidden w-20 text-right text-xs text-gray-500 tabular-nums sm:inline">
              {index + 1} / {frames.length}
            </span>
          </>
        ) : (
          <>
            <button
              type="button"
              className={iconButton + " px-2"}
              data-back-chat
              onClick={back}
            >
              <ArrowLeft size={18} /> Kembali ke chat
            </button>
            <span className="ml-auto mr-3 text-xs text-gray-500">
              {frames.length} kanvas
            </span>
          </>
        )}
      </div>
      {syncStatus === "gagal" && (
        <div
          role="status"
          className="flex items-center justify-center gap-3 bg-rose-50 py-2 text-xs text-rose-800"
        >
          Gagal sinkron
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => void refreshWorkspace()}
          >
            Coba lagi
          </button>
        </div>
      )}
    </nav>
  );
}

export function BoardCard({ view }: { view: WorkspacePages }) {
  const { syncStatus, refreshWorkspace, canvasLoading } = useWorkspace();
  const loading = canvasLoading || syncStatus === "memuat";
  const failed = syncStatus === "gagal";
  if (!view.frames.length && !failed)
    return loading ? (
      <span role="status" className="px-4 py-2 text-xs text-gray-500">
        Memuat kanvas…
      </span>
    ) : null;
  return (
    <div className="mx-3 mb-2 flex shrink-0 items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-3 py-2 text-left text-sm">
      <button
        type="button"
        data-open-board
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
        disabled={!view.frames.length}
        onClick={view.openBoard}
      >
        <Layers className="shrink-0 text-blue-600" size={20} />
        <span className="min-w-0">
          <span className="block font-medium">
            {view.frames.length ? "Buka kanvas" : "Kanvas"}
            {view.frames.length ? " · " + view.frames.length : ""}
          </span>
          <span role="status" className="block truncate text-xs text-gray-600">
            {failed
              ? "Gagal sinkron"
              : loading
                ? "Memuat kanvas…"
                : view.lastName}
          </span>
        </span>
        {!failed && (
          <ChevronRight
            className="ml-auto shrink-0"
            size={16}
            aria-hidden="true"
          />
        )}
      </button>
      {failed && (
        <button
          className="text-xs font-medium text-blue-700"
          onClick={() => void refreshWorkspace()}
        >
          Coba lagi
        </button>
      )}
    </div>
  );
}
