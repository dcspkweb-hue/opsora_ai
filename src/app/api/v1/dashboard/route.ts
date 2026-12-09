import { route } from "@/server/http";
import { getDashboard } from "@/modules/insights/service";

/** Opsora Insights — GET /api/v1/dashboard (manager+) */
export const GET = route(async ({ session }) => getDashboard(session.company), { minRole: "MANAGER" });
