import { route } from "@/server/http";
import { attendanceDayFilters, getAttendanceDay } from "@/modules/attendance/day";

/** One local day of attendance with exact totals and the week overview for the day tabs. */
export const GET = route(
  async ({ req, session }) => {
    const filters = attendanceDayFilters.parse(Object.fromEntries(new URL(req.url).searchParams.entries()));
    return getAttendanceDay(session.companyId, session.userId, session.role, session.employeeId, filters);
  },
  { minRole: "EMPLOYEE" },
);
