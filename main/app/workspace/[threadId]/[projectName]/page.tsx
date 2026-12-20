import { Suspense } from "react";
import "../../workspace.css";
import { AppShell } from "@/components/system/AppShell";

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
  return (
    <AppShell
      workspaceId="default"
      threadId={threadId}
      projectName={projectName}
    />
  );
}

export default function WorkspaceCanvasPage({
  params,
}: {
  params: Promise<WorkspaceCanvasParams>;
}) {
  return (
    <Suspense fallback={null}>
      <WorkspaceCanvasContent params={params} />
    </Suspense>
  );
}
