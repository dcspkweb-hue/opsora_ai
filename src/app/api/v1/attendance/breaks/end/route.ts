import { route } from "@/server/http";
import { endBreak } from "@/modules/attendance/breaks";

export const POST = route(async ({ session }) => {
  return endBreak(session.companyId, session.employeeId ?? null);
});
