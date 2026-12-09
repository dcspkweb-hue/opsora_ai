
import { route } from "@/server/http";
import {
    companyProfileInput,
    getCompanyProfile,
    updateCompanyProfile,
} from "@/modules/settings/service";

export const GET = route(async ({ session }) =>
    getCompanyProfile(session.companyId),
);

export const PATCH = route(
    async ({ req, session }) => {
        const input = companyProfileInput.parse(await req.json());

        return updateCompanyProfile(session.companyId, input);
    },
    { minRole: "ADMIN" },
);
