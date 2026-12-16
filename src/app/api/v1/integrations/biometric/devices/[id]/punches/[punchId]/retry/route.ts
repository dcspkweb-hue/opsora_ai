import { route } from "@/server/http";
import { retryFailedBiometricPunch } from "@/modules/integrations/biometric/punches";

export const POST = route<{ id: string; punchId: string }>(
    async ({ params, session }) => {
        return retryFailedBiometricPunch(
            session,
            params.id,
            params.punchId,
        );
    },
    { minRole: "ADMIN" },
);