import { route } from "@/server/http";
import {
  createCorrectedAttendance,
  createCorrectedAttendanceInput,
} from "@/modules/attendance/correction";

export const POST = route<{ id: string }>(
  async ({ req, params, session }) => {
    const parsed = createCorrectedAttendanceInput.parse(await req.json());
    return createCorrectedAttendance({
      companyId: session.companyId,
      actorUserId: session.userId,
      actorRole: session.role,
      employeeId: params.id,
      ...parsed,
    });
  },
  { minRole: "MANAGER" },
);
