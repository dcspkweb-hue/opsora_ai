import { route } from "@/server/http";
import {
    createCommentInput,
    createPostComment,
} from "@/modules/connect/service";

export const POST = route<{ id: string }>(
    async ({ req, session, params }) => {
        const input = createCommentInput.parse(await req.json());
        return createPostComment(session, params.id, input);
    },
);