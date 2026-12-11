import { route } from "@/server/http";
import { listLeaveRequests } from "@/modules/people/leave-service";

export const GET = route(async ({ session }) =>
    listLeaveRequests(
        session.companyId,
        session.role,
        session.userId,
        session.employeeId ?? undefined,
    ),
);