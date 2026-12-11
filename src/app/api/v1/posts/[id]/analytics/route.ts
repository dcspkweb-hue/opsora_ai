import { route } from "@/server/http";
import { getPostAnalytics } from "@/modules/connect/service";

export const GET = route<{ id: string }>(
    async ({ session, params }) =>
        getPostAnalytics(session, params.id),
    { minRole: "MANAGER" },
);