
import { route } from "@/server/http";
import {
    createBiometricMapping,
    createBiometricMappingInput,
    listBiometricMappings,
} from "@/modules/integrations/biometric/mappings";

export const GET = route<{ id: string }>(
    async ({ params, session }) =>
        listBiometricMappings(session, params.id),
    { minRole: "ADMIN" },
);

export const POST = route<{ id: string }>(
    async ({ req, params, session }) => {
        const input = createBiometricMappingInput.parse(await req.json());

        return createBiometricMapping(session, params.id, input);
    },
    { minRole: "ADMIN" },
);
