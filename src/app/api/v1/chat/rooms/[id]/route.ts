import { ApiError, route } from "@/server/http";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { roomMessages, sendInput, sendMessage, updateGroup, updateGroupInput } from "@/modules/chat/service";

/** GET: messages (?after=ISO for only newer ones). POST: send. PATCH: change or leave a group. */
export const GET = route<{ id: string }>(async ({ req, session, params }) =>
  roomMessages(session, params.id, new URL(req.url).searchParams.get("after")),
);

export const POST = route<{ id: string }>(async ({ req, session, params }) => {
  const limit = await checkRateLimit(`chat:send:${session.companyId}:${session.userId}`, 60, 60_000);
  if (!limit.allowed) throw new ApiError(429, "You're sending messages too fast");
  return sendMessage(session, params.id, sendInput.parse(await req.json()));
});

export const PATCH = route<{ id: string }>(async ({ req, session, params }) =>
  updateGroup(session, params.id, updateGroupInput.parse(await req.json())),
);
