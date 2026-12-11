import { listReviewRecipients } from "@/modules/pulse/service";
import { route } from "@/server/http";

/** GET /api/v1/reviews/recipients — eligible feedback recipients. */
export const GET = route(async ({ session }) =>
    listReviewRecipients(session)
);