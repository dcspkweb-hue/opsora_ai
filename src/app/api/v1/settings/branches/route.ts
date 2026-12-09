
import { route } from "@/server/http";
import {
    branchInput,
    createBranch,
    listBranches,
} from "@/modules/settings/branches";

export const GET = route(
    async ({ session }) => listBranches(session.companyId),
    // { minRole: "ADMIN" },
);

export const POST = route(
    async ({ req, session }) => {
        const input = branchInput.parse(await req.json());

        return createBranch(session.companyId, input);
    },
    { minRole: "ADMIN" },
);
