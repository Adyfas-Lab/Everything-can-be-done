import { retryDbRead } from "@/lib/db/retry-read";
import { eq } from "drizzle-orm";
import { AppApiError } from "@/lib/api-error";
import { getDb } from "@/lib/db/client";
import {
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

    return {
      profile,
      limits,
      workspaceId: workspace.id,
    };
  });
}

export async function readAccountContext(
  userId: string,
): Promise<AccountContext | undefined> {
  const db = getDb();

  // Keep provisioning outside the retry boundary. A timed-out write may have committed.
  return retryDbRead(async () => {
    const [row] = await db
      .select({
        profile: profiles,
        limits: userLimits,
        workspaceId: workspaces.id,
      })
      .from(profiles)
      .innerJoin(userLimits, eq(userLimits.userId, profiles.id))
      .innerJoin(workspaces, eq(workspaces.ownerId, profiles.id))
      .where(eq(profiles.id, userId))
      .limit(1);
    return row;
  });
}

export async function resolveAccountContext(
  user: { id: string; email: string },
  requestedWorkspaceId?: string,
): Promise<AccountContext> {
  let context = await readAccountContext(user.id);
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
