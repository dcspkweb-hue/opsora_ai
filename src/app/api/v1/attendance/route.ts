
import { route, ApiError } from "@/server/http";
import {
    attendanceFilters,
    getAttendanceRecords,
} from "@/modules/attendance/service";

export const GET = route(async ({ req, session }) => {
    const params = Object.fromEntries(
        new URL(req.url).searchParams.entries(),
    );

    const filters = attendanceFilters.parse(params);

    return getAttendanceRecords(
        session.companyId,
        session.userId,
        session.role,
        session.employeeId,
        filters,
    );
}, { minRole: "EMPLOYEE" });
