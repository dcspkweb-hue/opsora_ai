
import { route } from "@/server/http";
import {
    updateCourse,
    updateCourseInput,
} from "@/modules/academy/service";

/** PATCH /api/v1/courses/:id — update or archive a course. */
export const PATCH = route(
    async ({ req, params, session }) => {
        const { id } = params;
        const body = updateCourseInput.parse(await req.json());

        return updateCourse(session, id, body);
    },
    { minRole: "ADMIN" },
);
