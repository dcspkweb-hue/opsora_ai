
import { route } from "@/server/http";
import {
    createInvitation,
    createInvitationInput,
    listInvitations,
} from "@/modules/settings/invitations";
import { ApiError } from "@/server/http";

export const GET = route(
    async ({ session }) => listInvitations(session.companyId),
    { minRole: "ADMIN" },
);

export const POST = route(
    async ({ req, session }) => {
        if (session.role !== "OWNER" && session.role !== "ADMIN") {
            throw new ApiError(403, "Forbidden");
        }

        const body = createInvitationInput.parse(await req.json());

        return createInvitation(
            session.companyId,
            session.userId,
            session.role,
            body,
        );
    },
    { minRole: "ADMIN" },
);
