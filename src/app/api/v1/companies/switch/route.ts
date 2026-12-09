
import { route } from "@/server/http";
import {
    switchActiveCompany,
    switchCompanyInput,
} from "@/modules/settings/company-switch";

export const POST = route(async ({ req, session }) => {
    const body = switchCompanyInput.parse(await req.json());

    return switchActiveCompany(
        session,
        body.membershipId,
    );
});
