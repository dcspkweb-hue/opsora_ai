import { ApiError, route } from "@/server/http";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { listRooms, openRoom, openRoomInput } from "@/modules/chat/service";

/** GET: the user's conversations. POST: open a direct chat or start a group. */
export const GET = route(async ({ session }) => listRooms(session));

export const POST = route(async ({ req, session }) => {
  const limit = await checkRateLimit(`chat:open:${session.companyId}:${session.userId}`, 30, 10 * 60_000);
  if (!limit.allowed) throw new ApiError(429, "Too many new chats, please wait a moment");
  return openRoom(session, openRoomInput.parse(await req.json()));
});
