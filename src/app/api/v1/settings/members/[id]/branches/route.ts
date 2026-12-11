
import { route } from "@/server/http";
import {
    getManagerBranchAssignments,
    managerBranchAssignmentsInput,
    replaceManagerBranchAssignments,
} from "@/modules/settings/members";

export const GET = route<{ id: string }>(
    async ({ session, params }) =>
        getManagerBranchAssignments(session.companyId, params.id),
    { minRole: "ADMIN" },
);

export const PUT = route<{ id: string }>(
    async ({ req, session, params }) => {
        const input = managerBranchAssignmentsInput.parse(
            await req.json(),
        );

        return replaceManagerBranchAssignments(
            session.companyId,
            session.userId,
            params.id,
            input,
        );
    },
    { minRole: "ADMIN" },
);
