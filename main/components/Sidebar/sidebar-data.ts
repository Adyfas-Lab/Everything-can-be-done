import type { SidebarThread } from "@/lib/type/sidebar-types";

export const DEMO_THREADS: SidebarThread[] = [
  {
    id: "thread-demo-1",
    title: "Contoh percakapan",
    updatedAt: "10:42",
    dateLabel: "Hari ini · 10:42",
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
        content: "Halo, ini contoh balasan untuk pratinjau sidebar.",
        timestamp: "10:42",
      },
    ],
  },
  {
    id: "thread-demo-2",
    title: "Ide fitur baru",
    updatedAt: "Kemarin",
    dateLabel: "Kemarin · 16:20",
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
        content: "Siap, ini contoh percakapan kedua di sidebar.",
        timestamp: "16:20",
      },
    ],
  },
];

export const DEFAULT_THREADS: SidebarThread[] = [
  {
    id: "thread-default",
    title: "Percakapan baru",
    updatedAt: "09:00",
    dateLabel: "Hari ini · 09:00",
    messages: [
      {
        id: "msg-default",
        role: "assistant",
        content: "Halo, tulis pesan di bawah untuk memulai percakapan.",
        timestamp: "09:00",
      },
    ],
  },
];

export function formatTimeNow(): string {
  return new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
