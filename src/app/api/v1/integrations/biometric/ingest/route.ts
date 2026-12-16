
import {
    toErrorResponse,
} from "@/server/http";
import {
    authenticateBiometricAgent,
    biometricPunchBatchInput,
    ingestBiometricPunches,
} from "@/modules/integrations/biometric/ingestion";

export async function POST(req: Request) {
    try {
        const agent = await authenticateBiometricAgent(
            req.headers.get("authorization"),
        );

        const input = biometricPunchBatchInput.parse(
            await req.json(),
        );

        const result = await ingestBiometricPunches(
            agent.id,
            input,
        );

        return Response.json(result);
    } catch (error) {
        return toErrorResponse(error);
    }
}
