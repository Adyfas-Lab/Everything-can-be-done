import { Suspense } from "react";
import Link from "next/link";
import "./welcome.css";
import "./welcome-ascii.css";
import { WorkspaceWelcome } from "@/components/Welcome/WorkspaceWelcome";
import { WorkspaceLoadingSkeleton } from "@/components/system/WorkspaceLoadingSkeleton";
import { getSessionUser } from "@/lib/auth/server";
import { resolveAccountContext } from "@/lib/db/services/account";

async function WorkspaceWelcomeContent() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-paper px-4 text-center">
        <p className="text-sm text-ink-secondary">
          Sesi tidak ditemukan. Silakan masuk untuk melanjutkan.
        </p>
        <Link
          href="/auth/login?next=/workspace"
          className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
        >
          Masuk
        </Link>
      </div>
    );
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
      fallback={<WorkspaceLoadingSkeleton variant="welcome" />}
    >
      <WorkspaceWelcomeContent />
    </Suspense>
  );
}
