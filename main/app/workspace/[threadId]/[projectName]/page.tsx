import { Suspense } from "react";
import Link from "next/link";
import "../../workspace.css";
import { AppShell } from "@/components/system/AppShell";
import { WorkspaceLoadingSkeleton } from "@/components/system/WorkspaceLoadingSkeleton";
import { getSessionUser } from "@/lib/auth/server";
import { resolveAccountContext } from "@/lib/db/services/account";

type WorkspaceCanvasParams = {
  threadId: string;
  projectName: string;
};

async function WorkspaceCanvasContent({
  params,
}: {
  params: Promise<WorkspaceCanvasParams>;
}) {
  const { threadId, projectName } = await params;
  const user = await getSessionUser();
  if (!user) {
    const nextPath = `/workspace/${encodeURIComponent(threadId)}/${encodeURIComponent(projectName)}`;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-paper px-4 text-center">
        <p className="text-sm text-ink-secondary">
          Sesi tidak ditemukan. Silakan masuk untuk melanjutkan.
        </p>
        <Link
          href={`/auth/login?next=${encodeURIComponent(nextPath)}`}
          className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Masuk
        </Link>
      </div>
    );
  }

  const context = await resolveAccountContext(user);
  return (
    <AppShell
      workspaceId={context.workspaceId}
      threadId={threadId}
      projectName={projectName}
      userEmail={context.profile.email}
      userRole={context.profile.role === "admin" ? "admin" : "user"}
      accountActive={context.limits.isActive}
    />
  );
}

export default function WorkspaceCanvasPage({
  params,
}: {
  params: Promise<WorkspaceCanvasParams>;
}) {
  return (
    <Suspense
      fallback={<WorkspaceLoadingSkeleton variant="canvas" />}
    >
      <WorkspaceCanvasContent params={params} />
    </Suspense>
  );
}
