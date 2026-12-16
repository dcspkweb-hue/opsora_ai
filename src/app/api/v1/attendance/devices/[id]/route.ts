import { route } from "@/server/http";
import { deleteDevice, updateDevice, updateDeviceInput } from "@/modules/attendance/service";

/** PATCH /api/v1/attendance/devices/:id — rename, move branch, enable/disable (admin+) */
export const PATCH = route<{ id: string }>(
  async ({ req, params, session }) => updateDevice(session, params.id, updateDeviceInput.parse(await req.json())),
  { minRole: "ADMIN" },
);

/** DELETE /api/v1/attendance/devices/:id — remove device, its PIN links and raw logs (admin+) */
export const DELETE = route<{ id: string }>(
  async ({ params, session }) => deleteDevice(session, params.id),
  { minRole: "ADMIN" },
);
