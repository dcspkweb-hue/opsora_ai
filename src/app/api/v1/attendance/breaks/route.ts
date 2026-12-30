import { route } from "@/server/http";
import { getMyBreakStatus } from "@/modules/attendance/breaks";

export const GET = route(async ({ session }) => {
  return getMyBreakStatus(session.companyId, session.employeeId ?? null);
});
