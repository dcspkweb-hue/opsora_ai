import { ApiError, assertSameOrigin, toErrorResponse } from "@/server/http";
import { leadInput } from "@/modules/leads/core";
import { newFormToken, submitLead } from "@/modules/leads/service";
import { connection } from "next/server";
import { NO_STORE, parseJson, readLimitedBody } from "@/modules/attendance/device-http";

/** GET /api/v1/leads — fresh signed form token (time trap + proof of a real page load). */
export async function GET() {
  await connection(); // per request, never prerendered
  return Response.json(newFormToken(), { headers: NO_STORE });
}

/**
 * POST /api/v1/leads — public "Get Opsora for your company" form.
 * No session; protected by a same-origin check, rate limits, a honeypot and strict validation.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const raw = await readLimitedBody(req, 8 * 1024);
    const parsed = leadInput.safeParse(parseJson(raw));
    if (!parsed.success) {
      return Response.json(
        { error: "Please check the form", details: parsed.error.flatten().fieldErrors },
        { status: 400, headers: NO_STORE },
      );
    }
    return Response.json(await submitLead(req, parsed.data), { headers: NO_STORE });
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) {
      return Response.json({ error: "Please submit the form from the Opsora website." }, { status: 403, headers: NO_STORE });
    }
    return toErrorResponse(err);
  }
}
