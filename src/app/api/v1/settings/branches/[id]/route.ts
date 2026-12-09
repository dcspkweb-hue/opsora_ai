
import { route } from "@/server/http";
import {
    updateBranch,
    updateBranchInput,
} from "@/modules/settings/branches";

/** PATCH /api/v1/settings/branches/:id — update a company branch */
export const PATCH = route(
    async ({ req, params, session }) => {
        const { id } = params;
        const body = updateBranchInput.parse(await req.json());

        return updateBranch(session.companyId, id, body);
    },
    { minRole: "ADMIN" },
);
