
import { getInvitationDetails } from "@/modules/settings/invitations";
import { toErrorResponse } from "@/server/http";
import { enforceAuthRateLimit } from "@/server/auth/auth-rate-limit";

export async function GET(req: Request) {
    try {
        const token = new URL(req.url).searchParams.get("token");

        if (!token) {
            return Response.json(
                { error: "Invitation token is required." },
                { status: 400 },
            );
        }

        // Stop anyone guessing invitation tokens.
        const limited = await enforceAuthRateLimit(req, "invitation-validate", "", { ipLimit: 30, identityLimit: 1, windowMs: 15 * 60 * 1000 });
        if (limited) return limited;

        if (token.length > 200) {
            return Response.json({ error: "Invitation token is invalid." }, { status: 400 });
        }

        const invitation = await getInvitationDetails(token);

        return Response.json({ invitation });
    } catch (error) {
        return toErrorResponse(error);
    }
}
