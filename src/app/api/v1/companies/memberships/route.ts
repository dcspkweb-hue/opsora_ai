
import { route } from "@/server/http";
import { listUserCompanies } from "@/modules/settings/company-switch";

export const GET = route(async ({ session }) => {
    return listUserCompanies(
        session.userId,
        session.membershipId,
    );
});
