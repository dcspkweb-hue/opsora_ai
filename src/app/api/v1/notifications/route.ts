import { route } from "@/server/http";
import { getNotifications } from "@/modules/notifications/service";

/** GET /api/v1/notifications: the signed-in user's notifications, scoped by role. */
export const GET = route(async ({ session }) => ({ notifications: await getNotifications(session) }));
