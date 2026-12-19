"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent, WheelEvent } from "react";
import "./workspace.css";
import { WorkspaceSidebar } from "@/components/Sidebar/sidebarMessageListt";
import type { SidebarThread } from "@/lib/type/sidebar-types";

const DEMO_THREADS: SidebarThread[] = [
  {
    id: "thread-demo-1",
    title: "Contoh percakapan",
    updatedAt: "10:42",
    dateLabel: "HARI INI · 10:42",
    messages: [
      {
        id: "msg-demo-1",
        role: "user",
        content: "Halo, apa kabar?",
        timestamp: "10:42",
      },
      {
        id: "msg-demo-2",
        role: "assistant",
        content: "Halo! Ini contoh balasan untuk preview komponen sidebar.",
        timestamp: "10:42",
      },
    ],
  },
  {
    id: "thread-demo-2",
    title: "Ide fitur baru",
    updatedAt: "Kemarin",
    dateLabel: "KEMARIN · 16:20",
    messages: [
      {
        id: "msg-demo-3",
        role: "user",
        content: "Catat ide fitur untuk minggu depan.",
        timestamp: "16:20",
      },
      {
        id: "msg-demo-4",
        role: "assistant",
        content: "Siap, ini contoh thread kedua di sidebar.",
        timestamp: "16:20",
      },
    ],
  },
];

type Tool = "select" | "hand" | "note";
type Point = { x: number; y: number };
type CanvasCard = {
  id: string;
  kind: "metric" | "chart" | "insight" | "table" | "suggestion" | "note";
  x: number;
  y: number;
  title?: string;
  content?: string;
};

const INITIAL_CARDS: CanvasCard[] = [
  { id: "metric", kind: "metric", x: -510, y: -225 },
  { id: "chart", kind: "chart", x: -180, y: -275 },
  { id: "insight", kind: "insight", x: 245, y: -220 },
  { id: "table", kind: "table", x: -390, y: 105 },
  { id: "suggestion", kind: "suggestion", x: 110, y: 145 },
];

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 1.8;

