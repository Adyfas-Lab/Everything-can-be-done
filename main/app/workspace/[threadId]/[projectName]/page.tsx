import { Suspense } from "react";
import { redirect } from "next/navigation";
import "../../workspace.css";
import { AppShell } from "@/components/system/AppShell";
import { WorkspaceLoadingSkeleton } from "@/components/system/WorkspaceLoadingSkeleton";
import { buildPathWithSearch } from "@/lib/auth/safe-next";
import { getSessionUser } from "@/lib/auth/server";
import { resolveAccountContext } from "@/lib/db/services/account";

type WorkspaceCanvasParams = {
  threadId: string;
  projectName: string;
};

type WorkspaceCanvasSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

async function WorkspaceCanvasContent({
  params,
  searchParams,
}: {
  params: Promise<WorkspaceCanvasParams>;
  searchParams: WorkspaceCanvasSearchParams;
}) {
  const [{ threadId, projectName }, query] = await Promise.all([
    params,
    searchParams,
  ]);
  const user = await getSessionUser();
  if (!user) {
    const nextPath = buildPathWithSearch(
      `/workspace/${encodeURIComponent(threadId)}/${encodeURIComponent(projectName)}`,
      query,
    );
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
  searchParams,
}: {
  params: Promise<WorkspaceCanvasParams>;
  searchParams: WorkspaceCanvasSearchParams;
}) {
  return (
    <Suspense
      fallback={<WorkspaceLoadingSkeleton variant="canvas" />}
    >
      <WorkspaceCanvasContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
