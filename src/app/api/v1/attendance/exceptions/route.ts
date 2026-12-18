
import { route } from "@/server/http";
import {
    attendanceExceptionFilters,
    getAttendanceExceptions,
} from "@/modules/attendance/exceptions";
import { ApiError } from "@/server/http";

export const GET = route(async ({ req, session }) => {
    const params = Object.fromEntries(
        new URL(req.url).searchParams.entries(),
    );

    const filters = attendanceExceptionFilters.parse(params);

    if (session.role === "EMPLOYEE") {
        throw new ApiError(403, "You cannot access attendance exceptions");
    }

    return getAttendanceExceptions(
        session.companyId,
        session.userId,
        session.role,
        filters,
    );
}, { minRole: "MANAGER" });