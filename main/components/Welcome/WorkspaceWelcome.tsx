"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { APP_NAME } from "@/lib/brand";
import { uploadChatFile, type PendingChatFile } from "@/lib/chat-attachments";
import {
  createWorkspaceSession,
  slugifyProjectName,
  type RecentWorkspaceSession,
} from "@/lib/workspace-sessions";
import { AthenaAsciiBackdrop } from "./AthenaAsciiBackdrop";
import { WelcomeComposer } from "./WelcomeComposer";
import { WelcomeSidebar } from "./WelcomeSidebar";

type WorkspaceWelcomeProps = {
  workspaceId?: string;
  userEmail?: string;
  userRole?: "user" | "admin";
  accountActive?: boolean;
};

function updatedLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return date.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  });
}

export function WorkspaceWelcome({
  workspaceId = "default",
  userEmail = "",
  userRole = "user",
  accountActive = true,
}: WorkspaceWelcomeProps) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sessions, setSessions] = useState<RecentWorkspaceSession[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const closeTimer = window.setTimeout(() => {
      if (window.matchMedia("(max-width: 860px)").matches) {
        setSidebarOpen(false);
      }
    }, 0);
    fetch(`/api/threads?workspaceId=${encodeURIComponent(workspaceId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          body: {
            threads?: Array<{
              id: string;
              title: string;
              updatedAt: string;
            }>;
          } | null,
        ) => {
          if (!active || !Array.isArray(body?.threads)) return;
          setSessions(
            body.threads.map((row) => ({
              id: row.id,
              title: row.title || "Percakapan baru",
              project: slugifyProjectName(row.title || "percakapan"),
              updatedAt: updatedLabel(row.updatedAt),
            })),
          );
        },
      )
      .catch(() => {
        // Daftar percakapan bersifat pelengkap; form tetap bisa dipakai.
      });
    return () => {
      active = false;
      window.clearTimeout(closeTimer);
    };
  }, [workspaceId]);

  const openSession = useCallback(
    (session: RecentWorkspaceSession) => {
      router.push(
        `/workspace/${encodeURIComponent(session.id)}/${encodeURIComponent(session.project)}`,
      );
    },
    [router],
  );

  const handleSubmit = useCallback(
    async (prompt: string, files: PendingChatFile[]) => {
      if (submitting || !accountActive) {
        return { ok: false, error: "Akun nonaktif. Pengiriman pesan dimatikan." };
      }
      setSubmitting(true);
      try {
        let backendThreadId: string | undefined;
        try {
          const res = await fetch("/api/threads", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              workspaceId,
              title: prompt.trim().slice(0, 100),
            }),
          });
          if (res.ok) {
            const body = (await res.json()) as { thread?: { id?: string } };
            if (body.thread?.id) {
              backendThreadId = body.thread.id;
            }
          }
        } catch {
          // Fallback: thread backend akan dibuat saat stream pertama.
        }

        const uploaded = [];
        for (const item of files) {
          const result = await uploadChatFile({
            file: item.file,
            jenis: item.jenis,
            workspaceId,
            threadId: backendThreadId,
          });
          if (!result.ok) {
            return { ok: false, error: result.error };
          }
          uploaded.push(result.attachment);
        }

        const session = createWorkspaceSession(
          prompt,
          backendThreadId,
          uploaded.length > 0 ? uploaded : undefined,
        );
        openSession(session);
        return { ok: true };
      } finally {
        setSubmitting(false);
      }
    },
    [accountActive, openSession, submitting, workspaceId],
  );

  return (
    <div className={`athena-welcome ${sidebarOpen ? "" : "sidebar-hidden"}`}>
      <WelcomeSidebar
        open={sidebarOpen}
        sessions={sessions}
        userEmail={userEmail}
        userRole={userRole}
        onToggleOpen={setSidebarOpen}
        onNewChat={() => document.getElementById("welcome-prompt")?.focus()}
        onSelectSession={openSession}
      />

      <main className="athena-welcome-main">
        <AthenaAsciiBackdrop />

        <section className="athena-welcome-hero" aria-label="Mulai percakapan">
          <h1>
            Mulai percakapan baru bersama <span>{APP_NAME}</span>
          </h1>

          <p className="athena-welcome-sub">
            Tulis pertanyaan atau lampirkan file CSV/XLSX. {APP_NAME} akan menyusun
            data, temuan, dan kanvas yang bisa kamu operasikan.
          </p>

          {!accountActive && (
            <div
              role="alert"
              className="mx-auto mb-4 w-full max-w-xl rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
            >
              Akun nonaktif. Hubungi admin untuk mengaktifkan kembali.
            </div>
          )}

          <WelcomeComposer
            onSubmit={handleSubmit}
            disabled={submitting || !accountActive}
          />

          <p className="athena-welcome-note">
            Angka dihitung dari data yang kamu unggah, bukan karangan AI.
          </p>
        </section>
      </main>
    </div>
  );
}
