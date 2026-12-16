import { route } from "@/server/http";
import { NO_STORE } from "@/modules/attendance/device-http";
import { rotateDeviceKey } from "@/modules/attendance/service";

/** POST /api/v1/attendance/devices/:id/rotate-key — new API key, old one stops working (admin+) */
export const POST = route<{ id: string }>(
  async ({ params, session }) => Response.json(await rotateDeviceKey(session, params.id), { headers: NO_STORE }),
  { minRole: "ADMIN" },
);
