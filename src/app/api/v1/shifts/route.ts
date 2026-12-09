
import { route } from "@/server/http";
import {
  createShift,
  listShifts,
  shiftInput,
} from "@/modules/shifts/service";

/** GET /api/v1/shifts — list shifts within the active membership's permissions */
export const GET = route(async ({ req, session }) => {
  const sp = new URL(req.url).searchParams;

  const from = sp.get("from")
    ? new Date(sp.get("from")!)
    : new Date();

  const to = sp.get("to")
    ? new Date(sp.get("to")!)
    : new Date(from.getTime() + 7 * 86400e3);

  return listShifts(
    session.companyId,
    session.userId,
    session.role,
    session.employeeId,
    from,
    to,
  );
});

/** POST /api/v1/shifts — create a shift (manager+) */
export const POST = route(
  async ({ req, session }) =>
    createShift(
      session.companyId,
      session.userId,
      session.role,
      shiftInput.parse(await req.json()),
    ),
  { minRole: "MANAGER" },
);
