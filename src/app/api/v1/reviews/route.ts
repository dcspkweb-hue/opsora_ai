import { route } from "@/server/http";
import { listReviews } from "@/modules/pulse/service";

/** Opsora Pulse — GET /api/v1/reviews (manager+) */
export const GET = route(async ({ session }) => listReviews(session.companyId), { minRole: "MANAGER" });
