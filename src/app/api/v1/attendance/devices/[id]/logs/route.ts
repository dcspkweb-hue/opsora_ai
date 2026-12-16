import { route } from "@/server/http";
import { listDeviceLogs } from "@/modules/attendance/service";

/** GET /api/v1/attendance/devices/:id/logs?limit=100 — recent raw punches and how each was processed (admin+) */
export const GET = route<{ id: string }>(
  async ({ req, params, session }) => {
    const limit = Number(new URL(req.url).searchParams.get("limit") ?? "100");
    return listDeviceLogs(session, params.id, limit);
  },
  { minRole: "ADMIN" },
);
