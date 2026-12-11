import { route } from "@/server/http";
import {
    completeCourseLesson,
    completeLessonInput,
} from "@/modules/academy/service";

export const POST = route(async ({ req, params, session }) => {
    const { id } = params;
    const body = completeLessonInput.parse(await req.json());

    return completeCourseLesson(session, id, body);
});