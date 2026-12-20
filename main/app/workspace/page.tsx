import { Suspense } from "react";
import { redirect } from "next/navigation";
import "./welcome.css";
import "./welcome-ascii.css";
import { WorkspaceWelcome } from "@/components/Welcome/WorkspaceWelcome";
import { getSessionUser } from "@/lib/auth/server";
import { resolveAccountContext } from "@/lib/db/services/account";

async function WorkspaceWelcomeContent() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/auth/login?next=/workspace");
  }
  const context = await resolveAccountContext(user);
  return (
    <WorkspaceWelcome
      workspaceId={context.workspaceId}
      userEmail={context.profile.email}
      userRole={context.profile.role === "admin" ? "admin" : "user"}
      accountActive={context.limits.isActive}
    />
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-paper text-sm text-ink-secondary">
          Memuat ruang kerja...
        </div>
      }
    >
      <WorkspaceWelcomeContent />
    </Suspense>
  );
}
