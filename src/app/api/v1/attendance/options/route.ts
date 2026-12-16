import { route } from "@/server/http";
import { listConnectionOptions } from "@/modules/attendance/service";

/** GET /api/v1/attendance/options — supported connection types and cloud connectors (admin+) */
export const GET = route(async () => listConnectionOptions(), { minRole: "ADMIN" });