function CanvasWorkspace() {
  const [tool, setTool] = useState<Tool>("select");
  const [zoom, setZoom] = useState(0.78);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [cards, setCards] = useState<CanvasCard[]>(INITIAL_CARDS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [toast, setToast] = useState("");

  const canvasRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{
    type: "pan" | "card";
    pointerId: number;
    startPointer: Point;
    startOffset: Point;
    cardId?: string;
    startCard?: Point;
  } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 1800);
  }, []);

  const clampZoom = (value: number) =>
    Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));

  const zoomAt = useCallback((nextZoom: number, clientX?: number, clientY?: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const centerX = clientX ?? rect.left + rect.width / 2;
    const centerY = clientY ?? rect.top + rect.height / 2;
    const anchorX = centerX - rect.left - rect.width / 2;
    const anchorY = centerY - rect.top - rect.height / 2;
    const next = clampZoom(nextZoom);
    const ratio = next / zoom;

    setOffset((current) => ({
      x: anchorX - (anchorX - current.x) * ratio,
      y: anchorY - (anchorY - current.y) * ratio,
    }));
    setZoom(next);
  }, [zoom]);

  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;

    const target = event.target as HTMLElement;
    const cardElement = target.closest<HTMLElement>("[data-card-id]");
    const cardId = cardElement?.dataset.cardId;

    if (tool === "select" && cardId) {
      const card = cards.find((item) => item.id === cardId);
      if (!card) return;

      setSelectedId(cardId);
      setIsPanning(false);
      dragRef.current = {
        type: "card",
        pointerId: event.pointerId,
        startPointer: { x: event.clientX, y: event.clientY },
        startOffset: offset,
        cardId,
        startCard: { x: card.x, y: card.y },
      };
    } else {
      setSelectedId(null);
      setIsPanning(true);
      dragRef.current = {
        type: "pan",
        pointerId: event.pointerId,
        startPointer: { x: event.clientX, y: event.clientY },
        startOffset: offset,
      };
    }

    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const dx = event.clientX - drag.startPointer.x;
    const dy = event.clientY - drag.startPointer.y;

    if (drag.type === "pan") {
      setOffset({
        x: drag.startOffset.x + dx,
        y: drag.startOffset.y + dy,
      });
      return;
    }

    if (drag.cardId && drag.startCard) {
      setCards((current) =>
        current.map((card) =>
          card.id === drag.cardId
            ? {
                ...card,
                x: drag.startCard!.x + dx / zoom,
                y: drag.startCard!.y + dy / zoom,
              }
            : card
        )
      );
    }
  };

  const handlePointerUp = (event: PointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      setIsPanning(false);
    }
  };

  const handleWheel = (event: WheelEvent<HTMLElement>) => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      zoomAt(zoom + (event.deltaY < 0 ? 0.06 : -0.06), event.clientX, event.clientY);
    }
  };

  const addNote = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const worldX = (rect.width / 2 - offset.x) / zoom;
    const worldY = (rect.height / 2 - offset.y) / zoom;
    const id = `note-${Date.now()}`;

    setCards((current) => [
      ...current,
      {
        id,
        kind: "note",
        x: worldX - 110,
        y: worldY - 65,
        title: "Untitled note",
        content: "Write your thoughts here…",
      },
    ]);
    setSelectedId(id);
    setTool("select");
    showToast("Note added — click the text to edit");
  };

  const updateNote = (id: string, content: string) => {
    setCards((current) =>
      current.map((card) => (card.id === id ? { ...card, content } : card))
    );
  };

  const fitCanvas = () => {
    setZoom(0.78);
    setOffset({ x: 0, y: 0 });
    setSelectedId(null);
    showToast("Canvas view reset");
  };

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    const selected = cards.find((card) => card.id === selectedId);
    if (selected?.kind !== "note") {
      showToast("Only notes can be deleted in this prototype");
      return;
    }
    setCards((current) => current.filter((card) => card.id !== selectedId));
    setSelectedId(null);
    showToast("Note deleted");
  }, [cards, selectedId, showToast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if (isTyping) return;
      if (event.key === "Escape") setSelectedId(null);
      if (event.key === "Delete" || event.key === "Backspace") deleteSelected();
      if (event.code === "Space") {
        event.preventDefault();
        setTool("hand");
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") setTool("select");
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [deleteSelected]);

  const renderCard = (card: CanvasCard) => {
    const selected = selectedId === card.id;
    const className = `canvas-object object-${card.kind}${selected ? " is-selected" : ""}`;

    if (card.kind === "metric") {
      return (
        <article className={`${className} metric-object`} data-card-id={card.id} key={card.id}>
          <div className="object-eyebrow"><span>KEY METRIC</span><span>AI GENERATED · 10:42</span></div>
          <h2>$24,680</h2>
          <p>Total revenue</p>
          <div className="object-positive">↗ +12.5% compared to previous period</div>
        </article>
      );
    }

    if (card.kind === "chart") {
      const heights = [35, 52, 42, 68, 57, 78, 88];
      return (
        <article className={`${className} chart-object`} data-card-id={card.id} key={card.id}>
          <div className="object-heading">
            <div><span className="object-eyebrow">PERFORMANCE TREND</span><p>Weekly activity</p></div>
            <span className="object-eyebrow">CHART · 7 DAYS</span>
          </div>
          <div className="object-chart">
            {heights.map((height, index) => (
              <div className="object-chart-column" key={index}>
                <div className="object-chart-bar" style={{ height: `${height}%` }} />
                <span>{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index]}</span>
              </div>
            ))}
          </div>
        </article>
      );
    }

    if (card.kind === "insight") {
      return (
        <article className={`${className} insight-object`} data-card-id={card.id} key={card.id}>
          <div className="object-heading"><span className="object-eyebrow">AI INSIGHT</span><span className="object-eyebrow">SUMMARY</span></div>
          <h3>Momentum is building.</h3>
          <p>Activity increased steadily through the week, with the strongest results recorded over the weekend. Consider comparing this pattern with the previous month.</p>
        </article>
      );
    }

    if (card.kind === "table") {
      return (
        <article className={`${className} table-object`} data-card-id={card.id} key={card.id}>
          <div className="object-heading"><span className="object-eyebrow">CHANNEL BREAKDOWN</span><span className="object-eyebrow">TABLE · 3 ROWS</span></div>
          <table>
            <thead><tr><th>Channel</th><th>Sessions</th><th>Change</th></tr></thead>
            <tbody>
              <tr><td>Organic</td><td>4,820</td><td>+14.2%</td></tr>
              <tr><td>Direct</td><td>3,140</td><td>+8.8%</td></tr>
              <tr><td>Referral</td><td>1,560</td><td>+5.1%</td></tr>
            </tbody>
          </table>
        </article>
      );
    }

    if (card.kind === "suggestion") {
      return (
        <article className={`${className} suggestion-object`} data-card-id={card.id} key={card.id}>
          <div className="object-heading"><span className="object-eyebrow">SUGGESTED NEXT STEP</span><span className="object-eyebrow">AI ACTION</span></div>
          <p>Explore which source contributed most to the recent increase.</p>
          <span className="object-tag">Tools</span><span className="object-tag">Continue</span>
        </article>
      );
    }

    return (
      <article className={`${className} note-object`} data-card-id={card.id} key={card.id}>
        <div className="object-heading">
          <span className="object-eyebrow">NOTE · EDITABLE</span>
          <button className="note-delete" type="button" aria-label="Delete note" onPointerDown={(event) => event.stopPropagation()} onClick={() => {
            setCards((current) => current.filter((item) => item.id !== card.id));
            setSelectedId(null);
          }}>×</button>
        </div>
        <textarea
          value={card.content ?? ""}
          onChange={(event) => updateNote(card.id, event.target.value)}
          onPointerDown={(event) => event.stopPropagation()}
          aria-label="Edit note"
          spellCheck={false}
        />
      </article>
    );
  };

  return (
    <main className="workspace-canvas">
      <section
        ref={canvasRef}
        className={`canvas-viewport ${tool === "hand" ? "tool-hand" : "tool-select"} ${isPanning ? "is-panning" : ""}`}
        aria-label="Infinite canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      >
        <div className="canvas-grid" style={{ backgroundPosition: `${offset.x}px ${offset.y}px` }} />
        <div className="canvas-title">
          <strong>Untitled canvas</strong><span>· Auto-saved</span>
        </div>

        <div
          className="canvas-world"
          style={{
            transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) scale(${zoom})`,
          }}
        >
          {cards.map((card) => (
            <div
              className="canvas-object-position"
              key={card.id}
              style={{ left: card.x, top: card.y }}
            >
              {renderCard(card)}
            </div>
          ))}
        </div>
      </section>

      <div className="canvas-hint">Drag empty space to pan · Select and drag a card to move · Ctrl + scroll to zoom</div>

      <div className="canvas-toolbar" role="toolbar" aria-label="Canvas tools">
        <button type="button" className={tool === "select" ? "active" : ""} onClick={() => setTool("select")} title="Select tool">↖ <span>Select</span></button>
        <button type="button" className={tool === "hand" ? "active" : ""} onClick={() => setTool("hand")} title="Hand tool">✋ <span>Hand</span></button>
        <button type="button" onClick={addNote} title="Add a note">✎ <span>Note</span></button>
        <span className="toolbar-separator" />
        <button type="button" onClick={() => showToast("More canvas actions are coming soon")} title="More tools">···</button>
      </div>

      <div className="canvas-controls" aria-label="Zoom controls">
        <button type="button" onClick={() => zoomAt(zoom - 0.1)} aria-label="Zoom out">−</button>
        <span className="zoom-label">{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => zoomAt(zoom + 0.1)} aria-label="Zoom in">+</button>
        <span className="control-separator" />
        <button type="button" onClick={fitCanvas}>Fit</button>
      </div>

      {selectedId && (
        <button className="selection-action" type="button" onClick={deleteSelected}>
          Delete selected note
        </button>
      )}

      <div className={`canvas-toast${toast ? " show" : ""}`} role="status">{toast}</div>
    </main>
  );
}


export default function WorkspacePage() {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className={`workspace-shell ${sidebarOpen ? "sidebar-open" : "sidebar-closed"}`}>
      <WorkspaceSidebar
        initialThreads={DEMO_THREADS}
        isOpen={sidebarOpen}
        onToggleOpen={setSidebarOpen}
      />
      <div className="workspace-canvas-area">
        <CanvasWorkspace />
      </div>
    </div>
  );
}
