import { route } from "@/server/http";
import { db } from "@/server/db";

/** The signed-in person's own clock-in state, for the header button. */
export const GET = route(async ({ session }) => {
  if (!session.employeeId) return { linked: false, open: null };
  const open = await db.attendance.findFirst({
    where: { companyId: session.companyId, employeeId: session.employeeId, status: "OPEN" },
    orderBy: { clockIn: "desc" },
    select: { clockIn: true, source: true },
  });
  return { linked: true, open: open ? { clockIn: open.clockIn.toISOString(), source: open.source } : null };
});
