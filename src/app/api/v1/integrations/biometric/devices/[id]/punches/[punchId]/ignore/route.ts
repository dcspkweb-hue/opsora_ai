import { route } from "@/server/http";
import {
  ignoreBiometricPunch,
  ignorePunchInput,
} from "@/modules/integrations/biometric/punches";

export const POST = route<{ id: string; punchId: string }>(
  async ({ req, session, params }) => {
    const parsed = ignorePunchInput.parse(await req.json());
    return ignoreBiometricPunch(session, params.id, params.punchId, parsed.reason);
  },
  { minRole: "ADMIN" },
);
