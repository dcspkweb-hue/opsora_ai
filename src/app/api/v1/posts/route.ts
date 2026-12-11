
import { route } from "@/server/http";
import {
    createPost,
    createPostInput,
    listPosts,
} from "@/modules/connect/service";

export const GET = route(async ({ session }) => listPosts(session));

export const POST = route(
    async ({ req, session }) => {
        const input = createPostInput.parse(await req.json());
        return createPost(session, input);
    },
    { minRole: "MANAGER" },
);
