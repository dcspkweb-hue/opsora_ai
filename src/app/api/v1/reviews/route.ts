
import {
    createReview,
    createReviewInput,
    listReviewRecipients,
    listReviews,
} from "@/modules/pulse/service";
import { route } from "@/server/http";

/** GET /api/v1/reviews — role-scoped feedback. */
export const GET = route(async ({ req, session }) => {
    const cycleId = new URL(req.url).searchParams.get("cycleId")?.trim() || undefined;

    return listReviews(session, cycleId);
});
/** POST /api/v1/reviews — submit peer, recognition or manager feedback. */
export const POST = route(async ({ req, session }) => {
    const input = createReviewInput.parse(await req.json());
    return createReview(session, input);
});

/** GET /api/v1/reviews/recipients — eligible feedback recipients. */
export const recipientsGET = route(async ({ session }) =>
    listReviewRecipients(session)
);
