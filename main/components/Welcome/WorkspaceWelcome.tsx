"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { APP_NAME } from "@/lib/brand";
import {
  createWorkspaceSession,
  listRecentSessions,
  type RecentWorkspaceSession,
} from "@/lib/workspace-sessions";
import { AthenaAsciiBackdrop } from "./AthenaAsciiBackdrop";
import { WelcomeComposer } from "./WelcomeComposer";
import { WelcomeSidebar } from "./WelcomeSidebar";

export function WorkspaceWelcome() {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sessions, setSessions] = useState<RecentWorkspaceSession[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSessions(listRecentSessions());
      if (window.matchMedia("(max-width: 860px)").matches) {
        setSidebarOpen(false);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const openSession = useCallback(
    (session: RecentWorkspaceSession) => {
      router.push(
        `/workspace/${encodeURIComponent(session.id)}/${encodeURIComponent(session.project)}`,
      );
    },
    [router],
  );

  const handleSubmit = useCallback(
    (prompt: string) => {
      if (submitting) return;
      setSubmitting(true);
      const session = createWorkspaceSession(prompt);
      openSession(session);
    },
    [openSession, submitting],
  );

  return (
    <div
      className={`athena-welcome ${sidebarOpen ? "" : "sidebar-hidden"}`}
    >
      <WelcomeSidebar
        open={sidebarOpen}
        sessions={sessions}
        onToggleOpen={setSidebarOpen}
        onNewChat={() => document.getElementById("welcome-prompt")?.focus()}
        onSelectSession={openSession}
      />

      <main className="athena-welcome-main">
        <AthenaAsciiBackdrop />

        <section className="athena-welcome-hero" aria-label="Mulai percakapan">
          <span className="athena-welcome-eyebrow">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Ruang kerja analisis bisnis
          </span>

          <h1>
            Mulai percakapan baru bersama <span>{APP_NAME}</span>
          </h1>

          <p className="athena-welcome-sub">
            Tulis pertanyaan atau minta analisis. {APP_NAME} akan menyusun
            data, temuan, dan kanvas yang bisa kamu operasikan.
          </p>

          <WelcomeComposer onSubmit={handleSubmit} disabled={submitting} />

          <p className="athena-welcome-note">
            Angka dihitung dari data yang kamu unggah, bukan karangan AI.
          </p>
        </section>
      </main>
    </div>
  );
}
