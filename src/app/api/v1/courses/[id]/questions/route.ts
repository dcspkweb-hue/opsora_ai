import { route } from "@/server/http";
import {
    createCourseQuizQuestion,
    createQuizQuestionInput,
} from "@/modules/academy/service";

export const POST = route(
    async ({ req, params, session }) => {
        const body = createQuizQuestionInput.parse(await req.json());

        return createCourseQuizQuestion(session, params.id, body);
    },
    { minRole: "ADMIN" },
);