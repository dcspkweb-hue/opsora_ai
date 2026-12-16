
import { z } from "zod";
import {
    ApiError,
    toErrorResponse,
} from "@/server/http";
import {
    authenticateBiometricAgent,
    updateBiometricHeartbeat,
} from "@/modules/integrations/biometric/ingestion";

const heartbeatInput = z.object({
    deviceId: z.string().trim().min(1),
    online: z.boolean(),
    serialNumber: z.string().trim().max(160).optional(),
});

export async function POST(req: Request) {
    try {
        const agent = await authenticateBiometricAgent(
            req.headers.get("authorization"),
        );

        const input = heartbeatInput.parse(await req.json());

        return Response.json(
            await updateBiometricHeartbeat(
                agent.id,
                input.deviceId,
                input.online,
                input.serialNumber,
            ),
        );
    } catch (error) {
        return toErrorResponse(error);
    }
}
