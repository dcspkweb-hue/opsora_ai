
import { route } from "@/server/http";
import { markPostRead } from "@/modules/connect/service";

export const POST = route<{ id: string }>(
    async ({ session, params }) =>
        markPostRead(session, params.id),
);
