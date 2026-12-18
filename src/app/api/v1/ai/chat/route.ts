import { askOra, chatInput } from "@/modules/ai/service";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { ApiError, route } from "@/server/http";

/**
 * Ora copilot — POST /api/v1/ai/chat { message, since? }
 * Open to every role: what Ora can see and do is decided per role inside the agent's tools.
 */
export const POST = route(async ({ req, session }) => {
  const { message, since } = chatInput.parse(await req.json());

  // Free models have tight quotas: keep one person from using them all up.
  const limit = await checkRateLimit(`ora:chat:${session.companyId}:${session.userId}`, 20, 10 * 60_000);
  if (!limit.allowed) {
    throw new ApiError(429, `Ora needs a short break. Please try again in ${Math.max(1, Math.ceil(limit.retryAfterSeconds / 60))} minute(s).`);
  }

  return askOra(session, message, since);
});
