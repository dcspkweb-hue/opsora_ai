import { route } from "@/server/http";
import { listDeviceUsers, mapDeviceUser, mapDeviceUserInput } from "@/modules/attendance/service";

/** GET /api/v1/attendance/devices/:id/users — PIN links and unlinked PINs seen on the device (admin+) */
export const GET = route<{ id: string }>(
  async ({ params, session }) => listDeviceUsers(session, params.id),
  { minRole: "ADMIN" },
);

/** POST /api/v1/attendance/devices/:id/users { pin, employeeId } — link a device PIN to an employee (admin+) */
export const POST = route<{ id: string }>(
  async ({ req, params, session }) => mapDeviceUser(session, params.id, mapDeviceUserInput.parse(await req.json())),
  { minRole: "ADMIN" },
);
