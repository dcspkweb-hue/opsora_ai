import { route } from "@/server/http";
import {
  addManualBreak,
  listAttendanceBreaks,
  manualBreakInput,
} from "@/modules/attendance/breaks";

export const GET = route<{ id: string }>(
  async ({ session, params }) => {
    return listAttendanceBreaks(session.companyId, params.id);
  },
  { minRole: "MANAGER" },
);

export const POST = route<{ id: string }>(
  async ({ req, session, params }) => {
    const parsed = manualBreakInput.parse(await req.json());
    return addManualBreak({
      companyId: session.companyId,
      actorUserId: session.userId,
      actorRole: session.role,
      attendanceId: params.id,
      ...parsed,
    });
  },
  { minRole: "MANAGER" },
);
