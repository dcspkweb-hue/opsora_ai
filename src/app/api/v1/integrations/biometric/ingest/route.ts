
import {
    toErrorResponse,
} from "@/server/http";
import {
    authenticateBiometricAgent,
    biometricPunchBatchInput,
    ingestBiometricPunches,
} from "@/modules/integrations/biometric/ingestion";

// Punches are processed with after() once the agent has its answer; give that
// work room to finish (see PROCESS_BUDGET_MS in ingestion.ts).
export const maxDuration = 60;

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
