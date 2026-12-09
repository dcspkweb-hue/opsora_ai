
import { z } from "zod";
import { route } from "@/server/http";
import { acceptInvitationForExistingUser } from "@/modules/settings/invitations";

const acceptExistingInput = z.object({
    token: z.string().min(20).max(200),
});

export const POST = route(async ({ req, session }) => {
    const body = acceptExistingInput.parse(await req.json());

    return acceptInvitationForExistingUser(
        body.token,
        session.userId,
    );
});
