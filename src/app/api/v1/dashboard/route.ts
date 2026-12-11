import { route } from "@/server/http";
import { getDashboard } from "@/modules/insights/service";

export const GET = route(
    async ({ session }) => getDashboard(session),
    { minRole: "MANAGER" },
);