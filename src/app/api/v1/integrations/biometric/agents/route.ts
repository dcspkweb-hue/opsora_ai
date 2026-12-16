
import { route } from "@/server/http";
import {
    createBiometricAgent,
    createBiometricAgentInput,
    listBiometricAgents,
} from "@/modules/integrations/biometric/agents";

export const GET = route(
    async ({ session }) => listBiometricAgents(session),
    { minRole: "ADMIN" },
);

export const POST = route(
    async ({ req, session }) => {
        const input = createBiometricAgentInput.parse(await req.json());

        return createBiometricAgent(session, input);
    },
    { minRole: "ADMIN" },
);
