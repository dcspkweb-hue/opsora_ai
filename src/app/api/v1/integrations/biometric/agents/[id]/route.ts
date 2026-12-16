
import { route } from "@/server/http";
import { revokeBiometricAgent } from "@/modules/integrations/biometric/agents";

export const DELETE = route<{ id: string }>(
    async ({ params, session }) =>
        revokeBiometricAgent(session, params.id),
    { minRole: "ADMIN" },
);
