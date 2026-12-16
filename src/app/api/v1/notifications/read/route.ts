import { route } from "@/server/http";
import { markReadInput } from "@/modules/notifications/core";
import { markNotificationsRead } from "@/modules/notifications/service";

/** POST /api/v1/notifications/read  { ids: string[] } | { all: true } */
export const POST = route(async ({ req, session }) => {
  const input = markReadInput.parse(await req.json());
  return Response.json(await markNotificationsRead(session, input), { headers: { "Cache-Control": "no-store" } });
});
