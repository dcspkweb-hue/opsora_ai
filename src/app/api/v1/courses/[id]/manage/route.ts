import { route } from "@/server/http";
import { getManageCourse } from "@/modules/academy/service";

/** GET /api/v1/courses/:id/manage — admin course editor data. */
export const GET = route(
    async ({ params, session }) => {
        return getManageCourse(session, params.id);
    },
    { minRole: "ADMIN" },
);