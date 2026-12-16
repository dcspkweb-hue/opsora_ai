import { route } from "@/server/http";
import { syncCloudDevice } from "@/modules/attendance/service";

/** POST /api/v1/attendance/devices/:id/sync — pull new punches for a CLOUD device now (admin+) */
export const POST = route<{ id: string }>(
  async ({ params, session }) => syncCloudDevice(session, params.id),
  { minRole: "ADMIN" },
);
