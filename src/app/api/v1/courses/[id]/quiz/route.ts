import { route } from "@/server/http";
import {
    submitCourseQuiz,
    submitQuizInput,
} from "@/modules/academy/service";

export const POST = route(async ({ req, params, session }) => {
    const { id } = params;
    const body = submitQuizInput.parse(await req.json());

    return submitCourseQuiz(session, id, body);
});