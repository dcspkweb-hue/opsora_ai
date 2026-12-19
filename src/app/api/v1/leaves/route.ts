import { route } from "@/server/http";
import {
    createLeaveRequest,
    leaveCreateInput,
    listLeaveRequests,
} from "@/modules/people/leave-service";

export const GET = route(async ({ session }) =>
    listLeaveRequests(
        session.companyId,
        session.role,
        session.userId,
        session.employeeId ?? undefined,
    ),
);

export const POST = route(async ({ req, session }) => {
    const input = leaveCreateInput.parse(await req.json());
    return createLeaveRequest(
        session.companyId,
        session.employeeId ?? undefined,
        input,
    );
});