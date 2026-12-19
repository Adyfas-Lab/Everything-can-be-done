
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

// Pertahankan seluruh isi fungsi CanvasWorkspace
// dari kode canvas milikmu, mulai dari:
// function CanvasWorkspace() {
// sampai penutup fungsi tersebut.

function CanvasWorkspace() {
  // MASUKKAN ISI CanvasWorkspace LAMA DI SINI
  // Jangan hapus fungsi-fungsi canvas yang sudah kamu miliki.
  return <main className="workspace-canvas" />;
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
