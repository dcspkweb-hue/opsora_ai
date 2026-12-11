import { route } from "@/server/http";
import {
    decideLeaveRequest,
    leaveDecisionInput,
} from "@/modules/people/leave-service";

export const PATCH = route<{ id: string }>(
    async ({ req, session, params }) => {
        const input = leaveDecisionInput.parse(await req.json());

        return decideLeaveRequest(
            session.companyId,
            session.userId,
            session.role,
            params.id,
            input.status,
        );
    },
    { minRole: "MANAGER" },
);