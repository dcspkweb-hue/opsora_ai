import { route } from "@/server/http";
import { NO_STORE } from "@/modules/attendance/device-http";
import { createDevice, createDeviceInput, listDevices } from "@/modules/attendance/service";

/** GET /api/v1/attendance/devices — list biometric devices (admin+) */
export const GET = route(async ({ session }) => listDevices(session), { minRole: "ADMIN" });

/**
 * POST /api/v1/attendance/devices — register a device (admin+)
 * { connectionType: "AGENT" | "ADMS" | "CLOUD", name, ... }. For AGENT the API key is returned ONCE.
 */
export const POST = route(
  async ({ req, session }) => {
    const input = createDeviceInput.parse(await req.json());
    return Response.json(await createDevice(session, input), { status: 201, headers: NO_STORE });
  },
  { minRole: "ADMIN" },
);
