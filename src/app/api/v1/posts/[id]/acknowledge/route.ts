
import { route } from "@/server/http";
import { acknowledgePost } from "@/modules/connect/service";

export const POST = route<{ id: string }>(
    async ({ session, params }) =>
        acknowledgePost(session, params.id),
);
