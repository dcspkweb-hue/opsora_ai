import { assertSameOrigin, toErrorResponse } from "@/server/http";
import { enforceAuthRateLimit } from "@/server/auth/auth-rate-limit";
import { createLead, leadInput } from "@/modules/leads/service";

/** Public contact form — POST /api/v1/leads. Rate limited per IP and per email. */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const input = leadInput.parse(await req.json());

    const limited = await enforceAuthRateLimit(req, "lead", input.email, { ipLimit: 8, identityLimit: 3, windowMs: 60 * 60 * 1000 });
    if (limited) return limited;

    return Response.json(await createLead(input));
  } catch (error) {
    return toErrorResponse(error);
  }
}
