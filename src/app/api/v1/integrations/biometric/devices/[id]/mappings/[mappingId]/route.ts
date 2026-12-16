
import { route } from "@/server/http";
import { deleteBiometricMapping } from "@/modules/integrations/biometric/mappings";

export const DELETE = route<{ id: string; mappingId: string }>(
    async ({ params, session }) =>
        deleteBiometricMapping(session, params.id, params.mappingId),
    { minRole: "ADMIN" },
);
