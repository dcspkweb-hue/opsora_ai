import { route } from "@/server/http";
import { attendanceFingerprint } from "@/modules/attendance/live";

/** Polled by open pages so biometric and web clock-ins show up within seconds. */
export const GET = route(
  async ({ session }) =>
    attendanceFingerprint(session.companyId, session.userId, session.role, session.employeeId),
  { minRole: "EMPLOYEE" },
);
