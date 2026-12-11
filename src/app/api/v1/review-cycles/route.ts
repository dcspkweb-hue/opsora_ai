
import {
    createReviewCycle,
    createReviewCycleInput,
    listReviewCycles,
} from "@/modules/pulse/cycles";
import { route } from "@/server/http";

/** GET /api/v1/review-cycles — list company review cycles. */
export const GET = route(async ({ session }) =>
    listReviewCycles(session)
);

/** POST /api/v1/review-cycles — create a review cycle. */
export const POST = route(async ({ req, session }) => {
    const input = createReviewCycleInput.parse(await req.json());
    return createReviewCycle(session, input);
});
