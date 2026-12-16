import { heartbeatPayloadSchema } from "@/modules/attendance/core";
import { deviceErrorResponse, NO_STORE, parseJson, readLimitedBody } from "@/modules/attendance/device-http";
import { authenticateAgent, recordHeartbeat } from "@/modules/attendance/service";

/** POST /api/v1/attendance/heartbeat — Bridge Agent reports it is alive. Returns server time for clock checks. */
export async function POST(req: Request) {
  try {
    const rawBody = await readLimitedBody(req, 8 * 1024);
    const device = await authenticateAgent(req, rawBody);
    const payload = heartbeatPayloadSchema.parse(rawBody ? parseJson(rawBody) : {});
    return Response.json(await recordHeartbeat(device, payload), { headers: NO_STORE });
  } catch (err) {
    return deviceErrorResponse(err);
  }
}
