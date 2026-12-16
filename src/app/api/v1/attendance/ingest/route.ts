import { ingestPayloadSchema } from "@/modules/attendance/core";
import { deviceErrorResponse, NO_STORE, parseJson, readLimitedBody } from "@/modules/attendance/device-http";
import { authenticateAgent, ingestAgentPayload } from "@/modules/attendance/service";

/**
 * POST /api/v1/attendance/ingest — Bridge Agent pushes device punches.
 * Auth: device API key + HMAC signature (not a user session). Idempotent.
 */
export async function POST(req: Request) {
  try {
    const rawBody = await readLimitedBody(req);
    const device = await authenticateAgent(req, rawBody);
    const payload = ingestPayloadSchema.parse(parseJson(rawBody));
    const result = await ingestAgentPayload(device, payload);
    return Response.json(result, { headers: NO_STORE });
  } catch (err) {
    return deviceErrorResponse(err);
  }
}
