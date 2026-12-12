import { closeReviewCycle } from "@/modules/pulse/cycles";
import { route } from "@/server/http";

type RouteParams = {
    cycleId: string;
};

/** POST /api/v1/review-cycles/:cycleId/close */
export const POST = route<RouteParams>(async ({ params, session }) => {
    return closeReviewCycle(session, params.cycleId);
});