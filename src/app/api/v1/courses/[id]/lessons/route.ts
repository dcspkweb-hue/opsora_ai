import { route } from "@/server/http";
import {
    createCourseLesson,
    createLessonInput,
} from "@/modules/academy/service";

export const POST = route(
    async ({ req, params, session }) => {
        const body = createLessonInput.parse(await req.json());

        return createCourseLesson(session, params.id, body);
    },
    { minRole: "ADMIN" },
);