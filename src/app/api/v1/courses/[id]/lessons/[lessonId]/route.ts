import { route } from "@/server/http";
import {
    updateCourseLesson,
    updateLessonInput,
} from "@/modules/academy/service";

export const PATCH = route(
    async ({ req, params, session }) => {
        const body = updateLessonInput.parse(await req.json());

        return updateCourseLesson(
            session,
            params.id,
            params.lessonId,
            body,
        );
    },
    { minRole: "ADMIN" },
);