
import { route } from "@/server/http";
import { listLeaveRequests } from "@/modules/people/leave-service";

/** GET /api/v1/leaves — requests for the active organization. */
export const GET = route(async ({ session }) => {
    // Employees can only see their own leave requests.
    if (session.role === "EMPLOYEE") {
        if (!session.employeeId) {
            return [];
        }

        return listLeaveRequests(
            session.companyId,
            session.employeeId,
        );
    }

    // OWNER, ADMIN, and MANAGER can see company-wide requests.
    return listLeaveRequests(session.companyId);
});
