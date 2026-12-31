import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import "./welcome.css";
import "./welcome-ascii.css";
import { WorkspaceWelcome } from "@/components/Welcome/WorkspaceWelcome";
import { WorkspaceLoadingSkeleton } from "@/components/system/WorkspaceLoadingSkeleton";
import { buildPathWithSearch } from "@/lib/auth/safe-next";
import { getSessionUser } from "@/lib/auth/server";
import { resolveAccountContext } from "@/lib/db/services/account";

type WorkspaceSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

async function WorkspaceWelcomeContent({
  searchParams,
}: {
  searchParams: WorkspaceSearchParams;
}) {
  await io();
  const params = await searchParams;
  const user = await getSessionUser();
  if (!user) {
    const nextPath = buildPathWithSearch("/workspace", params);
    redirect(`/auth/login?next=${encodeURIComponent(nextPath)}`);
  }
  const context = await resolveAccountContext(user);
  const rawPrompt = Array.isArray(params.prompt)
    ? params.prompt[0]
    : params.prompt;
  const initialPrompt = rawPrompt?.trim().slice(0, 1000) ?? "";

  return (
    <WorkspaceWelcome
      workspaceId={context.workspaceId}
      userEmail={context.profile.email}
      userRole={context.profile.role === "admin" ? "admin" : "user"}
      accountActive={context.limits.isActive}
      initialPrompt={initialPrompt}
    />
  );
}

export default function WorkspacePage({
  searchParams,
}: {
  searchParams: WorkspaceSearchParams;
}) {
  return (
    <Suspense
      fallback={<WorkspaceLoadingSkeleton variant="welcome" />}
    >
      <WorkspaceWelcomeContent searchParams={searchParams} />
    </Suspense>
  );
}
