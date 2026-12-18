import { route } from "@/server/http";
import { executeOraAction, oraActionInput } from "@/modules/ai/actions";

/** Ora confirmed action — POST /api/v1/ai/actions { type, params, token } (manager+, signed by Ora) */
export const POST = route(
  async ({ req, session }) => executeOraAction(session, oraActionInput.parse(await req.json())),
  { minRole: "MANAGER" },
);
