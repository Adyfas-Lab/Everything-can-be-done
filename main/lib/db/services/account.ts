import { eq } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import { getDb } from "@/lib/db/client";
import {
  canvases,
  feeRules,
  profiles,
  userLimits,
  workspaces,
  type Profile,
  type UserLimit,
} from "@/lib/db/schema";

export type AccountContext = {
  profile: Profile;
  limits: UserLimit;
  workspaceId: string;
};

export async function provisionAccount(params: {
  userId: string;
  email: string;
  role?: "user" | "admin";
  forceRole?: boolean;
}): Promise<AccountContext> {
  const db = getDb();
  const desiredRole = params.role ?? "user";

  return db.transaction(async (tx) => {
    const profileValues = {
      id: params.userId,
      email: params.email,
      role: desiredRole,
    };

    const [profile] = params.forceRole
      ? await tx
          .insert(profiles)
          .values(profileValues)
          .onConflictDoUpdate({
            target: profiles.id,
            set: {
              email: params.email,
              role: desiredRole,
              updatedAt: new Date(),
            },
          })
          .returning()
      : await tx
          .insert(profiles)
          .values(profileValues)
          .onConflictDoUpdate({
            target: profiles.id,
            set: {
              email: params.email,
              updatedAt: new Date(),
            },
          })
          .returning();

    await tx
      .insert(userLimits)
      .values({ userId: params.userId })
      .onConflictDoNothing({ target: userLimits.userId });

    const [limits] = await tx
      .select()
      .from(userLimits)
      .where(eq(userLimits.userId, params.userId))
      .limit(1);

    await tx
      .insert(workspaces)
      .values({ ownerId: params.userId, name: "Workspace Saya" })
      .onConflictDoNothing({ target: workspaces.ownerId });

    const [workspace] = await tx
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.ownerId, params.userId))
      .limit(1);

    if (!workspace || !limits || !profile) {
      throw new AppApiError(
        "INTERNAL_ERROR",
        "Gagal menyiapkan akun dan workspace default.",
        500,
      );
    }

    await tx
      .insert(feeRules)
      .values({ workspaceId: workspace.id })
      .onConflictDoNothing({ target: feeRules.workspaceId });

    await tx
      .insert(canvases)
      .values({
        workspaceId: workspace.id,
        name: "Utama",
        templateId: "ringkasan_eksekutif",
      })
      .onConflictDoNothing({ target: canvases.workspaceId });

    return {
      profile,
      limits,
      workspaceId: workspace.id,
    };
  });
}

export async function resolveAccountContext(
  user: { id: string; email: string },
  requestedWorkspaceId?: string,
): Promise<AccountContext> {
  const db = getDb();

  const readContext = async (): Promise<AccountContext | null> => {
    const [profile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, user.id))
      .limit(1);
    const [limits] = await db
      .select()
      .from(userLimits)
      .where(eq(userLimits.userId, user.id))
      .limit(1);
    const [workspace] = await db
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.ownerId, user.id))
      .limit(1);

    if (!profile || !limits || !workspace) {
      return null;
    }
    return { profile, limits, workspaceId: workspace.id };
  };

  let context = await readContext();
  if (!context) {
    context = await provisionAccount({ userId: user.id, email: user.email });
  }

  if (requestedWorkspaceId && requestedWorkspaceId !== context.workspaceId) {
    throw new AppApiError(
      "WORKSPACE_NOT_FOUND",
      "Workspace tidak ditemukan.",
      404,
    );
  }

  return context;
}
