import { route } from "@/server/http";
import { correctAttendance, correctAttendanceInput } from "@/modules/attendance/correction";

export const PATCH = route<{ id: string }>(
  async ({ req, params, session }) => {
    const parsed = correctAttendanceInput.parse(await req.json());
    return correctAttendance({
      companyId: session.companyId,
      actorUserId: session.userId,
      actorRole: session.role,
      attendanceId: params.id,
      ...parsed,
    });
  },
  { minRole: "MANAGER" },
);
