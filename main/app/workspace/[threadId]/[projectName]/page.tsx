import { Suspense } from "react";
import { redirect } from "next/navigation";
import "../../workspace.css";
import { AppShell } from "@/components/system/AppShell";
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
    redirect(`/auth/login?next=${encodeURIComponent(nextPath)}`);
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
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-paper text-sm text-ink-secondary">
          Memuat kanvas...
        </div>
      }
    >
      <WorkspaceCanvasContent params={params} />
    </Suspense>
  );
}
