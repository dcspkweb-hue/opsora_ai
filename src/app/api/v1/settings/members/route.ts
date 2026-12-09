
import { route } from "@/server/http";
import { listCompanyMembers } from "@/modules/settings/members";

export const GET = route(
    async ({ session }) => listCompanyMembers(session.companyId),
    { minRole: "ADMIN" },
);
