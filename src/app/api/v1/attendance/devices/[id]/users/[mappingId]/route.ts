import { route } from "@/server/http";
import { unmapDeviceUser } from "@/modules/attendance/service";

/** DELETE /api/v1/attendance/devices/:id/users/:mappingId — unlink a PIN (admin+) */
export const DELETE = route<{ id: string; mappingId: string }>(
  async ({ params, session }) => unmapDeviceUser(session, params.id, params.mappingId),
  { minRole: "ADMIN" },
);
