
import { getInvitationDetails } from "@/modules/settings/invitations";
import { toErrorResponse } from "@/server/http";

export async function GET(req: Request) {
    try {
        const token = new URL(req.url).searchParams.get("token");

        if (!token) {
            return Response.json(
                { error: "Invitation token is required." },
                { status: 400 },
            );
        }

        const invitation = await getInvitationDetails(token);

        return Response.json({ invitation });
    } catch (error) {
        return toErrorResponse(error);
    }
}
