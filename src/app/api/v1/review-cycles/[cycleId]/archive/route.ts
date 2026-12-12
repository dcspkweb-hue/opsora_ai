import { archiveReviewCycle } from "@/modules/pulse/cycles";
import { route } from "@/server/http";

type RouteParams = {
    cycleId: string;
};

/** POST /api/v1/review-cycles/:cycleId/archive */
export const POST = route<RouteParams>(async ({ params, session }) => {
    return archiveReviewCycle(session, params.cycleId);
});