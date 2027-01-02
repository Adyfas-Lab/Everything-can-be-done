import { apiErrorToResponse } from "@/lib/api-error";
import { requireUser } from "@/lib/auth/server";
import { resolveAccountContext } from "@/lib/db/services/account";
import { getUsageSummary } from "@/lib/db/repositories/usage";
import { buildUsageResponsePayload } from "@/lib/quota";

export async function GET() {
  try {
    const user = await requireUser();
    const context = await resolveAccountContext(user);
    const usage = await getUsageSummary(user.id);

    const payload = buildUsageResponsePayload({
      profile: {
        id: context.profile.id,
        email: context.profile.email,
        role: context.profile.role,
      },
      workspaceId: context.workspaceId,
      limits: {
        daily_tokens: context.limits.dailyTokens,
        monthly_tokens: context.limits.monthlyTokens,
        daily_runs: context.limits.dailyRuns,
        max_output_tokens: context.limits.maxOutputTokens,
        unlimited: context.limits.unlimited,
        is_active: context.limits.isActive,
      },
      usage,
    });

    return Response.json(payload);
  } catch (err) {
    return apiErrorToResponse(err);
  }
}
