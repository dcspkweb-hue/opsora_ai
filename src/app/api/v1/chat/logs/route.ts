import { route } from "@/server/http";
import { listAllRooms } from "@/modules/chat/service";

/** GET: every conversation in the company. Owner only (checked again in the service). */
export const GET = route(async ({ session }) => listAllRooms(session), { minRole: "OWNER" });
