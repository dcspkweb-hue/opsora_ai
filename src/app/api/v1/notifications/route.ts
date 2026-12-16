import { ApiError, route } from "@/server/http";
import { listNotificationsQuery } from "@/modules/notifications/core";
import { cursorBelongsToUser, listNotifications } from "@/modules/notifications/service";

const NO_STORE = { "Cache-Control": "no-store" };

/** GET /api/v1/notifications?cursor=&limit= : the signed-in user's notifications in the active company. */
export const GET = route(async ({ req, session }) => {
  const url = new URL(req.url);
  const query = listNotificationsQuery.parse({
    cursor: url.searchParams.get("cursor") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
  });
  if (query.cursor && !(await cursorBelongsToUser(session, query.cursor))) {
    throw new ApiError(400, "Invalid cursor");
  }
  return Response.json(await listNotifications(session, query), { headers: NO_STORE });
});
